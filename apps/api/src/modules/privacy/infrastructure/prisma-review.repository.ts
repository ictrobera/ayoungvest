import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';

// The monthly retention review in Prisma (PP1.12-S05d): counts only; nothing is deleted.

export class PrismaReviewRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async countOlder(cutoff: Date): Promise<{ moderation: number; audit: number }> {
    const before = { lt: cutoff };
    const [cases, reports, actions, appeals, audit] = await Promise.all([
      this.prisma.moderationCase.count({ where: { openedAt: before } }),
      this.prisma.report.count({ where: { createdAt: before } }),
      this.prisma.moderationAction.count({ where: { createdAt: before } }),
      this.prisma.appeal.count({ where: { createdAt: before } }),
      this.prisma.auditEvent.count({ where: { createdAt: before } }),
    ]);
    return { moderation: cases + reports + actions + appeals, audit };
  }

  async save(
    tx: Tx,
    row: { id: string; ranAt: Date; moderationCount: number; auditCount: number },
  ) {
    await asPrismaTx(tx).retentionReviewRun.create({ data: row });
  }

  runs(limit: number) {
    return this.prisma.retentionReviewRun.findMany({ orderBy: { ranAt: 'desc' }, take: limit });
  }

  /** The oldest moderation record and audit event still held. */
  async oldest(): Promise<{ moderation: Date | null; audit: Date | null }> {
    const [kase, report, action, appeal, audit] = await Promise.all([
      this.prisma.moderationCase.findFirst({
        orderBy: { openedAt: 'asc' },
        select: { openedAt: true },
      }),
      this.prisma.report.findFirst({ orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
      this.prisma.moderationAction.findFirst({
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      }),
      this.prisma.appeal.findFirst({ orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
      this.prisma.auditEvent.findFirst({
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      }),
    ]);
    const dates = [kase?.openedAt, report?.createdAt, action?.createdAt, appeal?.createdAt].filter(
      (d): d is Date => d instanceof Date,
    );
    return {
      moderation: dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null,
      audit: audit?.createdAt ?? null,
    };
  }
}
