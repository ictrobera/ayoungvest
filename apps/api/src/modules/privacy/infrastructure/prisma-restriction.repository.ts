import type { Prisma } from '../../../generated/prisma/client.js';
import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';

// Processing restrictions and the privacy switches in Prisma (PP1.12-S05b). The switches live in
// user_preferences.settings next to other modules' keys, so a change merges into what is there.

export class PrismaRestrictionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async userExists(userId: string): Promise<boolean> {
    return (
      (await this.prisma.user.count({ where: { id: userId, status: { not: 'deleted' } } })) > 0
    );
  }

  restriction(userId: string) {
    return this.prisma.userProcessingRestriction.findUnique({
      where: { userId },
      select: { reason: true, appliedAt: true },
    });
  }

  async apply(tx: Tx, row: { userId: string; reason: string; appliedBy: string; appliedAt: Date }) {
    await asPrismaTx(tx).userProcessingRestriction.upsert({
      where: { userId: row.userId },
      create: row,
      update: { reason: row.reason, appliedBy: row.appliedBy, appliedAt: row.appliedAt },
    });
  }

  async lift(tx: Tx, userId: string): Promise<boolean> {
    const { count } = await asPrismaTx(tx).userProcessingRestriction.deleteMany({
      where: { userId },
    });
    return count > 0;
  }

  async settings(userId: string): Promise<Record<string, unknown>> {
    const row = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { settings: true },
    });
    return (row?.settings ?? {}) as Record<string, unknown>;
  }

  async saveSettings(userId: string, change: Record<string, boolean>) {
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.userPreference.findUnique({ where: { userId } });
      const settings = { ...((row?.settings ?? {}) as Record<string, unknown>), ...change };
      await tx.userPreference.upsert({
        where: { userId },
        create: { userId, settings: settings as Prisma.InputJsonObject },
        update: { settings: settings as Prisma.InputJsonObject },
      });
    });
  }

  /** Everyone restricted (the later metrics leave them out, P1.13). */
  async restrictedIds(): Promise<string[]> {
    const rows = await this.prisma.userProcessingRestriction.findMany({ select: { userId: true } });
    return rows.map((r) => r.userId);
  }
}
