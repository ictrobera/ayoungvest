import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { AbuseRepository, AbuseRow } from '../application/search-abuse.js';

// The search abuse log in Prisma (PP1.9-S02). One row per subject and hour: the unique key makes
// parallel hits add to the same row.

export class PrismaSearchAbuseRepository implements AbuseRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async hit(input: Parameters<AbuseRepository['hit']>[0]) {
    const { id, subjectKey, userId, ipHash, tier, windowStart, at } = input;
    await this.prisma.searchAbuseEvent.upsert({
      where: { subjectKey_windowStart: { subjectKey, windowStart } },
      create: { id, subjectKey, userId, ipHash, tier, windowStart, lastHitAt: at },
      update: { hits: { increment: 1 }, lastHitAt: at, tier },
    });
  }

  async list(after: { at: Date; id: string } | null, limit: number): Promise<AbuseRow[]> {
    const rows = await this.prisma.searchAbuseEvent.findMany({
      where: after
        ? { OR: [{ lastHitAt: { lt: after.at } }, { lastHitAt: after.at, id: { lt: after.id } }] }
        : {},
      orderBy: [{ lastHitAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    const ids = [...new Set(rows.flatMap((r) => (r.userId ? [r.userId] : [])))];
    const names = new Map(
      (
        await this.prisma.profile.findMany({
          where: { userId: { in: ids } },
          select: { userId: true, displayName: true },
        })
      ).map((p) => [p.userId, p.displayName]),
    );
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      displayName: r.userId ? (names.get(r.userId) ?? null) : null,
      ipHash: r.ipHash,
      tier: r.tier,
      hits: r.hits,
      windowStart: r.windowStart,
      lastHitAt: r.lastHitAt,
    }));
  }

  async purgeBefore(before: Date, limit: number): Promise<number> {
    const rows = await this.prisma.searchAbuseEvent.findMany({
      where: { windowStart: { lt: before } },
      select: { id: true },
      take: limit,
    });
    if (rows.length === 0) return 0;
    const { count } = await this.prisma.searchAbuseEvent.deleteMany({
      where: { id: { in: rows.map((r) => r.id) } },
    });
    return count;
  }
}
