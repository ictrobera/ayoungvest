import type { Tx } from '../../../shared/application/ports.js';
import {
  asPrismaTx,
  insensitive,
  jsonPath,
  type PrismaClient,
} from '../../../shared/infrastructure/prisma.js';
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
import type { RevisionReader, RevisionTargetType } from '../application/revisions.service.js';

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

const olderThan = (after: { createdAt: Date; id: string } | null) =>
  after
    ? {
        OR: [
          { createdAt: { lt: after.createdAt } },
          { createdAt: after.createdAt, id: { lt: after.id } },
        ],
      }
    : {};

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
  implements PostRepository, PostMediaRepository, MentionStore, RevisionStore, RevisionReader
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

  async likedBy(
    userId: string,
    targetIds: readonly string[],
    targetType: 'post' | 'project_update' | 'comment' = 'post',
  ): Promise<Set<string>> {
    const rows = await this.prisma.like.findMany({
      where: { userId, targetType, targetId: { in: [...targetIds] } },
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

  /** The project's team with each member's permission (comments on updates, PP1.8-S07). */
  async teamOf(projectId: string): Promise<Map<string, 'owner' | 'admin' | 'editor' | 'member'>> {
    const rows = await this.prisma.projectMember.findMany({
      where: { projectId },
      select: { userId: true, permission: true },
    });
    return new Map(rows.map((r) => [r.userId, r.permission]));
  }

  // --- The feed (PP1.8-S09) ---

  async followedUserIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.follow.findMany({
      where: { followerId: userId, targetType: 'user' },
      select: { targetId: true },
    });
    return rows.map((r) => r.targetId);
  }

  async projectIds(userId: string) {
    const [follows, members] = await Promise.all([
      this.prisma.follow.findMany({
        where: { followerId: userId, targetType: 'project' },
        select: { targetId: true },
      }),
      this.prisma.projectMember.findMany({ where: { userId }, select: { projectId: true } }),
    ]);
    const team = new Set(members.map((m) => m.projectId));
    return { all: [...new Set([...follows.map((f) => f.targetId), ...team])], team };
  }

  /**
   * Visible posts by these authors, newest first, older than the cursor; with `withModerated` (an
   * author's own activity) also the hidden or removed ones (D-459). The feed never asks (D-462).
   */
  async posts(
    authorIds: readonly string[],
    page: { after: { createdAt: Date; id: string } | null; limit: number },
    withModerated = false,
  ) {
    if (authorIds.length === 0) return [];
    const rows = await this.prisma.post.findMany({
      where: {
        authorId: { in: [...authorIds] },
        deletedAt: null,
        ...(withModerated ? {} : { moderationStatus: 'visible' as const }),
        ...olderThan(page.after),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: page.limit,
      include: INCLUDE,
    });
    return rows.map(toRecord);
  }

  // --- Mention suggestions (PP1.8-S10) ---

  async connectionIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.connection.findMany({
      where: { status: 'accepted', OR: [{ requesterId: userId }, { addresseeId: userId }] },
      select: { requesterId: true, addresseeId: true },
    });
    return rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId));
  }

  /** Active members whose name starts with `prefix`; the ones in `first` come first. */
  async namesStartingWith(
    prefix: string,
    first: readonly string[],
    exclude: readonly string[],
    limit: number,
  ): Promise<AuthorRecord[]> {
    const find = (ids: { in: string[] } | { notIn: string[] }, take: number) =>
      this.prisma.profile.findMany({
        where: {
          displayName: { startsWith: prefix, ...insensitive() },
          deletedAt: null,
          user: { status: 'active' },
          AND: [{ userId: { notIn: [...exclude] } }, { userId: ids }],
        },
        orderBy: { displayName: 'asc' },
        take,
        select: { userId: true, displayName: true, avatarKey: true },
      });
    const connected = first.length ? await find({ in: [...first] }, limit) : [];
    const others =
      connected.length < limit ? await find({ notIn: [...first] }, limit - connected.length) : [];
    return [...connected, ...others].map((p) => ({
      id: p.userId,
      displayName: p.displayName,
      avatarKey: p.avatarKey,
    }));
  }

  // --- Empty-feed picks (PP1.8-S11) ---

  async followedIds(userId: string) {
    const rows = await this.prisma.follow.findMany({
      where: { followerId: userId },
      select: { targetType: true, targetId: true },
    });
    const of = (type: string) => rows.filter((r) => r.targetType === type).map((r) => r.targetId);
    return { users: of('user'), projects: of('project') };
  }

  async codes(userId: string): Promise<string[]> {
    const rows = await this.prisma.profileTag.findMany({
      where: { profileId: userId, kind: { in: ['sector', 'interest'] } },
      select: { code: true },
    });
    return [...new Set(rows.map((r) => r.code))];
  }

  async ownProjectIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.projectMember.findMany({
      where: { userId },
      select: { projectId: true },
    });
    return rows.map((r) => r.projectId);
  }

  async members(codes: readonly string[] | null, exclude: readonly string[], limit: number) {
    // Not the processing restricted, nor anyone with "Show me in suggestions" off (PP1.12-S05b).
    // The opted-out are looked up first: a NOT on the JSON path would also drop people whose
    // settings don't have the key at all (SQL compares the missing key as NULL).
    const [restricted, optedOut] = await Promise.all([
      this.prisma.userProcessingRestriction.findMany({ select: { userId: true } }),
      this.prisma.userPreference.findMany({
        where: { settings: { path: jsonPath('showInSuggestions'), equals: false } },
        select: { userId: true },
      }),
    ]);
    const rows = await this.prisma.user.findMany({
      where: {
        id: { notIn: [...exclude, ...[...restricted, ...optedOut].map((r) => r.userId)] },
        status: 'active',
        emailVerifiedAt: { not: null },
        profile: {
          deletedAt: null,
          ...(codes
            ? { tags: { some: { kind: { in: ['sector', 'interest'] }, code: { in: [...codes] } } } }
            : {}),
        },
      },
      orderBy: [{ lastActiveAt: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
      take: limit,
      select: { id: true, profile: { select: { displayName: true, avatarKey: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      displayName: r.profile?.displayName ?? '',
      avatarKey: r.profile?.avatarKey ?? null,
    }));
  }

  async projects(codes: readonly string[] | null, exclude: readonly string[], limit: number) {
    return this.prisma.project.findMany({
      where: {
        id: { notIn: [...exclude] },
        status: 'published',
        visibility: { in: ['public_summary', 'members'] },
        deletedAt: null,
        moderationStatus: 'visible',
        ...(codes
          ? {
              OR: [
                { primarySector: { in: [...codes] } },
                { tags: { some: { kind: 'sector', code: { in: [...codes] } } } },
              ],
            }
          : {}),
      },
      orderBy: [{ lastActivityAt: 'desc' }, { id: 'asc' }],
      take: limit,
      select: { id: true, title: true, summary: true, ownerId: true },
    });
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

  async mentionedIn(tx: Tx, sourceType: 'post' | 'comment' | 'project_update', sourceId: string) {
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

  async list(targetType: RevisionTargetType, targetId: string) {
    const rows = await this.prisma.contentRevision.findMany({
      where: { targetType, targetId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      body: r.body,
      meta: r.meta,
      createdAt: r.createdAt,
      frozen: r.frozenForCaseId !== null,
    }));
  }

  async freezeLatest(tx: Tx, targetType: RevisionTargetType, targetId: string, caseId: string) {
    const db = asPrismaTx(tx);
    const latest = await db.contentRevision.findFirst({
      where: { targetType, targetId },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (!latest) return false;
    await db.contentRevision.update({
      where: { id: latest.id },
      data: { frozenForCaseId: caseId },
    });
    return true;
  }

  // --- Cleanup jobs (PP1.8-S04) ---

  /** Images never used by a post or an update, uploaded before `before`. */
  unattachedBefore(before: Date, limit: number) {
    return this.prisma.postMedia.findMany({
      where: { postId: null, projectUpdateId: null, createdAt: { lt: before } },
      select: { id: true, storageKey: true },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
  }

  async removeMedia(ids: readonly string[]): Promise<void> {
    // Only rows still unattached: an image used in the meantime stays.
    await this.prisma.postMedia.deleteMany({
      where: { id: { in: [...ids] }, postId: null, projectUpdateId: null },
    });
  }

  /** Versions older than `before`, never the ones frozen as evidence; the count removed. */
  async purgeRevisionsBefore(before: Date, limit: number): Promise<number> {
    const rows = await this.prisma.contentRevision.findMany({
      where: { createdAt: { lt: before }, frozenForCaseId: null },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
    if (rows.length === 0) return 0;
    const { count } = await this.prisma.contentRevision.deleteMany({
      where: { id: { in: rows.map((r) => r.id) } },
    });
    return count;
  }
}
