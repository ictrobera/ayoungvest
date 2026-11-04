import type { DisplayNames } from '../../../shared/application/ports.js';
import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';

// Current display names from `profiles` (PP1.2-S01, D-251 A-4), for the audit log and later admin
// views. A user without a profile (deleted, P1.12) is simply missing from the map.
export class PrismaDisplayNames implements DisplayNames {
  constructor(private readonly prisma: PrismaClient) {}

  async lookup(userIds: readonly string[]): Promise<Map<string, string>> {
    if (userIds.length === 0) return new Map();
    const rows = await this.prisma.profile.findMany({
      where: { userId: { in: [...userIds] } },
      select: { userId: true, displayName: true },
    });
    return new Map(rows.map((row) => [row.userId, row.displayName]));
  }
}
