import type { Container } from '../../container.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import { iso, registerEraser, registerExporter } from '../privacy/index.js';

// Notifications' part in account deletion and export (PP1.12-S02a; PRF-08, PRF-09; D-523). The
// person's own notifications and settings are deleted. In other people's lists the person is taken
// out: a grouped notice counts its remaining people again and names the latest of them; a notice
// left with nobody is deleted. Outside the notifications index to avoid a cycle with privacy.

export const NOTIFICATION_MODELS = ['Notification', 'NotificationActor', 'UserPreference'];

export function registerNotificationPrivacy(container: Container): void {
  const { prisma } = container;
  const caused = (userId: string) => ({
    userId: { not: userId },
    OR: [{ actorId: userId }, { actors: { some: { actorId: userId } } }],
  });

  registerEraser('notifications', {
    models: NOTIFICATION_MODELS,
    order: 40,
    async plan(userId) {
      const notifications = await prisma.notification.count({ where: { userId } });
      return { module: 'notifications', deleted: { notifications }, kept: {} };
    },
    async erase(tx, userId) {
      const db = asPrismaTx(tx);
      await db.notification.deleteMany({ where: { userId } });
      await db.userPreference.deleteMany({ where: { userId } });
      const affected = await db.notification.findMany({
        where: caused(userId),
        select: { id: true },
      });
      for (const { id } of affected) {
        await db.notificationActor.deleteMany({ where: { notificationId: id, actorId: userId } });
        const remaining = await db.notificationActor.findMany({
          where: { notificationId: id },
          orderBy: { createdAt: 'desc' },
          select: { actorId: true },
        });
        if (remaining.length === 0) {
          await db.notification.delete({ where: { id } });
        } else {
          await db.notification.update({
            where: { id },
            data: { actorId: remaining[0]!.actorId, actorCount: remaining.length },
          });
        }
      }
    },
  });

  registerExporter({
    module: 'notifications',
    async export(userId) {
      const [rows, preferences] = await Promise.all([
        prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
        prisma.userPreference.findUnique({ where: { userId } }),
      ]);
      // Who caused each notice is not repeated here: the notices are the person's, the people in
      // them appear in the sections they belong to.
      const notifications = rows.map((n) => ({
        type: n.type,
        targetType: n.targetType,
        people: n.actorCount,
        createdAt: iso(n.createdAt),
        readAt: iso(n.readAt),
      }));
      return {
        json: {
          notifications,
          settings: preferences?.settings ?? {},
          notificationsSeenAt: iso(preferences?.notificationsSeenAt),
        },
        csv: [{ name: 'notifications', rows: notifications }],
        files: [],
      };
    },
  });
}
