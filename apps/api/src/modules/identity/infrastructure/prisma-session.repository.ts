import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { NewSession, SessionRecord, SessionRepository } from '../application/ports.js';

// Sessions in the `sessions` table (PP1.1-S03). Updates and deletes use the *Many forms, so a
// session removed by a concurrent request (sign-out elsewhere, expiry) is not an error.

const RECORD = {
  id: true,
  userId: true,
  csrfToken: true,
  lastSeenAt: true,
  expiresAt: true,
  reauthAt: true,
} as const;

export class PrismaSessionRepository implements SessionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(session: NewSession, tx?: Tx): Promise<void> {
    const db = tx ? asPrismaTx(tx) : this.prisma;
    await db.session.create({ data: session });
  }

  findByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    return this.prisma.session.findUnique({ where: { tokenHash }, select: RECORD });
  }

  async touch(id: string, lastSeenAt: Date, expiresAt: Date): Promise<void> {
    await this.prisma.session.updateMany({ where: { id }, data: { lastSeenAt, expiresAt } });
  }

  async setReauth(id: string, at: Date): Promise<void> {
    await this.prisma.session.updateMany({ where: { id }, data: { reauthAt: at } });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { id } });
  }

  async deleteAllForUser(userId: string, exceptId?: string, tx?: Tx): Promise<void> {
    await (tx ? asPrismaTx(tx) : this.prisma).session.deleteMany({
      where: { userId, ...(exceptId ? { id: { not: exceptId } } : {}) },
    });
  }
}
