import type { Container } from '../../container.js';
import { registerMetricSource } from '../admin/index.js';

import { PrismaDsrRepository } from './infrastructure/prisma-dsr.repository.js';

// This module's rows for the ADM-02 metrics (PP1.13-S02a): deletions (confirmed, purged), data-subject requests, restricted members.
// Only this module's tables; registered by modules/metrics-hooks.ts. S02c: overdue requests for the
// admin home.

export function registerPrivacyMetrics({ prisma }: Pick<Container, 'prisma'>): void {
  const requests = new PrismaDsrRepository(prisma);
  registerMetricSource('privacy', {
    overdueRequests: (now) => requests.countOverdue(now),
    async events(from, to) {
      const range = { gte: from, lt: to };
      const [confirmed, purged, created, closed] = await Promise.all([
        prisma.accountDeletion.findMany({
          where: { confirmedAt: range },
          select: { confirmedAt: true },
        }),
        prisma.accountDeletion.findMany({ where: { purgedAt: range }, select: { purgedAt: true } }),
        prisma.dataSubjectRequest.findMany({
          where: { createdAt: range },
          select: { createdAt: true, type: true },
        }),
        prisma.dataSubjectRequest.findMany({
          where: { closedAt: range },
          select: { closedAt: true, type: true },
        }),
      ]);
      return [
        ...confirmed.map((d) => ({
          metric: 'account_deletions' as const,
          at: d.confirmedAt!,
          dims: { type: 'confirmed' },
        })),
        ...purged.map((d) => ({
          metric: 'account_deletions' as const,
          at: d.purgedAt!,
          dims: { type: 'purged' },
        })),
        ...created.map((r) => ({
          metric: 'data_requests_created' as const,
          at: r.createdAt,
          dims: { type: r.type },
        })),
        ...closed.map((r) => ({
          metric: 'data_requests_closed' as const,
          at: r.closedAt!,
          dims: { type: r.type },
        })),
      ];
    },
    async restrictedIds() {
      const rows = await prisma.userProcessingRestriction.findMany({ select: { userId: true } });
      return rows.map((r) => r.userId);
    },
  });
}
