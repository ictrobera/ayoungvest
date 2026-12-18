import type { Router } from 'express';

import type { Container } from '../../container.js';
import { databaseOf } from '../../shared/infrastructure/prisma.js';

import { HealthService } from './application/health.service.js';
import { healthRoutes } from './http/health.routes.js';
import { dbProbeMysql } from './infrastructure/db.probe.mysql.js';
import { dbProbe } from './infrastructure/db.probe.pg.js';

// Health module (PM0.2-S07): the first module, and the pattern for every later one.
export function register(container: Container, router: Router): void {
  const { logger } = container;
  const health = new HealthService({
    probes: [(databaseOf(container.prisma) === 'mysql' ? dbProbeMysql : dbProbe)(container.prisma)],
    version: container.config.APP_VERSION,
    clock: container.clock,
    // The message only, no stack: repeated outages would otherwise flood the logs.
    onProbeDown: (name, error) =>
      logger.warn(
        { check: name, reason: error instanceof Error ? error.message : String(error) },
        'health check failed',
      ),
    onProbeRecovered: (name) => logger.info({ check: name }, 'health check recovered'),
  });
  router.use(healthRoutes(health, container.rateLimit('health')));
}
