import type { Redis } from 'ioredis';
import { describe, expect, it, vi } from 'vitest';

import { RedisAttemptCounter } from './redis-attempt-counter.js';

// Fail open (PP1.1-S06): with Redis unreachable the lockout is skipped and reported once a minute.
function setup() {
  const reject = () => Promise.reject(new Error('redis down'));
  const redis = { ttl: reject, eval: reject, set: reject, del: reject } as unknown as Redis;
  const logger = { error: vi.fn() };
  const errorReporter = { captureException: vi.fn(), flush: vi.fn() };
  let now = 0;
  const counter = new RedisAttemptCounter({
    redis,
    pepper: 'test-pepper',
    logger,
    errorReporter,
    now: () => now,
  });
  return { counter, errorReporter, at: (ms: number) => (now = ms) };
}

describe('RedisAttemptCounter with Redis down (PP1.1-S06)', () => {
  it('answers "not locked" and "no failures" instead of throwing', async () => {
    const { counter } = setup();
    expect(await counter.lockedFor('k')).toBe(0);
    expect(await counter.recordFailure('k', 900)).toBe(0);
    await expect(counter.lock('k', 900)).resolves.toBeUndefined();
    await expect(counter.clear('k')).resolves.toBeUndefined();
  });

  it('reports the outage at most once a minute', async () => {
    const { counter, errorReporter, at } = setup();
    await counter.lockedFor('k');
    await counter.lockedFor('k');
    expect(errorReporter.captureException).toHaveBeenCalledTimes(1);
    at(60_000);
    await counter.lockedFor('k');
    expect(errorReporter.captureException).toHaveBeenCalledTimes(2);
  });
});
