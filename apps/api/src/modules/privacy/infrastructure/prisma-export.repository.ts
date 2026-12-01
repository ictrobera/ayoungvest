import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { ExportRow } from '../application/data-export.service.js';

// Data exports in Prisma (PP1.12-S04a): the requests, their state, the downloads (A-1) and the
// access request each one is logged as (SRS §5.3; due date DSR_DUE_DAYS, completed when ready).

const SELF_SERVICE = 'Self-service data export';

export class PrismaExportRepository {
  constructor(private readonly prisma: PrismaClient) {}

  list(userId: string): Promise<ExportRow[]> {
    return this.prisma.dataExport.findMany({
      where: { userId },
      orderBy: { requestedAt: 'desc' },
      take: 20,
    });
  }

  find(id: string): Promise<ExportRow | null> {
    return this.prisma.dataExport.findUnique({ where: { id } });
  }

  /** The request, and the access request it counts as. */
  async create(row: { id: string; userId: string; at: Date; dueAt: Date }) {
    await this.prisma.$transaction([
      this.prisma.dataExport.create({
        data: { id: row.id, userId: row.userId, requestedAt: row.at },
      }),
      this.prisma.dataSubjectRequest.create({
        data: {
          id: `dsr-${row.id}`,
          userId: row.userId,
          type: 'access',
          details: SELF_SERVICE,
          status: 'in_progress',
          dueAt: row.dueAt,
          createdAt: row.at,
        },
      }),
    ]);
  }

  async setRunning(id: string) {
    await this.prisma.dataExport.update({ where: { id }, data: { status: 'running' } });
  }

  async setReady(id: string, change: { storageKey: string; readyAt: Date; expiresAt: Date }) {
    await this.prisma.$transaction([
      this.prisma.dataExport.update({ where: { id }, data: { status: 'ready', ...change } }),
      this.prisma.dataSubjectRequest.updateMany({
        where: { id: `dsr-${id}` },
        data: { status: 'completed', resolution: 'Export ready', closedAt: change.readyAt },
      }),
    ]);
  }

  async expired(now: Date): Promise<{ id: string; storageKey: string }[]> {
    const rows = await this.prisma.dataExport.findMany({
      where: { status: 'ready', expiresAt: { lte: now }, storageKey: { not: null } },
      select: { id: true, storageKey: true },
      take: 200,
    });
    return rows.map((r) => ({ id: r.id, storageKey: r.storageKey! }));
  }

  async setExpired(id: string) {
    await this.prisma.dataExport.update({
      where: { id },
      data: { status: 'expired', storageKey: null },
    });
  }

  /** Expired or failed exports that ended before the cutoff, with their download log (D-549). */
  async purgeOld(cutoff: Date): Promise<number> {
    const rows = await this.prisma.dataExport.findMany({
      where: {
        OR: [
          { status: 'expired', expiresAt: { lt: cutoff } },
          { status: 'failed', requestedAt: { lt: cutoff } },
        ],
      },
      select: { id: true },
      take: 500,
    });
    const ids = rows.map((r) => r.id);
    if (ids.length === 0) return 0;
    await this.prisma.$transaction([
      this.prisma.dataExportDownload.deleteMany({ where: { exportId: { in: ids } } }),
      this.prisma.dataExport.deleteMany({ where: { id: { in: ids } } }),
    ]);
    return ids.length;
  }

  async setFailed(id: string) {
    await this.prisma.dataExport.update({ where: { id }, data: { status: 'failed' } });
  }

  async recordDownload(row: { id: string; exportId: string; userId: string; at: Date }) {
    await this.prisma.dataExportDownload.create({
      data: { id: row.id, exportId: row.exportId, userId: row.userId, createdAt: row.at },
    });
  }
}
