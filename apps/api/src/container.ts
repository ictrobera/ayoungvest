import type { Redis } from 'ioredis';

import type { Config } from './config/env.js';
import { JobRegistry } from './jobs/registry.js';
import type { ErrorReporter, TransactionRunner } from './shared/application/ports.js';
import { systemClock, type Clock } from './shared/domain/clock.js';
import { createErrorReporter } from './shared/infrastructure/error-reporter.sentry.js';
import { Lifecycle } from './shared/infrastructure/lifecycle.js';
import { createLogger, type Logger } from './shared/infrastructure/logger.js';
import {
  createPrismaClient,
  PrismaTransactionRunner,
  type PrismaClient,
} from './shared/infrastructure/prisma.js';
import { BullMqJobQueue } from './shared/infrastructure/queue.js';
import { closeRedis, createRedis } from './shared/infrastructure/redis.js';

// Composition root (plan §1.3): later slices add one adapter field each.
export type Container = {
  readonly config: Config;
  readonly lifecycle: Lifecycle;
  readonly logger: Logger;
  readonly errorReporter: ErrorReporter;
  readonly prisma: PrismaClient;
  readonly tx: TransactionRunner;
  readonly clock: Clock;
  readonly redis: Redis;
  /** Implements the JobQueue port; schedule/unschedule are for the job runner only. */
  readonly jobQueue: BullMqJobQueue;
  readonly jobRegistry: JobRegistry;
  readonly queuePrefix: string;
};

export type ContainerOverrides = {
  service?: 'api' | 'worker';
  clock?: Clock;
  errorReporter?: ErrorReporter;
  /** Redis key prefix for queues; defaults to `av:<NODE_ENV>` so tests and dev never collide. */
  queuePrefix?: string;
};

export function buildContainer(config: Config, overrides: ContainerOverrides = {}): Container {
  const lifecycle = new Lifecycle();
  const logger = createLogger(config, { service: overrides.service ?? 'api' });
  const errorReporter = overrides.errorReporter ?? createErrorReporter(config);
  // Prisma and Redis connect lazily on first use, so startup never needs either service.
  const prisma = createPrismaClient(config, logger);
  const redis = createRedis(config, logger, { forWorker: false });
  const queuePrefix = overrides.queuePrefix ?? `av:${config.NODE_ENV}`;
  const jobQueue = new BullMqJobQueue({ redis, prefix: queuePrefix });
  // Hooks run in reverse: job workers (registered later) → queues → Redis → Prisma → reporter.
  lifecycle.onShutdown('error-reporter', () => errorReporter.flush(2_000));
  lifecycle.onShutdown('prisma', () => prisma.$disconnect());
  lifecycle.onShutdown('redis', () => closeRedis(redis));
  lifecycle.onShutdown('job-queue', () => jobQueue.close());
  return {
    config,
    lifecycle,
    logger,
    errorReporter,
    prisma,
    tx: new PrismaTransactionRunner(prisma),
    clock: overrides.clock ?? systemClock,
    redis,
    jobQueue,
    jobRegistry: new JobRegistry(),
    queuePrefix,
  };
}
