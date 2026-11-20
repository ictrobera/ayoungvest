import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';

// Email-invite attempts in Prisma (PP1.9-S05, A-4): the email is stored only as an HMAC, so the
// log shows repeated tries of one address without keeping the address. Purged daily.

export class PrismaEmailInviteLog {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly deps: {
      hash: (email: string) => string;
      newId: () => string;
      clock: { now(): Date };
    },
  ) {}

  async record(entry: { inviterId: string; projectId: string; email: string; matched: boolean }) {
    await this.prisma.emailInviteAttempt.create({
      data: {
        id: this.deps.newId(),
        inviterId: entry.inviterId,
        projectId: entry.projectId,
        emailHash: this.deps.hash(entry.email),
        matched: entry.matched,
        createdAt: this.deps.clock.now(),
      },
    });
  }

  /** Deletes attempts older than `before`; returns how many. */
  async purgeBefore(before: Date): Promise<number> {
    const { count } = await this.prisma.emailInviteAttempt.deleteMany({
      where: { createdAt: { lt: before } },
    });
    return count;
  }
}
