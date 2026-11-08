import type { NotificationType } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  NewNotification,
  NotificationRepository,
  TargetFilter,
} from '../application/ports.js';
import type { NotificationTarget } from '../domain/notification.js';

// Notifications in Prisma (PP1.4-S01). Inserts use `skipDuplicates` (ON CONFLICT DO NOTHING in
// PostgreSQL, INSERT IGNORE in MySQL), so a duplicate never aborts the caller's transaction (A-1).

const byTarget = ({ target, types }: TargetFilter) => ({
  targetType: target.type,
  targetId: target.id,
  ...(types ? { type: { in: [...types] } } : {}),
});

export class PrismaNotificationRepository implements NotificationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async insert(tx: Tx, row: NewNotification): Promise<boolean> {
    const { count } = await asPrismaTx(tx).notification.createMany({
      data: [
        {
          id: row.id,
          userId: row.userId,
          type: row.type,
          actorId: row.actorId,
          targetType: row.target?.type ?? null,
          targetId: row.target?.id ?? null,
          groupKey: row.groupKey,
          urgent: row.urgent,
          data: row.data,
          sourceEventId: row.sourceEventId,
          createdAt: row.at,
          lastActivityAt: row.at,
        },
      ],
      skipDuplicates: true,
    });
    return count === 1;
  }

  findGroup(tx: Tx, userId: string, groupKey: string) {
    return asPrismaTx(tx).notification.findFirst({
      where: { userId, groupKey, readAt: null },
      select: { id: true },
    });
  }

  async lock(tx: Tx, notificationId: string): Promise<void> {
    // An update takes a row lock in PostgreSQL and InnoDB alike (no raw SQL).
    await asPrismaTx(tx).notification.update({
      where: { id: notificationId },
      data: { actorCount: { increment: 0 } },
    });
  }

  async addActor(tx: Tx, notificationId: string, actorId: string, at: Date): Promise<boolean> {
    const { count } = await asPrismaTx(tx).notificationActor.createMany({
      data: [{ notificationId, actorId, createdAt: at }],
      skipDuplicates: true,
    });
    return count === 1;
  }

  async removeActor(tx: Tx, notificationId: string, actorId: string): Promise<boolean> {
    const { count } = await asPrismaTx(tx).notificationActor.deleteMany({
      where: { notificationId, actorId },
    });
    return count > 0;
  }

  async recount(tx: Tx, notificationId: string, bumpAt?: Date): Promise<number> {
    const db = asPrismaTx(tx);
    const actorCount = await db.notificationActor.count({ where: { notificationId } });
    await db.notification.update({
      where: { id: notificationId },
      data: { actorCount, ...(bumpAt ? { lastActivityAt: bumpAt } : {}) },
    });
    return actorCount;
  }

  async delete(tx: Tx, notificationId: string): Promise<void> {
    await asPrismaTx(tx).notification.delete({ where: { id: notificationId } });
  }

  async deleteUnread(
    tx: Tx,
    where: { userId: string; type: NotificationType; actorId: string; target: NotificationTarget },
  ): Promise<number> {
    const { count } = await asPrismaTx(tx).notification.deleteMany({
      where: {
        userId: where.userId,
        type: where.type,
        actorId: where.actorId,
        readAt: null,
        ...byTarget({ target: where.target }),
      },
    });
    return count;
  }

  async markRead(tx: Tx, userId: string, filter: TargetFilter, at: Date): Promise<number> {
    const { count } = await asPrismaTx(tx).notification.updateMany({
      where: { userId, readAt: null, ...byTarget(filter) },
      data: { readAt: at, groupKey: null },
    });
    return count;
  }

  async deleteForTarget(tx: Tx, filter: TargetFilter): Promise<number> {
    const { count } = await asPrismaTx(tx).notification.deleteMany({ where: byTarget(filter) });
    return count;
  }

  async purgeBatch(before: Date, types: readonly NotificationType[], limit: number) {
    const rows = await this.prisma.notification.findMany({
      where: { createdAt: { lt: before }, type: { in: [...types] } },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: limit,
    });
    if (rows.length === 0) return 0;
    const { count } = await this.prisma.notification.deleteMany({
      where: { id: { in: rows.map((r) => r.id) } },
    });
    return count;
  }
}
