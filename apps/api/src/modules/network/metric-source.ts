import type { Container } from '../../container.js';
import { registerMetricSource } from '../admin/index.js';

// This module's rows for the ADM-02 metrics (PP1.13-S02a): connections accepted (a later removal doesn't undo the acceptance).
// Only this module's tables; registered by modules/metrics-hooks.ts.

export function registerNetworkMetrics({ prisma }: Pick<Container, 'prisma'>): void {
  registerMetricSource('network', {
    async events(from, to) {
      const rows = await prisma.connection.findMany({
        where: { respondedAt: { gte: from, lt: to }, status: { in: ['accepted', 'removed'] } },
        select: { respondedAt: true },
      });
      return rows.map((r) => ({ metric: 'connections' as const, at: r.respondedAt! }));
    },
  });
}
