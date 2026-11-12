import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  AuthorRecord,
  MentionStore,
  NewPost,
  PostChanges,
  PostMediaRepository,
  PostRecord,
  PostRepository,
  RevisionStore,
} from '../application/ports.js';

// Posts, their images, links, mentions and earlier versions in Prisma (PP1.8-S03).

const INCLUDE = {
  links: { select: { url: true }, orderBy: { position: 'asc' as const } },
  media: {
    select: { id: true, storageKey: true, width: true, height: true },
    orderBy: { position: 'asc' as const },
  },
} as const;

type Row = NonNullable<Awaited<ReturnType<PrismaClient['post']['findUnique']>>> & {
  links: { url: string }[];
  media: PostRecord['media'];
};

const toRecord = (r: Row): PostRecord => ({
  id: r.id,
  authorId: r.authorId,
  body: r.body,
  category: r.category,
  moderation: r.moderationStatus,
  likeCount: r.likeCount,
  commentCount: r.commentCount,
  createdAt: r.createdAt,
  editedAt: r.editedAt,
  deletedAt: r.deletedAt,
  links: r.links.map((l) => l.url),
  media: r.media,
});

export class PrismaContentRepository
  implements PostRepository, PostMediaRepository, MentionStore, RevisionStore
{
  constructor(private readonly prisma: PrismaClient) {}

  // --- Posts ---

  async create(tx: Tx, p: NewPost, newId: () => string): Promise<void> {
    const db = asPrismaTx(tx);
    await db.post.create({
      data: {
        id: p.id,
        authorId: p.authorId,
        body: p.body,
        category: p.category,
        createdAt: p.at,
        links: { create: p.links.map((url, position) => ({ id: newId(), url, position })) },
      },
    });
    await this.attach(tx, p.id, p.mediaIds);
  }

  private async attach(tx: Tx, postId: string, mediaIds: readonly string[]) {
    const db = asPrismaTx(tx);
    for (const [position, id] of mediaIds.entries()) {
      await db.postMedia.update({ where: { id }, data: { postId, position } });
    }
  }

  async find(id: string): Promise<PostRecord | null> {
    const row = await this.prisma.post.findUnique({ where: { id }, include: INCLUDE });
    return row ? toRecord(row) : null;
  }

  async lockAndRead(tx: Tx, id: string): Promise<PostRecord | null> {
    const db = asPrismaTx(tx);
    // An update takes the row lock (no raw SQL); then read.
    const { count } = await db.post.updateMany({
      where: { id },
      data: { likeCount: { increment: 0 } },
    });
    if (count === 0) return null;
    return toRecord((await db.post.findUnique({ where: { id }, include: INCLUDE }))!);
  }

  async update(tx: Tx, id: string, c: PostChanges, at: Date, newId: () => string): Promise<void> {
    const db = asPrismaTx(tx);
    await db.post.update({
      where: { id },
      data: {
        editedAt: at,
        ...(c.body !== undefined ? { body: c.body } : {}),
        ...(c.category !== undefined ? { category: c.category } : {}),
      },
    });
    if (c.links) {
      await db.postLink.deleteMany({ where: { postId: id } });
      await db.postLink.createMany({
        data: c.links.map((url, position) => ({ id: newId(), postId: id, url, position })),
      });
    }
    if (c.mediaIds) {
      // Images taken out of the post are detached; the daily cleanup removes them (S04).
      await db.postMedia.updateMany({
        where: { postId: id, id: { notIn: [...c.mediaIds] } },
        data: { postId: null },
      });
      await this.attach(tx, id, c.mediaIds);
    }
  }

  async markDeleted(tx: Tx, id: string, at: Date): Promise<void> {
    await asPrismaTx(tx).post.update({ where: { id }, data: { deletedAt: at } });
  }

  async likedBy(userId: string, targetIds: readonly string[]): Promise<Set<string>> {
    const rows = await this.prisma.like.findMany({
      where: { userId, targetType: 'post', targetId: { in: [...targetIds] } },
      select: { targetId: true },
    });
    return new Set(rows.map((r) => r.targetId));
  }

  async authors(ids: readonly string[]): Promise<Map<string, AuthorRecord>> {
    const rows = await this.prisma.profile.findMany({
      where: { userId: { in: [...ids] } },
      select: { userId: true, displayName: true, avatarKey: true },
    });
    return new Map(
      rows.map((r) => [
        r.userId,
        { id: r.userId, displayName: r.displayName, avatarKey: r.avatarKey },
      ]),
    );
  }

  // --- Unattached images ---

  async addUnattached(m: Parameters<PostMediaRepository['addUnattached']>[0]): Promise<void> {
    const { at, ...data } = m;
    await this.prisma.postMedia.create({ data: { ...data, createdAt: at } });
  }

  async unattachedOf(tx: Tx, uploaderId: string, ids: readonly string[]): Promise<string[]> {
    if (ids.length === 0) return [];
    const rows = await asPrismaTx(tx).postMedia.findMany({
      where: { id: { in: [...ids] }, uploaderId, postId: null, projectUpdateId: null },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  // --- Mentions ---

  async activeMembers(ids: readonly string[]): Promise<Set<string>> {
    const rows = await this.prisma.user.findMany({
      where: { id: { in: [...ids] }, status: 'active', profile: { deletedAt: null } },
      select: { id: true },
    });
    return new Set(rows.map((r) => r.id));
  }

  async countSince(tx: Tx, authorId: string, since: Date): Promise<number> {
    return asPrismaTx(tx).mention.count({ where: { authorId, createdAt: { gte: since } } });
  }

  async record(
    tx: Tx,
    m: Parameters<MentionStore['record']>[1],
    newId: () => string,
  ): Promise<void> {
    await asPrismaTx(tx).mention.createMany({
      data: m.userIds.map((mentionedUserId) => ({
        id: newId(),
        sourceType: m.sourceType,
        sourceId: m.sourceId,
        authorId: m.authorId,
        mentionedUserId,
        createdAt: m.at,
      })),
    });
  }

  async mentionedIn(tx: Tx, sourceType: 'post' | 'comment', sourceId: string) {
    const rows = await asPrismaTx(tx).mention.findMany({
      where: { sourceType, sourceId },
      select: { mentionedUserId: true },
    });
    return new Set(rows.map((r) => r.mentionedUserId));
  }

  // --- Earlier versions ---

  async add(tx: Tx, r: Parameters<RevisionStore['add']>[1], newId: () => string): Promise<void> {
    await asPrismaTx(tx).contentRevision.create({
      data: {
        id: newId(),
        targetType: r.targetType,
        targetId: r.targetId,
        body: r.body,
        meta: r.meta as object,
        createdAt: r.at,
      },
    });
  }
}
