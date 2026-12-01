import type { Container } from '../../container.js';
import { registerMetricSource } from '../admin/index.js';

// This module's rows for the ADM-02 metrics (PP1.13-S02a): cases opened and resolved, actions by type.
// Only this module's tables; registered by modules/metrics-hooks.ts.

export function registerModerationMetrics({ prisma }: Pick<Container, 'prisma'>): void {
  registerMetricSource('moderation', {
    async events(from, to) {
      const range = { gte: from, lt: to };
      const [opened, resolved, actions] = await Promise.all([
        prisma.moderationCase.findMany({ where: { openedAt: range }, select: { openedAt: true } }),
        prisma.moderationCase.findMany({
          where: { resolvedAt: range },
          select: { resolvedAt: true },
        }),
        prisma.moderationAction.findMany({
          where: { createdAt: range },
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
    },
  });
}
