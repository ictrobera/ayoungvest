import type { Router } from 'express';

import type { Container } from '../../container.js';

import { HealthService } from './application/health.service.js';
import { healthRoutes } from './http/health.routes.js';
import { dbProbe } from './infrastructure/db.probe.pg.js';
import { redisProbe } from './infrastructure/redis.probe.js';

// Health module (PM0.2-S07): the first module, and the pattern for every later one.
export function register(container: Container, router: Router): void {
  const { logger } = container;
  const health = new HealthService({
    probes: [dbProbe(container.prisma), redisProbe(container.redis)],
    version: container.config.APP_VERSION,
    clock: container.clock,
    onProbeError: (name, err) => logger.warn({ check: name, err }, 'health check failed'),
  });
  router.use(healthRoutes(health));
}
