import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import type { DomainEvent } from '../../src/shared/application/events.js';
import type { ErrorContext, ErrorReporter } from '../../src/shared/application/ports.js';
import {
  OutboxDispatcher,
  OutboxHandlerRegistry,
  outboxCounts,
} from '../../src/shared/infrastructure/outbox.js';
import { buildTestApp } from '../helpers/app.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';

// Test-only event types, declared the way modules declare theirs (PM0.2-S08).
declare module '../../src/shared/application/events.js' {
  interface DomainEventMap {
    'test.happened': { n: number };
    'test.unhandled': { n: number };
  }
}

type Line = {
  level: 'debug' | 'info' | 'warn' | 'error';
  obj: Record<string, unknown>;
  msg: string;
};

class FakeLogger {
  readonly lines: Line[] = [];
  debug = (obj: Record<string, unknown>, msg: string) =>
    this.lines.push({ level: 'debug', obj, msg });
  info = (obj: Record<string, unknown>, msg: string) =>
    this.lines.push({ level: 'info', obj, msg });
  warn = (obj: Record<string, unknown>, msg: string) =>
    this.lines.push({ level: 'warn', obj, msg });
  error = (obj: Record<string, unknown>, msg: string) =>
    this.lines.push({ level: 'error', obj, msg });
}

class FakeErrorReporter implements ErrorReporter {
  readonly reports: { error: unknown; context: ErrorContext }[] = [];
  captureException(error: unknown, context: ErrorContext): void {
    this.reports.push({ error, context });
  }
  async flush(): Promise<void> {}
}

const clock = new FakeClock();
const { container } = buildTestApp({ clock });
const { prisma, tx, events } = container;

function dispatcher(
  registry: OutboxHandlerRegistry,
  options: { random?: () => number; instanceId?: string } = {},
) {
  const logger = new FakeLogger();
  const errorReporter = new FakeErrorReporter();
  const d = new OutboxDispatcher({
    prisma,
    registry,
    clock,
    logger,
    errorReporter,
    instanceId: options.instanceId ?? 'test-1',
    workerMode: 'separate',
    random: options.random ?? (() => 0.5),
  });
  return { d, logger, errorReporter };
}

const publish = (n: number, type: 'test.happened' | 'test.unhandled' = 'test.happened') =>
  tx.run((t) => events.publish(t, { type, payload: { n } }));

beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(new Date('2026-01-01T00:00:00.000Z'));
});
afterAll(() => container.lifecycle.shutdown());

describe('EventPublisher (real PostgreSQL)', () => {
  it('stores an event published in a committed transaction and delivers it once', async () => {
    const received: DomainEvent<'test.happened'>[] = [];
    const registry = new OutboxHandlerRegistry();
    registry.on('test.happened', async (event) => {
      received.push(event);
    });
    await publish(7);

    const { d } = dispatcher(registry);
    expect(await d.pollOnce()).toBe(1);
    expect(await d.pollOnce()).toBe(0);

    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      type: 'test.happened',
      payload: { n: 7 },
      occurredAt: '2026-01-01T00:00:00.000Z',
    });
    const row = await prisma.outboxEvent.findFirstOrThrow();
    expect(row.dispatchedAt).toEqual(clock.now());
    expect(row.lockedUntil).toBeNull();
  });

  it('stores nothing when the transaction rolls back', async () => {
    let calls = 0;
    const registry = new OutboxHandlerRegistry();
    registry.on('test.happened', async () => {
      calls += 1;
    });
    await expect(
      tx.run(async (t) => {
        await events.publish(t, { type: 'test.happened', payload: { n: 1 } });
        throw new Error('use case failed');
      }),
    ).rejects.toThrow('use case failed');

    const { d } = dispatcher(registry);
    await d.pollOnce();
    expect(await prisma.outboxEvent.count()).toBe(0);
    expect(calls).toBe(0);
  });
});

describe('OutboxDispatcher (real PostgreSQL)', () => {
  it('delivers each of 50 events exactly once with two dispatchers polling at the same time', async () => {
    const calls = new Map<number, number>();
    const registry = new OutboxHandlerRegistry();
    registry.on('test.happened', async ({ payload }) => {
      calls.set(payload.n, (calls.get(payload.n) ?? 0) + 1);
    });
    for (let n = 0; n < 50; n += 1) await publish(n);

    const a = dispatcher(registry, { instanceId: 'a' }).d;
    const b = dispatcher(registry, { instanceId: 'b' }).d;
    const [handledA, handledB] = await Promise.all([a.pollOnce(), b.pollOnce()]);

    expect(handledA + handledB).toBe(50);
    expect(calls.size).toBe(50);
    expect([...calls.values()].every((count) => count === 1)).toBe(true);
    expect(await prisma.outboxEvent.count({ where: { dispatchedAt: null } })).toBe(0);
  });

  it('retries a failed event after an exponential delay and records the error', async () => {
    let fail = true;
    const registry = new OutboxHandlerRegistry();
    registry.on('test.happened', async () => {
      if (fail) throw new Error('downstream unavailable');
    });
    await publish(1);
    const { d, logger } = dispatcher(registry, { random: () => 0.5 }); // jitter factor exactly 1

    await d.pollOnce();
    let row = await prisma.outboxEvent.findFirstOrThrow();
    expect(row).toMatchObject({
      attempts: 1,
      dispatchedAt: null,
      lastError: 'downstream unavailable',
    });
    // 2^1 s = 2 s, no jitter with random() = 0.5.
    expect(row.lockedUntil?.getTime()).toBe(clock.now().getTime() + 2_000);
    expect(
      logger.lines.filter((l) => l.level === 'warn' && l.msg === 'outbox handler failed'),
    ).toHaveLength(1);

    fail = false;
    clock.advance(1_999);
    expect(await d.pollOnce()).toBe(0); // still waiting
    clock.advance(1);
    expect(await d.pollOnce()).toBe(1);
    row = await prisma.outboxEvent.findFirstOrThrow();
    expect(row.attempts).toBe(1);
    expect(row.dispatchedAt).not.toBeNull();
  });

  it('applies ±20 % jitter and caps the delay at 10 minutes', async () => {
    const registry = new OutboxHandlerRegistry();
    registry.on('test.happened', async () => {
      throw new Error('nope');
    });
    await publish(1);
    await prisma.outboxEvent.updateMany({ data: { attempts: 8 } });

    const { d } = dispatcher(registry, { random: () => 0 }); // −20 %
    await d.pollOnce();
    const row = await prisma.outboxEvent.findFirstOrThrow();
    // attempt 9: 2^9 s = 512 s → −20 % = 409.6 s.
    expect(row.lockedUntil?.getTime()).toBe(clock.now().getTime() + 409_600);

    clock.advance(409_600);
    await prisma.outboxEvent.updateMany({ data: { attempts: 9, lockedUntil: null } });
    const high = dispatcher(registry, { random: () => 1 }).d; // +20 %
    await high.pollOnce();
    // attempt 10 is the last: dead-lettered, no further delay.
    expect((await prisma.outboxEvent.findFirstOrThrow()).lockedUntil).toBeNull();
  });

  it('dead-letters after 10 attempts: warns with the count, reports once, stops selecting it', async () => {
    const registry = new OutboxHandlerRegistry();
    registry.on('test.happened', async () => {
      throw new Error('always broken');
    });
    await publish(1);
    const { d, logger, errorReporter } = dispatcher(registry);

    for (let attempt = 1; attempt <= 10; attempt += 1) {
      expect(await d.pollOnce()).toBe(1);
      clock.advance(11 * 60_000); // past any backoff
    }
    expect(await d.pollOnce()).toBe(0);

    const row = await prisma.outboxEvent.findFirstOrThrow();
    expect(row).toMatchObject({ attempts: 10, dispatchedAt: null, lockedUntil: null });
    const deadLines = logger.lines.filter((l) => l.msg === 'outbox event dead-lettered');
    expect(deadLines).toHaveLength(1);
    expect(deadLines[0]).toMatchObject({
      level: 'warn',
      obj: { type: 'test.happened', deadLetters: 1 },
    });
    expect(errorReporter.reports).toHaveLength(1);
    expect(await outboxCounts(prisma)).toEqual({ pending: 0, dead: 1 });
  });

  it('skips a row leased by another dispatcher until the lease expires', async () => {
    const registry = new OutboxHandlerRegistry();
    let calls = 0;
    registry.on('test.happened', async () => {
      calls += 1;
    });
    await publish(1);
    await prisma.outboxEvent.updateMany({
      data: { lockedUntil: new Date(clock.now().getTime() + 30_000) },
    });
    const { d } = dispatcher(registry);

    expect(await d.pollOnce()).toBe(0);
    clock.advance(30_001);
    expect(await d.pollOnce()).toBe(1);
    expect(calls).toBe(1);
  });

  it('marks an event without handlers dispatched and warns', async () => {
    await publish(1, 'test.unhandled');
    const { d, logger } = dispatcher(new OutboxHandlerRegistry());

    expect(await d.pollOnce()).toBe(1);
    expect((await prisma.outboxEvent.findFirstOrThrow()).dispatchedAt).not.toBeNull();
    expect(logger.lines).toContainEqual(
      expect.objectContaining({ level: 'warn', msg: 'outbox event has no handler' }),
    );
  });

  it('handles at most 100 events per poll, in created order', async () => {
    const seen: number[] = [];
    const registry = new OutboxHandlerRegistry();
    registry.on('test.happened', async ({ payload }) => {
      seen.push(payload.n);
    });
    for (let n = 0; n < 150; n += 1) {
      await publish(n);
      clock.advance(1);
    }
    const { d } = dispatcher(registry);

    expect(await d.pollOnce()).toBe(100);
    expect(await d.pollOnce()).toBe(50);
    expect(seen).toEqual([...Array(150).keys()]);
  }, 30_000); // 150 one-at-a-time transactions: slow on a busy machine; this tests count and order, not speed

  it('stop() waits for the running batch', async () => {
    let finished = false;
    let started!: () => void;
    const running = new Promise<void>((resolve) => (started = resolve));
    const registry = new OutboxHandlerRegistry();
    registry.on('test.happened', async () => {
      started();
      await new Promise((resolve) => setTimeout(resolve, 300));
      finished = true;
    });
    await publish(1);
    const { d, logger } = dispatcher(registry, { instanceId: 'host-1-abc' });

    d.start();
    await running;
    await d.stop();

    expect(finished).toBe(true);
    expect(logger.lines).toContainEqual({
      level: 'info',
      obj: { instanceId: 'host-1-abc', workerMode: 'separate' },
      msg: 'outbox dispatcher started',
    });
  });
});
