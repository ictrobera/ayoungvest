import type { ModerationQueue, ReportTargetType } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import { ConflictError } from '../../../shared/domain/errors.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  CaseState,
  NewCase,
  NewReport,
  NewSnapshot,
  ReportRepository,
} from '../application/report.service.js';

// Cases, reports and snapshots (PP1.11-S03a; TRS-01, TRS-03; D-469, D-471).

export class PrismaReportRepository implements ReportRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async hasReported(reporterId: string, targetType: ReportTargetType, targetId: string) {
    const found = await this.prisma.report.count({ where: { reporterId, targetType, targetId } });
    return found > 0;
  }

  countSince(reporterId: string, since: Date): Promise<number> {
    return this.prisma.report.count({ where: { reporterId, createdAt: { gte: since } } });
  }

  /**
   * The open case for the item, opened now if there is none, and locked for the rest of `tx`. The
   * upsert on the active key makes two first reports at the same moment share one case.
   */
  async openOrLock(tx: Tx, input: NewCase): Promise<CaseState & { opened: boolean }> {
    const db = asPrismaTx(tx);
    const row = await db.moderationCase.upsert({
      where: { activeKey: input.activeKey },
      create: {
        id: input.id,
        targetType: input.targetType,
        targetId: input.targetId,
        targetOwnerId: input.targetOwnerId,
        queue: input.queue,
        openedAt: input.at,
        activeKey: input.activeKey,
      },
      update: { reportCount: { increment: 0 } }, // takes the row lock
    });
    return {
      id: row.id,
      queue: row.queue as ModerationQueue,
      urgent: row.urgent,
      reviewDueAt: row.reviewDueAt,
      opened: row.id === input.id,
    };
  }

  async countReport(
    tx: Tx,
    caseId: string,
    urgency: { urgent: boolean; reviewDueAt: Date | null },
  ) {
    await asPrismaTx(tx).moderationCase.update({
      where: { id: caseId },
      data: {
        reportCount: { increment: 1 },
        distinctReporterCount: { increment: 1 }, // one report per reporter and item
        urgent: urgency.urgent,
        reviewDueAt: urgency.reviewDueAt,
      },
    });
  }

  async insertReport(tx: Tx, report: NewReport): Promise<void> {
    try {
      await asPrismaTx(tx).report.create({ data: report });
    } catch (error) {
      // A second report by the same person at the same moment (the unique key).
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictError('ALREADY_REPORTED');
      }
      throw error;
    }
  }

  async latestSnapshotHash(tx: Tx, caseId: string): Promise<string | null> {
    const row = await asPrismaTx(tx).caseSnapshot.findFirst({
      where: { caseId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { contentHash: true },
    });
    return row?.contentHash ?? null;
  }

  async insertSnapshot(tx: Tx, snapshot: NewSnapshot): Promise<void> {
    await asPrismaTx(tx).caseSnapshot.create({ data: snapshot });
  }
}
