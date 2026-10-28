import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { AuthTokenRepository, NewAuthToken } from '../application/ports.js';

// Single-use email tokens in `auth_tokens` (PP1.1-S04): the hash only, never the raw token.
// Verification (S05) and password reset (S07) add their lookups.
export class PrismaAuthTokenRepository implements AuthTokenRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(token: NewAuthToken): Promise<void> {
    await this.prisma.authToken.create({ data: token });
  }

  async invalidateUnused(userId: string, purpose: NewAuthToken['purpose'], at: Date) {
    await this.prisma.authToken.updateMany({
      where: { userId, purpose, usedAt: null },
      data: { usedAt: at },
    });
  }
}
