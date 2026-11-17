import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { LikeRepository, LikeTargetType } from '../application/like.service.js';

// Likes in Prisma (PP1.8-S08): one row per person and item (the primary key keeps parallel likes
// to one); the item's `likeCount` moves only when a row was really added or removed.

type Db = ReturnType<typeof asPrismaTx>;

async function bump(db: Db, type: LikeTargetType, id: string, by: 1 | -1) {
  const data = { likeCount: { increment: by } };
  if (type === 'post') await db.post.update({ where: { id }, data });
  else if (type === 'project_update') await db.projectUpdate.update({ where: { id }, data });
  else await db.comment.update({ where: { id }, data });
}

export class PrismaLikeRepository implements LikeRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async add(tx: Tx, userId: string, targetType: LikeTargetType, targetId: string, at: Date) {
    const db = asPrismaTx(tx);
    const { count } = await db.like.createMany({
      data: [{ userId, targetType, targetId, createdAt: at }],
      skipDuplicates: true,
    });
    if (count === 1) await bump(db, targetType, targetId, 1);
    return count === 1;
  }

  async remove(tx: Tx, userId: string, targetType: LikeTargetType, targetId: string) {
    const db = asPrismaTx(tx);
    const { count } = await db.like.deleteMany({ where: { userId, targetType, targetId } });
    if (count === 1) await bump(db, targetType, targetId, -1);
    return count === 1;
  }

  async likers(
    targetType: LikeTargetType,
    targetId: string,
    exclude: readonly string[],
    page: { after: { at: Date; id: string } | null; limit: number },
  ) {
    const rows = await this.prisma.like.findMany({
      where: {
        targetType,
        targetId,
        userId: { notIn: [...exclude] },
        user: { status: 'active' },
        ...(page.after
          ? {
              OR: [
                { createdAt: { lt: page.after.at } },
                { createdAt: page.after.at, userId: { lt: page.after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { userId: 'desc' }],
      take: page.limit,
      select: {
        createdAt: true,
        user: { select: { id: true, profile: { select: { displayName: true, avatarKey: true } } } },
      },
    });
    return rows.map((r) => ({
      id: r.user.id,
      displayName: r.user.profile?.displayName ?? '',
      avatarKey: r.user.profile?.avatarKey ?? null,
      at: r.createdAt,
    }));
  }
}
