import type { Container } from '../../container.js';
import { registerMetricSource } from '../admin/index.js';

// This module's rows for the ADM-02 metrics (PP1.13-S02a): listings saved.
// Only this module's tables; registered by modules/metrics-hooks.ts.

export function registerOpportunitiesMetrics({ prisma }: Pick<Container, 'prisma'>): void {
  registerMetricSource('opportunities', {
    async events(from, to) {
      const rows = await prisma.savedOpportunity.findMany({
        where: { createdAt: { gte: from, lt: to } },
        select: { createdAt: true, userId: true },
      });
      return rows.map((r) => ({
        metric: 'opportunities_saved' as const,
        at: r.createdAt,
        userId: r.userId,
      }));
    },
  });
}
