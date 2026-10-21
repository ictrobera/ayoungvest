import type { Config } from './config/env.js';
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

// Composition root (plan §1.3): later slices add one adapter field each.
export type Container = {
  readonly config: Config;
  readonly lifecycle: Lifecycle;
  readonly logger: Logger;
  readonly errorReporter: ErrorReporter;
  readonly prisma: PrismaClient;
  readonly tx: TransactionRunner;
  readonly clock: Clock;
};

export function buildContainer(config: Config, overrides: { clock?: Clock } = {}): Container {
  const lifecycle = new Lifecycle();
  const logger = createLogger(config, { service: 'api' });
  const errorReporter = createErrorReporter(config);
  // Prisma connects lazily on the first query, so startup never needs the database.
  const prisma = createPrismaClient(config, logger);
  lifecycle.onShutdown('error-reporter', () => errorReporter.flush(2_000));
  lifecycle.onShutdown('prisma', () => prisma.$disconnect());
  return {
    config,
    lifecycle,
    logger,
    errorReporter,
    prisma,
    tx: new PrismaTransactionRunner(prisma),
    clock: overrides.clock ?? systemClock,
  };
}
