import type { Router } from 'express';

import type { Container } from '../../container.js';
import { outboxCounts } from '../../shared/infrastructure/outbox.js';
import { auditService } from '../audit/index.js';

import { AdminUsersService } from './application/admin-users.service.js';
import { metricSources } from './application/metric-sources.js';
import { MetricsMaterializer } from './application/metrics-materializer.js';
import { MetricsQueryService } from './application/metrics.query.js';
import { adminSystemRoutes } from './http/admin-system.routes.js';
import { adminUsersRoutes } from './http/admin-users.routes.js';
import { adminMetricsRoutes } from './http/metrics.routes.js';
import { PrismaAdminUserQuery } from './infrastructure/prisma-admin-user.query.js';
import { PrismaMetricsRepository } from './infrastructure/prisma-metrics.repository.js';
import { PrismaUserRoleRepository } from './infrastructure/prisma-user-role.repository.js';

// Admin module (PP1.2-S02): user search and role management. Later phases add their admin
// services here (P1.10 curation, P1.11 moderation, P1.13 settings); every mutation is audited.
export { AdminUsersService } from './application/admin-users.service.js';
export { registerMetricSource } from './application/metric-sources.js';
export type { MetricSource } from './application/metric-sources.js';

/** The metrics page's query (PP1.13-S02b): stored days, today live. */
export function metricsQueryService(container: Pick<Container, 'prisma' | 'config' | 'clock'>) {
  return new MetricsQueryService({
    reader: new PrismaMetricsRepository(container.prisma),
    materializer: metricsMaterializer(container),
    clock: container.clock,
    reportingTz: container.config.REPORTING_TZ,
    activationWindowDays: container.config.ACTIVATION_WINDOW_DAYS,
  });
}

/** The daily ADM-02 numbers (PP1.13-S02a), from the registered module sources. */
export function metricsMaterializer(container: {
  prisma: Container['prisma'];
  config: Pick<Container['config'], 'REPORTING_TZ' | 'ACTIVATION_WINDOW_DAYS'>;
}) {
  const repo = new PrismaMetricsRepository(container.prisma);
  return new MetricsMaterializer({
    sources: metricSources,
    activation: repo,
    store: repo,
    reportingTz: container.config.REPORTING_TZ,
    activationWindowDays: container.config.ACTIVATION_WINDOW_DAYS,
  });
}

/** Needs only the database, transactions, names and clock, so CLI scripts can build one too. */
export function adminUsersService(
  container: Pick<Container, 'prisma' | 'tx' | 'displayNames' | 'clock'>,
): AdminUsersService {
  return new AdminUsersService({
    users: new PrismaAdminUserQuery(container.prisma),
    roles: new PrismaUserRoleRepository(),
    audit: auditService(container),
    tx: container.tx,
  });
}

export function register(container: Container, router: Router): void {
  router.use(adminUsersRoutes({ users: adminUsersService(container), clock: container.clock }));
  // ADM-02 metrics (PP1.13-S02b); the CSV download is audit-logged.
  const audit = auditService(container);
  router.use(
    adminMetricsRoutes({
      metrics: metricsQueryService(container),
      recordExport: async (actor, query) => {
        await container.tx.run((tx) =>
          audit.record(tx, {
            actor,
            action: 'metrics.csv.exported',
            targetType: 'metrics',
            targetId: 'admin',
            metadata: { ...query },
          }),
        );
      },
    }),
  );
  router.use(
    adminSystemRoutes(async () => ({
      deadLetteredEvents: (await outboxCounts(container.prisma)).dead,
    })),
  );
}
