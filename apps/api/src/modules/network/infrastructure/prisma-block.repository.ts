import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { BlockedMember, BlockRepository } from '../application/ports.js';
import { pairKey } from '../domain/pair.js';

// Blocks in Prisma (PP1.5-S01). Inserts skip duplicates, so blocking twice changes nothing.

export class PrismaBlockRepository implements BlockRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async userExists(userId: string): Promise<boolean> {
    return (await this.prisma.user.count({ where: { id: userId } })) > 0;
  }

  async insert(tx: Tx, blockerId: string, blockedId: string, at: Date): Promise<boolean> {
    const { count } = await asPrismaTx(tx).block.createMany({
      data: [{ blockerId, blockedId, createdAt: at }],
      skipDuplicates: true,
    });
    return count === 1;
  }

  async delete(tx: Tx, blockerId: string, blockedId: string): Promise<boolean> {
    const { count } = await asPrismaTx(tx).block.deleteMany({ where: { blockerId, blockedId } });
    return count > 0;
  }

  async deletePairLinks(tx: Tx, a: string, b: string): Promise<void> {
    const db = asPrismaTx(tx);
    await db.connection.deleteMany({ where: { pairKey: pairKey(a, b) } });
    await db.follow.deleteMany({
      where: {
        targetType: 'user',
        OR: [
          { followerId: a, targetId: b },
          { followerId: b, targetId: a },
        ],
      },
    });
  }

  async relatedIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.block.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    });
    return [...new Set(rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId)))];
  }

  async listBlockedBy(
    userId: string,
    after: { at: Date; id: string } | null,
    limit: number,
  ): Promise<BlockedMember[]> {
    const rows = await this.prisma.block.findMany({
      where: {
        blockerId: userId,
        ...(after
          ? {
              OR: [
                { createdAt: { lt: after.at } },
                { createdAt: after.at, blockedId: { lt: after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { blockedId: 'desc' }],
      take: limit,
      select: {
        createdAt: true,
        blocked: {
          select: { id: true, profile: { select: { displayName: true, avatarKey: true } } },
        },
      },
    });
    return rows.map((r) => ({
      id: r.blocked.id,
      displayName: r.blocked.profile?.displayName ?? '',
      avatarKey: r.blocked.profile?.avatarKey ?? null,
      blockedAt: r.createdAt,
    }));
  }
}
