import { createHmac } from 'node:crypto';

import type { Redis } from 'ioredis';

import type { ErrorReporter } from '../../../shared/application/ports.js';
import { describeError } from '../../../shared/infrastructure/connection-log.js';
import { withTimeout } from '../../../shared/infrastructure/rate-limiter.redis.js';
import type { AttemptCounter } from '../application/ports.js';

// Failed sign-in attempts in Redis (PP1.1-S06, ACC-04): `login_fail:<key>` counts failures and
// `login_lock:<key>` is the lock; both expire on their own. Keys are HMACs, so Redis never holds
// an email (D-169). If Redis is unreachable the lockout is skipped and the outage reported, at
// most once a minute (founder decision, same stance as the rate limits).

const OUTAGE_REPORT_MS = 60_000;

// INCR, and set the expiry only on the first failure, so the window starts there.
const FAIL_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count
`;

type Log = (obj: Record<string, unknown>, msg: string) => void;

export class RedisAttemptCounter implements AttemptCounter {
  private lastOutageReport: number | undefined;

  constructor(
    private readonly deps: {
      redis: Redis;
      pepper: string;
      logger: { error: Log };
      errorReporter: ErrorReporter;
      now?: () => number;
    },
  ) {}

  lockedFor(key: string): Promise<number> {
    return this.guarded(async () => {
      const ttl = await withTimeout(this.deps.redis.ttl(this.lockKey(key)));
      return Math.max(0, ttl);
    }, 0);
  }

  recordFailure(key: string, windowSec: number): Promise<number> {
    return this.guarded(
      () =>
        withTimeout(
          this.deps.redis.eval(
            FAIL_SCRIPT,
            1,
            this.failKey(key),
            String(windowSec),
          ) as Promise<number>,
        ),
      0,
    );
  }

  lock(key: string, seconds: number): Promise<void> {
    return this.guarded(async () => {
      await withTimeout(this.deps.redis.set(this.lockKey(key), '1', 'EX', seconds));
    }, undefined);
  }

  clear(key: string): Promise<void> {
    return this.guarded(async () => {
      await withTimeout(this.deps.redis.del(this.failKey(key), this.lockKey(key)));
    }, undefined);
  }

  private hash(key: string): string {
    return createHmac('sha256', this.deps.pepper).update(key).digest('hex').slice(0, 32);
  }

  private failKey(key: string): string {
    return `login_fail:${this.hash(key)}`;
  }

  private lockKey(key: string): string {
    return `login_lock:${this.hash(key)}`;
  }

  private async guarded<T>(command: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await command();
    } catch (error) {
      const now = (this.deps.now ?? Date.now)();
      if (this.lastOutageReport === undefined || now - this.lastOutageReport >= OUTAGE_REPORT_MS) {
        this.lastOutageReport = now;
        this.deps.logger.error(
          { reason: describeError(error) },
          'sign-in attempt counter unavailable; skipping the lockout',
        );
        this.deps.errorReporter.captureException(error, { component: 'attempt-counter' });
      }
      return fallback;
    }
  }
}
