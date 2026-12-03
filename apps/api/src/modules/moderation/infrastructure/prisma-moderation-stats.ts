import { MODERATION_QUEUES, type ModerationQueue } from '@ayoungvest/shared';

import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { MetricEvent } from '../../admin/index.js';
import type { ModerationStatsQuery } from '../application/ports.js';

// The moderation metrics of some queues (PP1.13-S02c, D-572): cases opened and resolved, actions by
// type, resolution times and overdue urgent cases. Also the source of the admin metrics (S02a), with
// every queue.

const HOUR_MS = 60 * 60 * 1000;

export class PrismaModerationStats implements ModerationStatsQuery {
  constructor(private readonly prisma: PrismaClient) {}

  async events(queues: readonly ModerationQueue[], from: Date, to: Date): Promise<MetricEvent[]> {
    const range = { gte: from, lt: to };
    const queue = { in: [...queues] };
    // Every queue: no filter, so actions taken without a case count too.
    const everyQueue = MODERATION_QUEUES.every((q) => queues.includes(q));
    const [opened, resolved, actions] = await Promise.all([
      this.prisma.moderationCase.findMany({
        where: { queue, openedAt: range },
        select: { openedAt: true },
      }),
      this.prisma.moderationCase.findMany({
        where: { queue, resolvedAt: range },
        select: { resolvedAt: true },
      }),
      this.prisma.moderationAction.findMany({
        where: { createdAt: range, ...(everyQueue ? {} : { case: { queue } }) },
        select: { createdAt: true, action: true },
      }),
    ]);
    return [
      ...opened.map((c) => ({ metric: 'reports_opened' as const, at: c.openedAt })),
      ...resolved.map((c) => ({ metric: 'reports_closed' as const, at: c.resolvedAt! })),
      ...actions.map((a) => ({
        metric: 'moderation_actions' as const,
        at: a.createdAt,
        dims: { type: a.action },
      })),
    ];
  }

  async resolutionHours(queues: readonly ModerationQueue[], from: Date, to: Date) {
    const rows = await this.prisma.moderationCase.findMany({
      where: { queue: { in: [...queues] }, resolvedAt: { gte: from, lt: to } },
      select: { openedAt: true, resolvedAt: true },
    });
    return rows.map((c) => (c.resolvedAt!.getTime() - c.openedAt.getTime()) / HOUR_MS);
  }

  overdueUrgent(queues: readonly ModerationQueue[], now: Date): Promise<number> {
    return this.prisma.moderationCase.count({
      where: { queue: { in: [...queues] }, status: 'open', urgent: true, reviewDueAt: { lt: now } },
    });
  }
}
