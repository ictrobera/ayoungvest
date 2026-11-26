import { createHash, randomBytes } from 'node:crypto';

import type { ReportReason } from '@ayoungvest/shared';

import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';

// Signed-out appeal links for suspended or banned accounts (PP1.11-S05a; D-e, D-484, D-485): a
// single-use token, kept only as its hash, valid APPEAL_TOKEN_TTL_DAYS. A new link replaces any
// unused older one for the action; at most one a minute.

const DAY_MS = 86_400_000;
export const hashAppealToken = (raw: string) =>
  createHash('sha256').update(raw, 'utf8').digest('hex');

export class PrismaAppealLinks {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly deps: { newId: () => string; appOrigin: string; ttlDays: number },
  ) {}

  /** The link, or null when one was made less than a minute ago. */
  async issue(actionId: string, now: Date): Promise<string | null> {
    const ttl = this.deps.ttlDays * DAY_MS;
    const recent = await this.prisma.appealToken.count({
      where: { actionId, expiresAt: { gt: new Date(now.getTime() + ttl - 60_000) } },
    });
    if (recent > 0) return null;
    const raw = randomBytes(32).toString('base64url');
    await this.prisma.$transaction([
      this.prisma.appealToken.updateMany({
        where: { actionId, usedAt: null, expiresAt: { gt: now } },
        data: { expiresAt: now },
      }),
      this.prisma.appealToken.create({
        data: {
          id: this.deps.newId(),
          actionId,
          tokenHash: hashAppealToken(raw),
          expiresAt: new Date(now.getTime() + ttl),
        },
      }),
    ]);
    return `${this.deps.appOrigin}/appeal?token=${raw}`;
  }

  /** The suspension or ban in force for the person: its action and reason code. */
  async restriction(userId: string) {
    const row = await this.prisma.moderationAction.findFirst({
      where: {
        subjectUserId: userId,
        action: { in: ['suspend_user', 'ban_user', 'unsuspend_user'] },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, action: true, reasonCode: true, reversedByAppealId: true },
    });
    if (!row || row.action === 'unsuspend_user' || row.reversedByAppealId) return null;
    return { actionId: row.id, reasonCode: row.reasonCode as ReportReason | null };
  }
}
