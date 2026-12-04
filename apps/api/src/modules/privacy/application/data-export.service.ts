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
// audited and logged (A-1). Allowed while a deletion is pending (A-5). S04b: the media, the
// streamed upload, retries before a failure (emailed; a failed one can be asked for again at once)
// and the daily deletion of expired files.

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

/** Writes the ZIP to a temporary file (data.json, CSV, the media, README); `remove` deletes it. */
export type ExportArchive = (input: {
  exportId: string;
  generatedAt: Date;
  parts: { module: string; part: ExportPart }[];
}) => Promise<{ path: string; remove(): Promise<void> }>;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const LINK_TTL_SEC = 300;
/** The job tries this often before the export counts as failed (S04b). */
export const EXPORT_ATTEMPTS = 3;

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
  sendFailed(userId: string, idempotencyKey: string): Promise<void>;
  /** Exports ready but past their date (the daily clean-up, S04b). */
  expired(now: Date): Promise<{ id: string; storageKey: string }[]>;
  setExpired(id: string): Promise<void>;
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
    // A failed export doesn't start the wait (D-542).
    const last = rows.find((r) => r.status !== 'failed');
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
    await this.deps.queue.enqueue(
      'privacy.export',
      { exportId: id },
      { jobId: `export-${id}`, attempts: EXPORT_ATTEMPTS },
    );
    return toDto((await this.deps.repo.find(id))!, now);
  }

  /**
   * The job: builds the ZIP, uploads it as a stream, marks it ready and emails the person. An error
   * leaves it running for the next attempt; after the last one it is failed and the person is told
   * (D-542).
   */
  async build(exportId: string, attempt = 1): Promise<void> {
    const row = await this.deps.repo.find(exportId);
    if (!row || (row.status !== 'queued' && row.status !== 'running')) return;
    await this.deps.repo.setRunning(exportId);
    try {
      const parts = [];
      for (const exporter of allExporters()) {
        parts.push({ module: exporter.module, part: await exporter.export(row.userId) });
      }
      const zip = await this.deps.archive({ exportId, generatedAt: this.deps.clock.now(), parts });
      const storageKey = `exports/${exportId}.zip`;
      try {
        await this.deps.storage.putFile({
          bucket: 'private',
          key: storageKey,
          path: zip.path,
          contentType: 'application/zip',
        });
      } finally {
        await zip.remove();
      }
      const readyAt = this.deps.clock.now();
      const expiresAt = new Date(readyAt.getTime() + this.deps.linkTtlDays * DAY_MS);
      await this.deps.repo.setReady(exportId, { storageKey, readyAt, expiresAt });
      await this.deps.sendReady(row.userId, expiresAt, `export-ready-${exportId}`);
    } catch (error) {
      if (attempt >= EXPORT_ATTEMPTS) {
        await this.deps.repo.setFailed(exportId);
        await this.deps.sendFailed(row.userId, `export-failed-${exportId}`);
      }
      throw error;
    }
  }

  /** Daily: the files of expired exports are deleted; the rows stay as "expired". */
  async expireOld(): Promise<number> {
    const due = await this.deps.expired(this.deps.clock.now());
    for (const row of due) {
      await this.deps.storage.delete({ bucket: 'private', key: row.storageKey });
      await this.deps.setExpired(row.id);
    }
    return due.length;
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
      // A full Content-Disposition, not just the name (R1-F3, D-604); the name is plain ASCII.
      downloadAs: `attachment; filename="ayoungvest-data-${row.requestedAt.toISOString().slice(0, 10)}.zip"`,
    });
  }
}
