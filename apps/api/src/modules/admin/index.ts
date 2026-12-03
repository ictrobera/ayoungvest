import type { AdminMetricsQuery } from '@ayoungvest/shared';
import type { Router } from 'express';

import type { Container } from '../../container.js';
import { outboxCounts } from '../../shared/infrastructure/outbox.js';
import { auditService } from '../audit/index.js';
import { currentLegalVersions } from '../identity/index.js';

import { AdminUsersService } from './application/admin-users.service.js';
import { BannerService } from './application/banner.service.js';
import { metricSources, type MetricSource } from './application/metric-sources.js';
import { MetricsMaterializer } from './application/metrics-materializer.js';
import { MetricsQueryService } from './application/metrics.query.js';
import { SettingsService } from './application/settings.service.js';
import { METRICS } from './domain/metric-definitions.js';
import { runtimeLimits } from './domain/runtime-limits.js';
import { adminSystemRoutes } from './http/admin-system.routes.js';
import { adminUsersRoutes } from './http/admin-users.routes.js';
import { bannerRoutes } from './http/banner.routes.js';
import { adminMetricsRoutes } from './http/metrics.routes.js';
import { settingsRoutes } from './http/settings.routes.js';
import { PrismaAdminUserQuery } from './infrastructure/prisma-admin-user.query.js';
import { PrismaBannerDismissals } from './infrastructure/prisma-banner-dismissals.js';
import { PrismaMetricsRepository } from './infrastructure/prisma-metrics.repository.js';
import { PrismaSettingsRepository } from './infrastructure/prisma-settings.repository.js';
import { PrismaUserRoleRepository } from './infrastructure/prisma-user-role.repository.js';

// Admin module (PP1.2-S02): user search and role management. Later phases add their admin
// services here (P1.10 curation, P1.11 moderation, P1.13 settings); every mutation is audited.
export { AdminUsersService } from './application/admin-users.service.js';
export { registerMetricSource } from './application/metric-sources.js';
export type { MetricEvent, MetricSource } from './application/metric-sources.js';
export type { SettingsService } from './application/settings.service.js';

/** Platform settings (PP1.13-S03a): typed, cached 30 s, changes audited. */
export function settingsService(
  container: Pick<Container, 'prisma' | 'cache' | 'tx' | 'displayNames' | 'clock'>,
): SettingsService {
  return new SettingsService({
    repo: new PrismaSettingsRepository(container.prisma),
    cache: container.cache,
    audit: auditService(container),
    tx: container.tx,
    clock: container.clock,
    legalVersions: () => currentLegalVersions(container),
  });
}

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

/**
 * The moderator-visible series computed live from one module's events (PP1.13-S02c, D-572): the
 * moderation module passes the events of the viewer's queues; nothing is read from or written to
 * metrics_daily, whose rows count every queue.
 */
export function moderatorMetricsSeries(container: Pick<Container, 'config' | 'clock'>) {
  const { REPORTING_TZ: reportingTz, ACTIVATION_WINDOW_DAYS: activationWindowDays } =
    container.config;
  return (query: AdminMetricsQuery, events: NonNullable<MetricSource['events']>) => {
    const materializer = new MetricsMaterializer({
      sources: () => [{ events }],
      activation: { firstActions: () => Promise.resolve([]) },
      store: { replaceDays: () => Promise.resolve() }, // compute only, never stored
      reportingTz,
      activationWindowDays,
    });
    return new MetricsQueryService({
      reader: { read: () => Promise.resolve([]) },
      materializer,
      clock: container.clock,
      reportingTz,
      activationWindowDays,
      metrics: METRICS.filter((m) => m.moderatorVisible),
    }).query(query);
  };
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

async function overdueRequests(now: Date): Promise<number> {
  const counts = await Promise.all(metricSources().map((s) => s.overdueRequests?.(now) ?? 0));
  return counts.reduce((sum, n) => sum + n, 0);
}

export function register(container: Container, router: Router): void {
  router.use(adminUsersRoutes({ users: adminUsersService(container), clock: container.clock }));
  // Platform settings (PP1.13-S03a): admin + re-authentication, audited.
  const settings = settingsService(container);
  router.use(
    settingsRoutes({
      settings,
      clock: container.clock,
      reportingTz: container.config.REPORTING_TZ,
    }),
  );
  // The announcement banner and the read-only runtime limits (PP1.13-S03b).
  router.use(
    bannerRoutes({
      banner: new BannerService({
        settings,
        dismissals: new PrismaBannerDismissals(container.prisma),
        clock: container.clock,
      }),
      runtimeLimits: () => runtimeLimits(container.config, container.rateLimitPolicies),
    }),
  );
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
    adminSystemRoutes({
      status: async () => ({
        deadLetteredEvents: (await outboxCounts(container.prisma)).dead,
        // From the privacy module's registered source (S02c), as the metrics sources are.
        overdueDataRequests: await overdueRequests(container.clock.now()),
      }),
      // Audited first; the error carries the admin's ID only (D-172).
      sendTestError: async (actor, requestId) => {
        const reported = Boolean(container.config.SENTRY_DSN) && !container.config.PREVIEW_MODE;
        await container.tx.run((tx) =>
          audit.record(tx, {
            actor,
            action: 'system.test_error.sent',
            targetType: 'system',
            targetId: 'error-tracking',
            metadata: { reported },
          }),
        );
        container.errorReporter.captureException(
          new Error('Test error sent by an admin (D-172 check)'),
          { requestId, ...(actor.userId ? { userId: actor.userId } : {}) },
        );
        return { reported };
      },
      limit: container.rateLimit('errorTest'),
    }),
  );
}
