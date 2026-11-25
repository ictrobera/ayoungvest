import { REASON_GROUP_OF, type ModerationQueue, type ReportTargetType } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import { ConflictError } from '../../../shared/domain/errors.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  CaseState,
  NewCase,
  NewReport,
  NewSnapshot,
  ReportRepository,
  MineRow,
  SystemHide,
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
    const row = await asPrismaTx(tx).moderationCase.update({
      where: { id: caseId },
      data: {
        reportCount: { increment: 1 },
        distinctReporterCount: { increment: 1 }, // one report per reporter and item
        urgent: urgency.urgent,
        reviewDueAt: urgency.reviewDueAt,
      },
      select: { distinctReporterCount: true },
    });
    return row.distinctReporterCount;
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

  /** The reporter's reports since `since`, newest first, after the cursor (My reports). */
  async listMine(
    reporterId: string,
    since: Date,
    page: { after: { createdAt: Date; id: string } | null; limit: number },
  ) {
    return this.prisma.report.findMany({
      where: {
        reporterId,
        createdAt: { gte: since },
        ...(page.after
          ? {
              OR: [
                { createdAt: { lt: page.after.createdAt } },
                { createdAt: page.after.createdAt, id: { lt: page.after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: page.limit,
      select: {
        id: true,
        targetType: true,
        targetId: true,
        reason: true,
        status: true,
        createdAt: true,
      },
    }) as Promise<MineRow[]>;
  }

  async insertSystemHide(tx: Tx, action: SystemHide): Promise<boolean> {
    const db = asPrismaTx(tx);
    const existing = await db.moderationAction.count({
      where: { caseId: action.caseId, actorId: 'system', action: 'hide_content' },
    });
    if (existing > 0) return false;
    await db.moderationAction.create({
      data: {
        ...action,
        actorId: 'system',
        actorRole: 'system',
        action: 'hide_content',
        reason: 'auto_hide_threshold',
        reasonCategory: REASON_GROUP_OF[action.reasonCode],
      },
    });
    return true;
  }
}
