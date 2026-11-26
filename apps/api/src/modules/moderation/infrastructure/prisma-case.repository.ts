import type { ModerationAction, ModerationQueue, ReportTargetType } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { CaseReads } from '../application/case-query.service.js';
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

export class PrismaCaseRepository implements CaseRepository, CaseReads {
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

  // Reads for the queues and the case view.

  /** Open cases by urgency; closed ones newest first (D-480). */
  list(
    queues: readonly ModerationQueue[],
    status: 'open' | 'resolved',
    offset: number,
    limit: number,
  ) {
    const urgency = [
      { urgent: 'desc' },
      { reviewDueAt: { sort: 'asc', nulls: 'last' } },
      { reportCount: 'desc' },
      { openedAt: 'asc' },
      { id: 'asc' },
    ] as const;
    return this.prisma.moderationCase.findMany({
      where: { queue: { in: [...queues] }, status },
      orderBy:
        status === 'open'
          ? [...urgency]
          : [{ resolvedAt: 'desc' as const }, { id: 'desc' as const }],
      skip: offset,
      take: limit,
      include: this.parts(true),
    });
  }

  detail(id: string) {
    return this.prisma.moderationCase.findUnique({
      where: { id },
      include: {
        ...this.parts(false),
        actions: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
      },
    });
  }

  ownerActions(subjectUserId: string, since: Date) {
    return this.prisma.moderationAction.findMany({
      where: { subjectUserId, createdAt: { gte: since } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }

  async owners(ids: readonly string[]) {
    const rows = await this.prisma.user.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, status: true },
    });
    return new Map(rows.map((u) => [u.id, u.status as string]));
  }

  private parts(latestOnly: boolean) {
    const newest = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];
    return {
      reports: { orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }] },
      snapshots: latestOnly ? { orderBy: newest, take: 1 } : { orderBy: newest },
    };
  }
}
