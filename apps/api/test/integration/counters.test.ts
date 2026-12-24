import { randomUUID } from 'node:crypto';

import { afterAll, describe, expect, it } from 'vitest';

import { DbCache } from '../../src/shared/infrastructure/cache.db.js';
import { DbCounters } from '../../src/shared/infrastructure/counters.js';
import { buildTestApp } from '../helpers/app.js';
import { captureLogs } from '../helpers/log-capture.js';
import { clearCacheEntries, clearCounters } from '../helpers/rate-limit.js';

// Counters, flags and the cache in the database (PP1.14-H2, D-618; they were in Redis). Each test
// uses its own key prefix and a controllable time.

const logs = captureLogs();
const { container } = buildTestApp({ logger: logs.logger });
const { prisma } = container;
const prefix = `test-${randomUUID()}:`;
let now = Date.UTC(2026, 0, 1);
const counters = new DbCounters(prisma, () => now);
const cache = new DbCache(prisma, () => now);
const key = (name: string) => `${prefix}${name}`;

afterAll(async () => {
  await clearCounters(prisma, prefix);
  await clearCacheEntries(prisma, prefix);
  await container.lifecycle.shutdown();
});

describe('DbCounters (real PostgreSQL)', () => {
  it('counts in a window that starts at the first hit, then starts again', async () => {
    const first = await counters.hit(key('w'), 60_000);
    expect(first).toEqual({ count: 1, resetAt: new Date(now + 60_000) });
    now += 30_000;
    expect((await counters.hit(key('w'), 60_000)).count).toBe(2);
    now += 30_000; // the window has ended
    const again = await counters.hit(key('w'), 60_000);
    expect(again).toEqual({ count: 1, resetAt: new Date(now + 60_000) });
  });

  it('counts 50 hits at once exactly', async () => {
    const results = await Promise.all(
      Array.from({ length: 50 }, () => counters.hit(key('burst'), 60_000)),
    );
    expect(results.map((r) => r.count).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 50 }, (_, i) => i + 1),
    );
  });

  it('decrements, never below zero, and clears', async () => {
    await counters.hit(key('d'), 60_000);
    await counters.decrement(key('d'));
    await counters.decrement(key('d'));
    expect((await prisma.counter.findUnique({ where: { key: key('d') } }))?.count).toBe(0);
    await counters.clear(key('d'));
    expect(await prisma.counter.findUnique({ where: { key: key('d') } })).toBeNull();
  });

  it('setOnce: true once while live, again after it expires; set and remainingMs', async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () => counters.setOnce(key('once'), 1_000)),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
    now += 1_000;
    expect(await counters.setOnce(key('once'), 1_000)).toBe(true);

    expect(await counters.remainingMs(key('lock'))).toBe(0);
    await counters.set(key('lock'), 900_000);
    expect(await counters.remainingMs(key('lock'))).toBe(900_000);
  });

  it('a new window, a burst and a live flag leave no failed statement in the log (D-694)', async () => {
    const from = logs.lines.length;
    await counters.hit(key('quiet'), 60_000); // no live row yet
    await Promise.all(Array.from({ length: 20 }, () => counters.hit(key('quiet-burst'), 60_000)));
    await Promise.all(
      Array.from({ length: 10 }, () => counters.setOnce(key('quiet-flag'), 60_000)),
    );
    expect(await counters.setOnce(key('quiet-flag'), 60_000)).toBe(false); // still live
    const failed = logs.lines.slice(from).filter((line) => line.includes('"prisma error"'));
    expect(failed).toEqual([]);
  });

  it('purgeExpired deletes only expired counters and cache entries', async () => {
    await counters.set(key('old'), 1_000);
    await counters.set(key('new'), 60_000);
    await cache.set(key('old-cache'), { a: 1 }, 1);
    now += 2_000;
    expect(await counters.purgeExpired()).toBeGreaterThanOrEqual(2);
    expect(await counters.remainingMs(key('new'))).toBeGreaterThan(0);
    expect(await prisma.counter.findUnique({ where: { key: key('old') } })).toBeNull();
  });
});

describe('DbCache (real PostgreSQL)', () => {
  it('stores JSON until it expires, replaces it, and deletes it', async () => {
    expect(await cache.get(key('c'))).toBeNull();
    await cache.set(key('c'), { ids: ['a', 'b'], n: 1 }, 30);
    expect(await cache.get(key('c'))).toEqual({ ids: ['a', 'b'], n: 1 });
    await cache.set(key('c'), 7, 30);
    expect(await cache.get<number>(key('c'))).toBe(7);
    now += 30_000;
    expect(await cache.get(key('c'))).toBeNull(); // expired counts as a miss
    await cache.set(key('c'), 'x', 30);
    await cache.del(key('c'));
    expect(await cache.get(key('c'))).toBeNull();
  });
});
