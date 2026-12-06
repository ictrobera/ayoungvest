import type {
  DomainEvent,
  DomainEventType,
  EventHandler,
  NewDomainEvent,
} from '../application/events.js';
import type { ErrorReporter, EventPublisher, Tx } from '../application/ports.js';
import type { Clock } from '../domain/clock.js';
import { newId } from '../domain/ids.js';

import { describeError } from './connection-log.js';
import { asPrismaTx, type PrismaClient } from './prisma.js';

// Transactional outbox (PM0.2-S08, plan M0.2 T7, D-180). Delivery is at least once with a 30 s
// lease per event; several dispatchers can run at once and share the work. The job tick delivers
// due events (PP1.14-H1, D-618). Failed events retry
// after min(2^attempts s, 10 min) ±20 %, and are dead-lettered after 10 attempts.

const BATCH_SIZE = 100;
const LEASE_MS = 30_000;
export const MAX_ATTEMPTS = 10;
const MAX_ERROR_LENGTH = 2_000;
const DEAD_LETTER_REPORT_MS = 60 * 60_000;
const POLL_ERROR_REPORT_MS = 60_000;

type Log = (obj: Record<string, unknown>, msg: string) => void;
type OutboxLogger = { debug: Log; info: Log; warn: Log; error: Log };

export class PrismaOutboxPublisher implements EventPublisher {
  /** `onPublished` lets the process run a job tick after the request (PP1.14-H1). */
  constructor(
    private readonly clock: Clock,
    private readonly onPublished?: () => void,
  ) {}

  async publish<T extends DomainEventType>(tx: Tx, event: NewDomainEvent<T>): Promise<void> {
    await asPrismaTx(tx).outboxEvent.create({
      data: {
        id: newId(),
        type: event.type,
        payload: event.payload as object,
        createdAt: this.clock.now(),
      },
    });
    this.onPublished?.();
  }
}

export class OutboxHandlerRegistry {
  private readonly handlers = new Map<string, EventHandler<DomainEventType>[]>();

  /** Adds a handler; several per type are allowed and run in registration order. */
  on<T extends DomainEventType>(type: T, handler: EventHandler<T>): void {
    const list = this.handlers.get(type) ?? [];
    list.push(handler as unknown as EventHandler<DomainEventType>);
    this.handlers.set(type, list);
  }

  handlersFor(type: string): readonly EventHandler<DomainEventType>[] {
    return this.handlers.get(type) ?? [];
  }
}

export const truncateError = (error: unknown): string =>
  (error instanceof Error ? error.message : String(error)).slice(0, MAX_ERROR_LENGTH);

/** Delay before retry number `attempts`: min(2^attempts s, 10 min), ±20 % jitter. */
export function retryDelayMs(attempts: number, random: () => number): number {
  const base = Math.min(2 ** attempts * 1_000, 10 * 60_000);
  return Math.round(base * (0.8 + random() * 0.4));
}

/** Pending = waiting for delivery or retry; dead = dead-lettered. Read-only. */
export async function outboxCounts(
  prisma: PrismaClient,
): Promise<{ pending: number; dead: number }> {
  const [pending, dead] = await Promise.all([
    prisma.outboxEvent.count({ where: { dispatchedAt: null, attempts: { lt: MAX_ATTEMPTS } } }),
    prisma.outboxEvent.count({ where: { dispatchedAt: null, attempts: { gte: MAX_ATTEMPTS } } }),
  ]);
  return { pending, dead };
}

/**
 * Resets dead-lettered events for delivery (PP1.2-S02, D-180, D-252): the given ids, or the oldest
 * dead events when `ids` is omitted, at most `limit`. Returns the ids actually reset. Runs in the
 * caller's transaction, next to the audit entry for the requeue.
 */
export async function requeueDeadEvents(
  tx: Tx,
  select: { ids?: readonly string[]; limit: number },
): Promise<string[]> {
  const db = asPrismaTx(tx);
  const dead = await db.outboxEvent.findMany({
    where: {
      dispatchedAt: null,
      attempts: { gte: MAX_ATTEMPTS },
      ...(select.ids ? { id: { in: [...select.ids] } } : {}),
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: select.limit,
    select: { id: true },
  });
  const ids = dead.map((row) => row.id);
  if (ids.length > 0) {
    await db.outboxEvent.updateMany({
      where: { id: { in: ids } },
      data: { attempts: 0, lockedUntil: null, lastError: null },
    });
  }
  return ids;
}

type DispatcherDeps = {
  prisma: PrismaClient;
  registry: OutboxHandlerRegistry;
  clock: Clock;
  logger: OutboxLogger;
  errorReporter: ErrorReporter;
  random?: () => number;
};

export class OutboxDispatcher {
  private lastDeadLetterReport = 0;
  private lastPollErrorReport: number | undefined;

  constructor(private readonly deps: DispatcherDeps) {}

  /**
   * Delivers due events in batches until none are left; returns how many it handled. A failing
   * database is logged (at most once a minute) and counts as nothing handled.
   */
  async deliverDue(): Promise<number> {
    let total = 0;
    try {
      for (;;) {
        const handled = await this.pollOnce();
        total += handled;
        if (handled < BATCH_SIZE) break;
      }
      this.lastPollErrorReport = undefined;
      await this.reportDeadLettersHourly();
    } catch (error) {
      // Usually the database is unreachable; Prisma's connection log already reports that.
      const now = this.deps.clock.now().getTime();
      if (
        this.lastPollErrorReport === undefined ||
        now - this.lastPollErrorReport >= POLL_ERROR_REPORT_MS
      ) {
        this.lastPollErrorReport = now;
        this.deps.logger.warn({ reason: describeError(error) }, 'outbox poll failed');
      }
    }
    return total;
  }

  /** Claims and delivers up to 100 due events in created order; returns how many it handled. */
  async pollOnce(): Promise<number> {
    const { prisma, clock } = this.deps;
    const now = clock.now();
    const candidates = await prisma.outboxEvent.findMany({
      where: { dispatchedAt: null, attempts: { lt: MAX_ATTEMPTS }, ...due(now) },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: BATCH_SIZE,
      select: { id: true },
    });
    let handled = 0;
    for (const { id } of candidates) {
      if (await this.claimAndDeliver(id)) handled += 1;
    }
    return handled;
  }

  private async claimAndDeliver(id: string): Promise<boolean> {
    const { prisma, clock, logger } = this.deps;
    const now = clock.now();
    // Portable claim: the affected-rows count tells whether this dispatcher won the row.
    const claimed = await prisma.outboxEvent.updateMany({
      where: { id, dispatchedAt: null, attempts: { lt: MAX_ATTEMPTS }, ...due(now) },
      data: { lockedUntil: new Date(now.getTime() + LEASE_MS) },
    });
    if (claimed.count !== 1) return false;

    const row = await prisma.outboxEvent.findUniqueOrThrow({ where: { id } });
    const handlers = this.deps.registry.handlersFor(row.type);
    if (handlers.length === 0) {
      logger.warn({ eventId: id, type: row.type }, 'outbox event has no handler');
      await this.markDispatched(id);
      return true;
    }
    const event = {
      id,
      type: row.type,
      payload: row.payload,
      occurredAt: row.createdAt.toISOString(),
    } as DomainEvent;
    try {
      for (const handler of handlers) await handler(event);
      await this.markDispatched(id);
      logger.debug({ eventId: id, type: row.type }, 'outbox event dispatched');
    } catch (error) {
      await this.recordFailure(id, row.type, row.attempts + 1, error);
    }
    return true;
  }

  private async markDispatched(id: string): Promise<void> {
    await this.deps.prisma.outboxEvent.update({
      where: { id },
      data: { dispatchedAt: this.deps.clock.now(), lockedUntil: null },
    });
  }

  private async recordFailure(
    id: string,
    type: string,
    attempts: number,
    error: unknown,
  ): Promise<void> {
    const { prisma, clock, logger, errorReporter } = this.deps;
    const dead = attempts >= MAX_ATTEMPTS;
    const retryAt = dead
      ? null
      : new Date(clock.now().getTime() + retryDelayMs(attempts, this.deps.random ?? Math.random));
    await prisma.outboxEvent.update({
      where: { id },
      data: { attempts, lastError: truncateError(error), lockedUntil: retryAt },
    });
    const reason = describeError(error);
    if (!dead) {
      logger.warn(
        { eventId: id, type, attempt: attempts, retryAt, reason },
        'outbox handler failed',
      );
      return;
    }
    const { dead: deadLetters } = await outboxCounts(prisma);
    logger.warn({ eventId: id, type, attempts, deadLetters, reason }, 'outbox event dead-lettered');
    errorReporter.captureException(error, { eventId: id, type, attempts });
  }

  private async reportDeadLettersHourly(): Promise<void> {
    const now = this.deps.clock.now();
    if (now.getTime() - this.lastDeadLetterReport < DEAD_LETTER_REPORT_MS) return;
    this.lastDeadLetterReport = now.getTime();
    const { dead } = await outboxCounts(this.deps.prisma);
    if (dead > 0) this.deps.logger.warn({ deadLetters: dead }, 'outbox has dead-lettered events');
  }
}

/** Not leased, or the lease / retry delay has passed. */
const due = (now: Date) => ({ OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }] });
