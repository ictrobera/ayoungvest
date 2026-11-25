import type { CommentTargetType } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { CommentRecord, CommentRepository } from '../application/ports.js';

// Comments in Prisma (PP1.8-S07). Counters change in the same transaction as the comment: the
// target's `commentCount` counts live comments and replies, a top comment's `replyCount` its live
// replies. Deleted and removed comments keep their rows (placeholders; purged by P1.12).

type Page = { after: { at: Date; id: string } | null; limit: number };
type Db = ReturnType<typeof asPrismaTx>;

const after = (page: Page) =>
  page.after
    ? {
        OR: [
          { createdAt: { gt: page.after.at } },
          { createdAt: page.after.at, id: { gt: page.after.id } },
        ],
      }
    : {};
const ORDER = [{ createdAt: 'asc' as const }, { id: 'asc' as const }];

export class PrismaCommentRepository implements CommentRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /** +1 or -1 on the target's comment count and the parent's reply count. */
  private async count(
    db: Db,
    c: { targetType: CommentTargetType; targetId: string; parentId: string | null },
    by: 1 | -1,
  ) {
    const data = { commentCount: { increment: by } };
    if (c.targetType === 'post') await db.post.update({ where: { id: c.targetId }, data });
    else await db.projectUpdate.update({ where: { id: c.targetId }, data });
    if (c.parentId) {
      await db.comment.update({
        where: { id: c.parentId },
        data: { replyCount: { increment: by } },
      });
    }
  }

  async create(
    tx: Tx,
    c: {
      id: string;
      authorId: string;
      targetType: CommentTargetType;
      targetId: string;
      parentId: string | null;
      body: string;
      at: Date;
    },
  ): Promise<void> {
    const db = asPrismaTx(tx);
    const { at, ...data } = c;
    await db.comment.create({ data: { ...data, createdAt: at } });
    await this.count(db, c, 1);
  }

  find(id: string): Promise<CommentRecord | null> {
    return this.prisma.comment.findUnique({ where: { id } });
  }

  async lockAndRead(tx: Tx, id: string): Promise<CommentRecord | null> {
    const db = asPrismaTx(tx);
    const { count } = await db.comment.updateMany({
      where: { id },
      data: { likeCount: { increment: 0 } },
    });
    return count === 0 ? null : db.comment.findUnique({ where: { id } });
  }

  /** Top comments of a target, oldest first. */
  listTop(targetType: CommentTargetType, targetId: string, page: Page): Promise<CommentRecord[]> {
    return this.prisma.comment.findMany({
      where: { targetType, targetId, parentId: null, ...after(page) },
      orderBy: ORDER,
      take: page.limit,
    });
  }

  listReplies(parentId: string, page: Page): Promise<CommentRecord[]> {
    return this.prisma.comment.findMany({
      where: { parentId, ...after(page) },
      orderBy: ORDER,
      take: page.limit,
    });
  }

  /**
   * A member's live comments, newest first (their activity, PP1.8-S10); with `withModerated`
   * (their own activity) also the hidden or removed ones (D-459).
   */
  commentsBy(
    authorId: string,
    page: { after: { createdAt: Date; id: string } | null; limit: number },
    withModerated = false,
  ): Promise<CommentRecord[]> {
    return this.prisma.comment.findMany({
      where: {
        authorId,
        deletedAt: null,
        removedAt: null,
        ...(withModerated ? {} : { moderationStatus: 'visible' as const }),
        ...(page.after
          ? {
              OR: [
                { createdAt: { lt: page.after.createdAt } },
                { createdAt: page.after.createdAt, id: { lt: page.after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: page.limit,
    });
  }

  async edit(tx: Tx, id: string, body: string, at: Date): Promise<void> {
    await asPrismaTx(tx).comment.update({ where: { id }, data: { body, editedAt: at } });
  }

  async markGone(
    tx: Tx,
    comment: CommentRecord,
    change: { deletedAt: Date } | { removedBy: 'post_author' | 'project_team'; removedAt: Date },
  ) {
    const db = asPrismaTx(tx);
    await db.comment.update({ where: { id: comment.id }, data: change });
    await this.count(db, comment, -1);
  }
}
