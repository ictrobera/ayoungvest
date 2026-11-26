import type { ModerationAction, ReportReason } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { AppealAction, AppealRepository } from '../application/appeal.service.js';

// Appeals and their link tokens (PP1.11-S06a, D-491).

const actionRow = {
  id: true,
  action: true,
  subjectUserId: true,
  reasonCode: true,
  expiresAt: true,
  createdAt: true,
  reversedByAppealId: true,
  caseId: true,
} as const;

const toAction = (r: {
  id: string;
  action: string;
  subjectUserId: string | null;
  reasonCode: string | null;
  expiresAt: Date | null;
  createdAt: Date;
  reversedByAppealId: string | null;
  caseId: string | null;
}): AppealAction => ({
  id: r.id,
  action: r.action as ModerationAction,
  subjectUserId: r.subjectUserId,
  reasonCode: r.reasonCode as ReportReason | null,
  expiresAt: r.expiresAt,
  createdAt: r.createdAt,
  reversed: r.reversedByAppealId !== null,
  caseId: r.caseId,
});

export class PrismaAppealRepository implements AppealRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async action(id: string) {
    const row = await this.prisma.moderationAction.findUnique({ where: { id }, select: actionRow });
    return row && toAction(row);
  }

  async actionForToken(tokenHash: string, now: Date) {
    const token = await this.prisma.appealToken.findUnique({
      where: { tokenHash },
      select: { usedAt: true, expiresAt: true, action: { select: actionRow } },
    });
    if (!token || token.usedAt || token.expiresAt <= now) return null;
    return toAction(token.action);
  }

  async hasAppeal(actionId: string) {
    return (await this.prisma.appeal.count({ where: { actionId } })) > 0;
  }

  async snapshot(caseId: string) {
    const row = await this.prisma.caseSnapshot.findFirst({
      where: { caseId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { title: true, text: true, links: true },
    });
    return row && { title: row.title, text: row.text, links: row.links as string[] };
  }

  async insert(
    tx: Tx,
    appeal: Parameters<AppealRepository['insert']>[1],
    tokenHash: string | null,
  ) {
    const db = asPrismaTx(tx);
    if (tokenHash) {
      const { count } = await db.appealToken.updateMany({
        where: { tokenHash, usedAt: null },
        data: { usedAt: appeal.createdAt },
      });
      if (count === 0) return false;
    }
    try {
      await db.appeal.create({ data: appeal });
      return true;
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') return false; // one per action
      throw error;
    }
  }
}
