import type { ModerationAction, ReportTargetType } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { CaseRepository, CaseRow, NewAction } from '../application/moderation.service.js';
import { activeKey } from '../domain/case.js';
import type { PastAction } from '../domain/warnings.js';

// Cases and their actions (PP1.11-S04a; TRS-04, TRS-06; D-475 to D-477).

const caseRow = {
  id: true,
  targetType: true,
  targetId: true,
  targetOwnerId: true,
  queue: true,
  status: true,
} as const;

export class PrismaCaseRepository implements CaseRepository {
  constructor(private readonly prisma: PrismaClient) {}

  find(id: string) {
    return this.prisma.moderationCase.findUnique({
      where: { id },
      select: caseRow,
    }) as Promise<CaseRow | null>;
  }

  /** The item's open case, locked for the rest of `tx` (a P1.10 curator step, D-475). */
  async openFor(tx: Tx, targetType: ReportTargetType, targetId: string) {
    const db = asPrismaTx(tx);
    const found = await db.moderationCase.findUnique({
      where: { activeKey: activeKey(targetType, targetId) },
      select: { id: true },
    });
    if (!found) return null;
    // A no-op update takes the row lock, as openOrLock does; the resolve then checks it is open.
    return db.moderationCase.update({
      where: { id: found.id },
      data: { reportCount: { increment: 0 } },
      select: caseRow,
    }) as Promise<CaseRow>;
  }

  async pendingReportIds(caseId: string) {
    const rows = await this.prisma.report.findMany({
      where: { caseId, status: 'pending' },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async pastActions(subjectUserId: string, since: Date): Promise<PastAction[]> {
    const rows = await this.prisma.moderationAction.findMany({
      where: { subjectUserId, createdAt: { gte: since } },
      select: { action: true, reasonCategory: true, createdAt: true, reversedByAppealId: true },
    });
    return rows.map((r) => ({
      action: r.action as ModerationAction,
      reasonCategory: r.reasonCategory,
      createdAt: r.createdAt,
      reversed: r.reversedByAppealId !== null,
    }));
  }

  async insertAction(tx: Tx, action: NewAction) {
    await asPrismaTx(tx).moderationAction.create({ data: action });
  }

  /** Closes the case if still open; false when someone else closed it first (→ 409). */
  async resolve(tx: Tx, caseId: string, by: string, at: Date) {
    const { count } = await asPrismaTx(tx).moderationCase.updateMany({
      where: { id: caseId, status: 'open' },
      data: { status: 'resolved', resolvedAt: at, resolvedBy: by, activeKey: null },
    });
    return count === 1;
  }

  async setReportStatus(
    tx: Tx,
    caseId: string,
    status: 'actioned' | 'no_violation' | 'rejected_abusive',
    at: Date,
    only?: readonly string[],
  ) {
    await asPrismaTx(tx).report.updateMany({
      where: { caseId, status: 'pending', ...(only ? { id: { in: [...only] } } : {}) },
      data: { status, resolvedAt: at },
    });
  }
}
