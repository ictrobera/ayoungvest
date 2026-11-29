import type { DataExportDto } from '@ayoungvest/shared';

import type { JobQueue, Storage } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { ConflictError, LimitExceededError, NotFoundError } from '../../../shared/domain/errors.js';

import { allExporters } from './deletion-plan.registry.js';
import type { ExportPart } from './ports.js';

// Data export (PP1.12-S04a; PRF-09; SRS §5.3; D-g, D-540): after re-authentication a person asks
// for a copy of their data: one at a time (queued, running, or ready and not expired) and one a
// day (EXPORT_COOLDOWN_HOURS). A job builds a ZIP with data.json (each module's section), the
// CSV tables and a README, stores it in the private bucket and emails that it is ready. The
// download needs the session of its owner and goes through a 5-minute signed link; downloads are
// audited and logged (A-1). Allowed while a deletion is pending (A-5). S04b adds the media.

declare module '../../../shared/application/ports.js' {
  interface JobPayloads {
    'privacy.export': { exportId: string };
  }
}

export type ExportRow = {
  id: string;
  userId: string;
  status: 'queued' | 'running' | 'ready' | 'failed' | 'expired';
  storageKey: string | null;
  requestedAt: Date;
  readyAt: Date | null;
  expiresAt: Date | null;
};

/** Writes the ZIP (data.json, CSV, README; media in S04b) and returns its bytes. */
export type ExportArchive = (input: {
  exportId: string;
  generatedAt: Date;
  parts: { module: string; part: ExportPart }[];
}) => Promise<Uint8Array>;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const LINK_TTL_SEC = 300;

export type ExportDeps = {
  repo: {
    list(userId: string): Promise<ExportRow[]>;
    find(id: string): Promise<ExportRow | null>;
    create(row: { id: string; userId: string; at: Date; dueAt: Date }): Promise<void>;
    setRunning(id: string): Promise<void>;
    setReady(
      id: string,
      change: { storageKey: string; readyAt: Date; expiresAt: Date },
    ): Promise<void>;
    setFailed(id: string): Promise<void>;
    recordDownload(row: { id: string; exportId: string; userId: string; at: Date }): Promise<void>;
  };
  storage: Storage;
  archive: ExportArchive;
  queue: JobQueue;
  /** Audits one action of the person on their own account (a member action). */
  auditSelf(action: string, userId: string, metadata: Record<string, unknown>): Promise<void>;
  sendReady(userId: string, expiresAt: Date, idempotencyKey: string): Promise<void>;
  clock: Clock;
  newId: () => string;
  cooldownHours: number;
  linkTtlDays: number;
  dsrDueDays: number;
};

const toDto = (row: ExportRow, now: Date): DataExportDto => ({
  id: row.id,
  status: row.status === 'ready' && row.expiresAt && row.expiresAt <= now ? 'expired' : row.status,
  requestedAt: row.requestedAt.toISOString(),
  readyAt: row.readyAt?.toISOString() ?? null,
  expiresAt: row.expiresAt?.toISOString() ?? null,
});

export class DataExportService {
  constructor(private readonly deps: ExportDeps) {}

  async list(userId: string): Promise<DataExportDto[]> {
    const now = this.deps.clock.now();
    return (await this.deps.repo.list(userId)).map((row) => toDto(row, now));
  }

  async request(userId: string): Promise<DataExportDto> {
    const now = this.deps.clock.now();
    const rows = await this.deps.repo.list(userId);
    const active = rows.find((r) => {
      const dto = toDto(r, now);
      return dto.status === 'queued' || dto.status === 'running' || dto.status === 'ready';
    });
    if (active) throw new ConflictError('EXPORT_ACTIVE', { exportId: active.id });
    const last = rows[0];
    const nextAt = last ? last.requestedAt.getTime() + this.deps.cooldownHours * HOUR_MS : 0;
    if (nextAt > now.getTime()) {
      throw new LimitExceededError(Math.ceil((nextAt - now.getTime()) / 1000), 'EXPORT_COOLDOWN');
    }
    const id = this.deps.newId();
    await this.deps.repo.create({
      id,
      userId,
      at: now,
      dueAt: new Date(now.getTime() + this.deps.dsrDueDays * DAY_MS),
    });
    await this.deps.auditSelf('privacy.export.request', userId, { exportId: id });
    await this.deps.queue.enqueue('privacy.export', { exportId: id }, { jobId: `export-${id}` });
    return toDto((await this.deps.repo.find(id))!, now);
  }

  /** The job: builds the ZIP, stores it, marks it ready and emails the person. */
  async build(exportId: string): Promise<void> {
    const row = await this.deps.repo.find(exportId);
    if (!row || (row.status !== 'queued' && row.status !== 'running')) return;
    await this.deps.repo.setRunning(exportId);
    try {
      const parts = [];
      for (const exporter of allExporters()) {
        parts.push({ module: exporter.module, part: await exporter.export(row.userId) });
      }
      const body = await this.deps.archive({
        exportId,
        generatedAt: this.deps.clock.now(),
        parts,
      });
      const storageKey = `exports/${exportId}.zip`;
      await this.deps.storage.put({
        bucket: 'private',
        key: storageKey,
        body,
        contentType: 'application/zip',
      });
      const readyAt = this.deps.clock.now();
      const expiresAt = new Date(readyAt.getTime() + this.deps.linkTtlDays * DAY_MS);
      await this.deps.repo.setReady(exportId, { storageKey, readyAt, expiresAt });
      await this.deps.sendReady(row.userId, expiresAt, `export-ready-${exportId}`);
    } catch (error) {
      await this.deps.repo.setFailed(exportId);
      throw error;
    }
  }

  /** A 5-minute download link for the owner's ready, unexpired export. */
  async downloadUrl(userId: string, exportId: string): Promise<string> {
    const now = this.deps.clock.now();
    const row = await this.deps.repo.find(exportId);
    if (!row || row.userId !== userId || toDto(row, now).status !== 'ready' || !row.storageKey) {
      throw new NotFoundError('EXPORT_NOT_FOUND');
    }
    await this.deps.repo.recordDownload({ id: this.deps.newId(), exportId, userId, at: now });
    await this.deps.auditSelf('privacy.export.download', userId, { exportId });
    return this.deps.storage.getSignedUrl(row.storageKey, LINK_TTL_SEC, {
      downloadAs: `ayoungvest-data-${row.requestedAt.toISOString().slice(0, 10)}.zip`,
    });
  }
}
