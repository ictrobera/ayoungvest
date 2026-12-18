import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, jsonPath, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { AppealReviewRepository, AppealRow } from '../application/appeal-review.service.js';

// Appeals for reviewers (PP1.11-S06b, D-493): open ones by review target, decided ones newest
// first, at most 200 (R1 volumes; the web pages through them).

const MAX = 200;
const select = {
  id: true,
  userId: true,
  message: true,
  status: true,
  selfReview: true,
  decidedBy: true,
  reviewDueAt: true,
  createdAt: true,
  decidedAt: true,
  action: {
    select: {
      id: true,
      action: true,
      actorId: true,
      actorRole: true,
      targetType: true,
      targetId: true,
      reasonCode: true,
      reason: true,
      caseId: true,
      createdAt: true,
    },
  },
} as const;

export class PrismaAppealReviews implements AppealReviewRepository {
  constructor(private readonly prisma: PrismaClient) {}

  list(filter: { status: 'open' | 'decided'; selfReviewOnly?: boolean }) {
    const open = filter.status === 'open';
    return this.prisma.appeal.findMany({
      where: {
        status: open ? 'open' : { in: ['upheld', 'overturned'] },
        ...(filter.selfReviewOnly ? { selfReview: true } : {}),
      },
      orderBy: open
        ? [{ reviewDueAt: 'asc' }, { id: 'asc' }]
        : [{ decidedAt: 'desc' }, { id: 'desc' }],
      take: MAX,
      select,
    }) as Promise<AppealRow[]>;
  }

  find(id: string) {
    return this.prisma.appeal.findUnique({ where: { id }, select }) as Promise<AppealRow | null>;
  }

  async decide(
    tx: Tx,
    id: string,
    d: {
      status: 'upheld' | 'overturned';
      by: string;
      reason: string;
      selfReview: boolean;
      at: Date;
    },
  ) {
    const { count } = await asPrismaTx(tx).appeal.updateMany({
      where: { id, status: 'open' },
      data: {
        status: d.status,
        decidedBy: d.by,
        decisionReason: d.reason,
        selfReview: d.selfReview,
        decidedAt: d.at,
      },
    });
    return count === 1;
  }

  async markReversed(tx: Tx, actionId: string, appealId: string) {
    await asPrismaTx(tx).moderationAction.update({
      where: { id: actionId },
      data: { reversedByAppealId: appealId },
    });
  }

  async latestAccountAction(userId: string) {
    const row = await this.prisma.moderationAction.findFirst({
      where: {
        subjectUserId: userId,
        action: { in: ['suspend_user', 'ban_user', 'unsuspend_user'] },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true },
    });
    return row?.id ?? null;
  }

  async projectsPassedOn(userId: string, since: Date) {
    const moved = await this.prisma.auditEvent.count({
      where: {
        action: 'project.ownership.transferred',
        createdAt: { gte: since },
        AND: [
          { metadata: { path: jsonPath('from'), equals: userId } },
          { metadata: { path: jsonPath('reason'), equals: 'account_ban' } },
        ],
      },
    });
    return moved > 0;
  }

  async staff() {
    const rows = await this.prisma.user.findMany({
      where: { status: 'active', roles: { some: { role: { in: ['moderator', 'admin'] } } } },
      select: { id: true, roles: { select: { role: true } } },
    });
    return rows.map((u) => ({ id: u.id, roles: u.roles.map((r) => r.role as string) }));
  }
}
