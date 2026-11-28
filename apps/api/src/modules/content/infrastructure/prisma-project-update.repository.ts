import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { UpdateChanges, UpdateRecord, UpdateRepository } from '../application/ports.js';

// Project updates in Prisma (PP1.8-S05). The author's role is read from the team as it is now
// (A-3: null once they have left). Posting moves the project's last activity forward.

const INCLUDE = {
  media: {
    select: { id: true, storageKey: true, width: true, height: true },
    orderBy: { position: 'asc' as const },
  },
  project: { select: { title: true } },
} as const;

type Row = NonNullable<Awaited<ReturnType<PrismaClient['projectUpdate']['findUnique']>>> & {
  media: UpdateRecord['media'];
  project: { title: string };
};

export class PrismaProjectUpdateRepository implements UpdateRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private async withRoles(db: PrismaClient | ReturnType<typeof asPrismaTx>, rows: Row[]) {
    if (rows.length === 0) return [];
    const members = await db.projectMember.findMany({
      where: {
        projectId: { in: [...new Set(rows.map((r) => r.projectId))] },
        userId: { in: [...new Set(rows.map((r) => r.authorId))] },
      },
      select: { projectId: true, userId: true, permission: true },
    });
    const role = new Map(members.map((m) => [`${m.projectId}:${m.userId}`, m.permission]));
    return rows.map((r): UpdateRecord => ({
      id: r.id,
      projectId: r.projectId,
      projectTitle: r.project.title,
      authorId: r.authorId,
      authorRole: role.get(`${r.projectId}:${r.authorId}`) ?? null,
      body: r.body,
      moderation: r.moderationStatus,
      likeCount: r.likeCount,
      commentCount: r.commentCount,
      createdAt: r.createdAt,
      editedAt: r.editedAt,
      deletedAt: r.deletedAt,
      removedAt: r.removedAt,
      media: r.media,
    }));
  }

  async create(
    tx: Tx,
    u: {
      id: string;
      projectId: string;
      authorId: string;
      body: string;
      mediaIds: string[];
      at: Date;
    },
  ): Promise<void> {
    const db = asPrismaTx(tx);
    await db.projectUpdate.create({
      data: {
        id: u.id,
        projectId: u.projectId,
        authorId: u.authorId,
        body: u.body,
        createdAt: u.at,
      },
    });
    await this.attach(tx, u.id, u.mediaIds);
    await db.project.update({ where: { id: u.projectId }, data: { lastActivityAt: u.at } });
  }

  private async attach(tx: Tx, updateId: string, mediaIds: readonly string[]) {
    const db = asPrismaTx(tx);
    for (const [position, id] of mediaIds.entries()) {
      await db.postMedia.update({ where: { id }, data: { projectUpdateId: updateId, position } });
    }
  }

  async find(id: string): Promise<UpdateRecord | null> {
    const row = await this.prisma.projectUpdate.findUnique({ where: { id }, include: INCLUDE });
    return row ? ((await this.withRoles(this.prisma, [row]))[0] ?? null) : null;
  }

  async lockAndRead(tx: Tx, id: string): Promise<UpdateRecord | null> {
    const db = asPrismaTx(tx);
    const { count } = await db.projectUpdate.updateMany({
      where: { id },
      data: { likeCount: { increment: 0 } },
    });
    if (count === 0) return null;
    const row = (await db.projectUpdate.findUnique({ where: { id }, include: INCLUDE }))!;
    return (await this.withRoles(db, [row]))[0]!;
  }

  /**
   * The log, newest first, `limit` rows after the cursor: visible updates, plus hidden or removed
   * ones for `moderatedFor` (all of them for the owner and admins, else the reader's own; D-461).
   */
  async list(
    projectId: string,
    page: { after: { at: Date; id: string } | null; limit: number },
    moderatedFor: { readerId: string; all: boolean } | null = null,
  ): Promise<UpdateRecord[]> {
    const rows = await this.prisma.projectUpdate.findMany({
      where: {
        projectId,
        deletedAt: null,
        removedAt: null,
        ...(moderatedFor?.all
          ? {}
          : moderatedFor
            ? { OR: [{ moderationStatus: 'visible' }, { authorId: moderatedFor.readerId }] }
            : { moderationStatus: 'visible' }),
        ...(page.after
          ? {
              OR: [
                { createdAt: { lt: page.after.at } },
                { createdAt: page.after.at, id: { lt: page.after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: page.limit,
      include: INCLUDE,
    });
    return this.withRoles(this.prisma, rows);
  }

  /**
   * A member's visible updates, newest first (their activity, PP1.8-S10); with `withModerated`
   * (their own activity) also the hidden or removed ones (D-459).
   */
  async updatesBy(
    authorId: string,
    page: { after: { createdAt: Date; id: string } | null; limit: number },
    withModerated = false,
  ): Promise<UpdateRecord[]> {
    const rows = await this.prisma.projectUpdate.findMany({
      where: {
        authorId,
        deletedAt: null,
        removedAt: null,
        ...(withModerated ? {} : { moderationStatus: 'visible' as const }),
        project: { deletedAt: null },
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
      include: INCLUDE,
    });
    return this.withRoles(this.prisma, rows);
  }

  /** Visible updates of these projects, newest first (the feed, PP1.8-S09). */
  async updates(
    projectIds: readonly string[],
    page: { after: { createdAt: Date; id: string } | null; limit: number },
  ): Promise<UpdateRecord[]> {
    if (projectIds.length === 0) return [];
    const rows = await this.prisma.projectUpdate.findMany({
      where: {
        projectId: { in: [...projectIds] },
        deletedAt: null,
        removedAt: null,
        moderationStatus: 'visible',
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
      include: INCLUDE,
    });
    return this.withRoles(this.prisma, rows);
  }

  async update(tx: Tx, id: string, c: UpdateChanges, at: Date): Promise<void> {
    const db = asPrismaTx(tx);
    await db.projectUpdate.update({
      where: { id },
      data: { editedAt: at, ...(c.body !== undefined ? { body: c.body } : {}) },
    });
    if (c.mediaIds) {
      await db.postMedia.updateMany({
        where: { projectUpdateId: id, id: { notIn: [...c.mediaIds] } },
        data: { projectUpdateId: null },
      });
      await this.attach(tx, id, c.mediaIds);
    }
  }

  async markRemoved(tx: Tx, id: string, at: Date): Promise<void> {
    await asPrismaTx(tx).projectUpdate.update({
      where: { id },
      data: { removedBy: 'project_team', removedAt: at },
    });
  }

  async markDeleted(tx: Tx, id: string, at: Date): Promise<void> {
    await asPrismaTx(tx).projectUpdate.update({ where: { id }, data: { deletedAt: at } });
  }
}
