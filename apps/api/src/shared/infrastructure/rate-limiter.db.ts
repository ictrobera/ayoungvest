import type { IncrementResponse, Options, Store } from 'express-rate-limit';

import type { ErrorReporter, RateLimiter } from '../application/ports.js';

import { describeError } from './connection-log.js';
import type { DbCounters } from './counters.js';

// Rate limiting on the database counters (PP1.14-H2, D-618; before: Redis, PM0.2-S11). Keys are
// `rl:<policy>:<hmac>` for the route limits and `rlc:<key>` for the domain counters, as before.

const OUTAGE_REPORT_MS = 60_000;

/** The express-rate-limit store for one middleware rule (wrapped by ResilientStore). */
export class DbRateLimitStore implements Store {
  localKeys = false;

  constructor(
    private readonly counters: DbCounters,
    readonly prefix: string,
    private windowMs: number,
  ) {}

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  async increment(key: string): Promise<IncrementResponse> {
    const { count, resetAt } = await this.counters.hit(this.prefix + key, this.windowMs);
    return { totalHits: count, resetTime: resetAt };
  }

  async decrement(key: string): Promise<void> {
    await this.counters.decrement(this.prefix + key);
  }

  async resetKey(key: string): Promise<void> {
    await this.counters.clear(this.prefix + key);
  }
}

type Log = (obj: Record<string, unknown>, msg: string) => void;

/** Domain-level counters (`hit(key, windowSec, max)`), keyed `rlc:<key>`; fail open on errors. */
export class DbRateLimiter implements RateLimiter {
  private lastOutageReport: number | undefined;

  constructor(
    private readonly deps: {
      counters: DbCounters;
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
      const { count, resetAt } = await this.deps.counters.hit(`rlc:${key}`, windowSec * 1000);
      const allowed = count <= max;
      const now = (this.deps.now ?? Date.now)();
      return {
        allowed,
        retryAfterSec: allowed ? 0 : Math.max(1, Math.ceil((resetAt.getTime() - now) / 1000)),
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
