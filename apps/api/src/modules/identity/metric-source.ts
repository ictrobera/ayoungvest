import type { Container } from '../../container.js';
import { registerMetricSource } from '../admin/index.js';

// This module's rows for the ADM-02 metrics (PP1.13-S02a): sign-ups (not deleted accounts), email verification, activity days.
// Only this module's tables; registered by modules/metrics-hooks.ts.

export function registerIdentityMetrics({ prisma }: Pick<Container, 'prisma'>): void {
  registerMetricSource('identity', {
    async events(from, to) {
      const users = await prisma.user.findMany({
        where: {
          createdAt: { gte: from, lt: to },
          status: { notIn: ['pending_deletion', 'deleted'] },
        },
        select: { id: true, createdAt: true },
      });
      return users.map((u) => ({ metric: 'signups' as const, at: u.createdAt, userId: u.id }));
    },
    async members(userIds) {
      const users = await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, emailVerifiedAt: true },
      });
      return users.map((u) => ({ userId: u.id, verified: u.emailVerifiedAt !== null }));
    },
    activityDays: (fromDay, toDay) =>
      prisma.userActivityDay.findMany({
        where: { day: { gte: fromDay, lte: toDay } },
        select: { userId: true, day: true },
      }),
  });
}
