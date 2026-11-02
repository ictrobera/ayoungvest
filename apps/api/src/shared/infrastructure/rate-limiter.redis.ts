import type { Redis } from 'ioredis';
import { RedisStore, type RedisReply } from 'rate-limit-redis';

import type { ErrorReporter, RateLimiter } from '../application/ports.js';

import { describeError } from './connection-log.js';

// Redis-backed rate limiting (PM0.2-S11, plan M0.2 T10). Every command has a short timeout, so a
// Redis outage costs a request at most ~0.5 s instead of waiting for ioredis to reconnect.

const COMMAND_TIMEOUT_MS = 500;
const OUTAGE_REPORT_MS = 60_000;

export function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Redis command timed out')), COMMAND_TIMEOUT_MS);
  });
  promise.catch(() => {});
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** The rate-limit-redis store for one middleware rule. */
export function createRedisRateLimitStore(redis: Redis, prefix: string): RedisStore {
  return new RedisStore({
    prefix,
    sendCommand: (command: string, ...args: string[]) =>
      withTimeout(redis.call(command, ...args) as Promise<RedisReply>),
  });
}

// Fixed window: INCR, set the expiry on the first hit, return the count and the remaining TTL.
const HIT_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('TTL', KEYS[1])
return { count, ttl }
`;

type Log = (obj: Record<string, unknown>, msg: string) => void;

/** Domain-level counters (`hit(key, windowSec, max)`), keyed `rlc:<key>`; fail open on errors. */
export class RedisRateLimiter implements RateLimiter {
  private lastOutageReport: number | undefined;

  constructor(
    private readonly deps: {
      redis: Redis;
      logger: { error: Log };
      errorReporter: ErrorReporter;
      now?: () => number;
    },
  ) {}

  async hit(
    key: string,
    windowSec: number,
    max: number,
  ): Promise<{ allowed: boolean; retryAfterSec: number; remaining: number }> {
    try {
      const [count, ttl] = (await withTimeout(
        this.deps.redis.eval(HIT_SCRIPT, 1, `rlc:${key}`, String(windowSec)) as Promise<
          [number, number]
        >,
      )) as [number, number];
      const allowed = count <= max;
      return {
        allowed,
        retryAfterSec: allowed ? 0 : Math.max(1, ttl),
        remaining: Math.max(0, max - count),
      };
    } catch (error) {
      const now = (this.deps.now ?? Date.now)();
      if (this.lastOutageReport === undefined || now - this.lastOutageReport >= OUTAGE_REPORT_MS) {
        this.lastOutageReport = now;
        this.deps.logger.error(
          { reason: describeError(error) },
          'rate limiter unavailable; failing open',
        );
        this.deps.errorReporter.captureException(error, { component: 'rate-limiter' });
      }
      return { allowed: true, retryAfterSec: 0, remaining: max };
    }
  }
}
