import { NOTIFICATION_TYPES } from '@ayoungvest/shared';

import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  NotificationReader,
  PageQuery,
  StoredNotification,
} from '../application/query-ports.js';
import { NOTIFICATION_RULES } from '../domain/notification-types.js';

// Reading and marking notifications in Prisma (PP1.4-S02). Pages are keyset-paginated on
// (last activity, id), newest first. A row from a blocked person is left out, except grouped rows,
// whose blocked actors are left out of the names and the count instead (A-2).

const GROUPED = NOTIFICATION_TYPES.filter((t) => NOTIFICATION_RULES[t].groupByTarget);
const notBlocked = (blocked: readonly string[]) =>
  blocked.length === 0
    ? {}
    : { NOT: { actorId: { in: [...blocked] }, type: { notIn: [...GROUPED] } } };

export class PrismaNotificationReader implements NotificationReader {
  constructor(private readonly prisma: PrismaClient) {}

  async page(userId: string, q: PageQuery): Promise<StoredNotification[]> {
    const rows = await this.prisma.notification.findMany({
      where: {
        userId,
        ...notBlocked(q.blocked),
        ...(q.unreadOnly ? { readAt: null } : {}),
        ...(q.after
          ? {
              OR: [
                { lastActivityAt: { lt: q.after.at } },
                { lastActivityAt: q.after.at, id: { lt: q.after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ lastActivityAt: 'desc' }, { id: 'desc' }],
      take: q.limit,
      include: {
        actors: {
          where: { actorId: { notIn: [...q.blocked] } },
          orderBy: { createdAt: 'desc' },
          take: 2,
          select: { actorId: true },
        },
        _count: { select: { actors: { where: { actorId: { in: [...q.blocked] } } } } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      urgent: row.urgent,
      actorId: row.actorId,
      targetType: row.targetType,
      targetId: row.targetId,
      grouped: (GROUPED as readonly string[]).includes(row.type),
      groupActorIds: row.actors.map((a) => a.actorId),
      actorCount: row.actorCount,
      blockedActorCount: row._count.actors,
      data: row.data as StoredNotification['data'],
      readAt: row.readAt,
      createdAt: row.createdAt,
      lastActivityAt: row.lastActivityAt,
    }));
  }

  countUnread(userId: string, since: Date | null, blocked: readonly string[]) {
    return this.prisma.notification.count({
      where: {
        userId,
        readAt: null,
        ...(since ? { lastActivityAt: { gt: since } } : {}),
        ...notBlocked(blocked),
      },
    });
  }

  async seenAt(userId: string): Promise<Date | null> {
    const row = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { notificationsSeenAt: true },
    });
    return row?.notificationsSeenAt ?? null;
  }

  async markSeen(userId: string, at: Date): Promise<void> {
    await this.prisma.userPreference.upsert({
      where: { userId },
      create: { userId, notificationsSeenAt: at },
      update: { notificationsSeenAt: at },
    });
  }

  async markOneRead(userId: string, id: string, at: Date): Promise<boolean> {
    // Reading closes a like group: the next like starts a new one (D-b).
    const { count } = await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: at, groupKey: null },
    });
    if (count > 0) return true;
    // Already read (e.g. by "Mark all as read"): opening it takes it out of that batch, so an
    // undo leaves it read (A-4).
    const again = await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { readBatchId: null },
    });
    return again.count > 0;
  }

  async readAll(userId: string, batchId: string, at: Date): Promise<number> {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: at, readBatchId: batchId, groupKey: null },
    });
    return count;
  }

  async batchReadAt(userId: string, batchId: string): Promise<Date | null> {
    const row = await this.prisma.notification.findFirst({
      where: { userId, readBatchId: batchId },
      select: { readAt: true },
    });
    return row?.readAt ?? null;
  }

  async undoBatch(userId: string, batchId: string): Promise<number> {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, readBatchId: batchId, readAt: { not: null } },
      data: { readAt: null, readBatchId: null },
    });
    return count;
  }

  async deleteMany(ids: readonly string[]): Promise<void> {
    await this.prisma.notification.deleteMany({ where: { id: { in: [...ids] } } });
  }
}
