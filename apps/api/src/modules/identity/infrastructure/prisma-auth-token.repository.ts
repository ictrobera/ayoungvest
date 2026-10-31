import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { AuthTokenRecord, AuthTokenRepository, NewAuthToken } from '../application/ports.js';

// Single-use email tokens in `auth_tokens` (PP1.1-S04, S05): the hash only, never the raw token.
// Password reset (S07) reuses these methods.
export class PrismaAuthTokenRepository implements AuthTokenRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(token: NewAuthToken): Promise<void> {
    await this.prisma.authToken.create({ data: token });
  }

  findByHash(tokenHash: string, purpose: NewAuthToken['purpose']): Promise<AuthTokenRecord | null> {
    return this.prisma.authToken.findFirst({
      where: { tokenHash, purpose },
      select: { id: true, userId: true, expiresAt: true, usedAt: true },
    });
  }

  /** Conditional update: of two concurrent requests with the same link, only one succeeds. */
  async markUsed(id: string, at: Date, tx: Tx): Promise<boolean> {
    const { count } = await asPrismaTx(tx).authToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: at },
    });
    return count === 1;
  }

  async invalidateUnused(userId: string, purpose: NewAuthToken['purpose'], at: Date) {
    await this.prisma.authToken.updateMany({
      where: { userId, purpose, usedAt: null },
      data: { usedAt: at },
    });
  }
}
