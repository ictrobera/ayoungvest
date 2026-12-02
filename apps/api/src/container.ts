import type { RequestHandler } from 'express';
import type { Redis } from 'ioredis';

import { ConfigError, type Config } from './config/env.js';
import { JobRegistry } from './jobs/registry.js';
import { PrismaDisplayNames } from './modules/identity/infrastructure/prisma-display-names.js';
import { PrismaEmailRecipients } from './modules/identity/infrastructure/prisma-email-recipients.js';
import type {
  Cache,
  DisplayNames,
  ErrorReporter,
  EmailRecipients,
  EventPublisher,
  Mailer,
  RateLimiter,
  Storage,
  TransactionRunner,
} from './shared/application/ports.js';
import { systemClock, type Clock } from './shared/domain/clock.js';
import { createRateLimit } from './shared/http/middleware/rate-limit.js';
import {
  resolveRateLimitPolicies,
  type PolicyName,
  type RateLimitPolicies,
} from './shared/http/rate-limit-policies.js';
import { RedisCache } from './shared/infrastructure/cache.redis.js';
import { EmailTemplateRegistry } from './shared/infrastructure/email/templates.js';
import { createErrorReporter } from './shared/infrastructure/error-reporter.sentry.js';
import { Lifecycle } from './shared/infrastructure/lifecycle.js';
import { createLogger, type Logger } from './shared/infrastructure/logger.js';
import { createMailer } from './shared/infrastructure/mailer.factory.js';
import { OutboxHandlerRegistry, PrismaOutboxPublisher } from './shared/infrastructure/outbox.js';
import {
  createPrismaClient,
  PrismaTransactionRunner,
  type PrismaClient,
} from './shared/infrastructure/prisma.js';
import { BullMqJobQueue } from './shared/infrastructure/queue.js';
import {
  createRedisRateLimitStore,
  RedisRateLimiter,
} from './shared/infrastructure/rate-limiter.redis.js';
import { closeRedis, createRedis } from './shared/infrastructure/redis.js';
import { S3Storage } from './shared/infrastructure/storage.s3.js';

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
  /** Domain events, stored in the outbox inside the caller's transaction (PM0.2-S08). */
  readonly events: EventPublisher;
  /** Outbox event handlers; the dispatcher runs where the job workers run (D-180). */
  readonly outboxHandlers: OutboxHandlerRegistry;
  /** S3-compatible object storage: RustFS locally, Cloudflare R2 when hosted (PM0.2-S09). */
  readonly storage: Storage;
  /** SMTP (Mailpit locally) or Resend, from MAIL_PROVIDER (PM0.2-S10). */
  readonly mailer: Mailer;
  readonly emailTemplates: EmailTemplateRegistry;
  /** Route middleware for a rate-limit policy (PM0.2-S11): `router.post(..., ...rateLimit('signUp'), ...)`. */
  readonly rateLimit: (policy: PolicyName) => RequestHandler[];
  /** The rate-limit rules as running, after RATE_LIMIT_OVERRIDES (shown to admins, PP1.13-S03b). */
  readonly rateLimitPolicies: RateLimitPolicies;
  /** Domain-level counters (ACC-04, NET-03, …). */
  readonly rateLimiter: RateLimiter;
  /** Current address of an account at send time, from the users table (PP1.1-S01, D-184). */
  readonly emailRecipients: EmailRecipients;
  /** Current display names from profiles, for the audit log (PP1.2-S01, D-251 A-4). */
  readonly displayNames: DisplayNames;
  /** JSON key-value cache on Redis, failing open (PP1.3-S07). */
  readonly cache: Cache;
};

export type ContainerOverrides = {
  service?: 'api' | 'worker';
  clock?: Clock;
  errorReporter?: ErrorReporter;
  /** Redis key prefix for queues; defaults to `av:<NODE_ENV>` so tests and dev never collide. */
  queuePrefix?: string;
  mailer?: Mailer;
  emailRecipients?: EmailRecipients;
  /** Log capture in tests (PP1.1-S03): a logger writing to a test stream. */
  logger?: Logger;
};

export function buildContainer(config: Config, overrides: ContainerOverrides = {}): Container {
  const lifecycle = new Lifecycle();
  const logger = overrides.logger ?? createLogger(config, { service: overrides.service ?? 'api' });
  const errorReporter = overrides.errorReporter ?? createErrorReporter(config);
  // Prisma and Redis connect lazily on first use, so startup never needs either service.
  const prisma = createPrismaClient(config, logger);
  const redis = createRedis(config, logger, { forWorker: false });
  const queuePrefix = overrides.queuePrefix ?? `av:${config.NODE_ENV}`;
  const jobQueue = new BullMqJobQueue({ redis, prefix: queuePrefix });
  const clock = overrides.clock ?? systemClock;
  const limits = resolveRateLimitPolicies(config.RATE_LIMIT_OVERRIDES);
  if (limits.problems.length > 0) throw new ConfigError(limits.problems);
  if (Object.keys(limits.overridden).length > 0) {
    // Names and values only; limits aren't secret (D-188).
    logger.info({ overridden: limits.overridden }, 'rate limit overrides active');
  }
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
    clock,
    redis,
    jobQueue,
    jobRegistry: new JobRegistry(),
    queuePrefix,
    events: new PrismaOutboxPublisher(clock),
    outboxHandlers: new OutboxHandlerRegistry(),
    storage: new S3Storage(config),
    mailer: overrides.mailer ?? createMailer(config),
    emailTemplates: new EmailTemplateRegistry(),
    rateLimit: createRateLimit({
      policies: limits.policies,
      pepper: config.RATE_LIMIT_PEPPER,
      createStore: (prefix) => createRedisRateLimitStore(redis, prefix),
      logger,
      errorReporter,
    }),
    rateLimitPolicies: limits.policies,
    rateLimiter: new RedisRateLimiter({ redis, logger, errorReporter }),
    emailRecipients: overrides.emailRecipients ?? new PrismaEmailRecipients(prisma),
    displayNames: new PrismaDisplayNames(prisma),
    cache: new RedisCache(redis),
  };
}
