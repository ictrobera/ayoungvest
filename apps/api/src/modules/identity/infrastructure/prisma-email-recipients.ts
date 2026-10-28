import type { EmailRecipient, EmailRecipients } from '../../../shared/application/ports.js';
import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';

// The current address of an account at send time (PP1.1-S01, D-184), for the email.send job.
// Account states map onto the three the email job knows: banned counts as suspended, and
// pending deletion as deleted, so neither receives normal email.

const STATE: Record<string, EmailRecipient['accountState']> = {
  active: 'active',
  suspended: 'suspended',
  banned: 'suspended',
  pending_deletion: 'deleted',
  deleted: 'deleted',
};

export class PrismaEmailRecipients implements EmailRecipients {
  constructor(private readonly prisma: PrismaClient) {}

  async lookup(userId: string): Promise<EmailRecipient | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, emailVerifiedAt: true, status: true },
    });
    if (!user || !user.email) return null;
    return {
      email: user.email,
      verified: user.emailVerifiedAt !== null,
      accountState: STATE[user.status] ?? 'deleted',
    };
  }
}
