import { createHmac } from 'node:crypto';

import type { Request, RequestHandler } from 'express';
import {
  ipKeyGenerator,
  MemoryStore,
  rateLimit as expressRateLimit,
  type IncrementResponse,
  type Options,
  type Store,
} from 'express-rate-limit';

import { RateLimitedError } from '../../application/errors.js';
import type { ErrorReporter } from '../../application/ports.js';
import {
  SENSITIVE_AUTH_POLICIES,
  type KeyBy,
  type PolicyName,
  type RateLimitPolicies,
  type RateRule,
} from '../rate-limit-policies.js';

import { markRateLimit } from './rate-limit-mark.js';

// `rateLimit(policyName)` (PM0.2-S11, plan M0.2 T10, D-169, D-187, D-188). Counters live in the database
// (PP1.14-H2) so limits hold across processes. Keys never contain a raw IP, email or token: they are
// HMAC-SHA256 with RATE_LIMIT_PEPPER. When the store fails, the sensitive auth policies use a
// per-instance in-memory limiter with the same limits and everything else is allowed; the outage
// is logged at error and reported at most once a minute.

type Log = (obj: Record<string, unknown>, msg: string) => void;

export type RateLimitDeps = {
  policies: RateLimitPolicies;
  pepper: string;
  /** Builds the shared (database) store for one rule; injected so http/ doesn't import infrastructure. */
  createStore: (prefix: string, windowMs: number) => Store;
  logger: { info: Log; warn: Log; error: Log };
  errorReporter: ErrorReporter;
  now?: () => number;
};

const OUTAGE_REPORT_MS = 60_000;
const COUNT_LOG_MS = 60_000;

/** Wraps the shared store: falls back (or allows) on errors and rebuilds it for the next request. */
class ResilientStore implements Store {
  localKeys = false;
  prefix: string;
  private primary: Store | undefined;
  private readonly fallback: MemoryStore | undefined;
  private options: Options | undefined;

  constructor(
    private readonly build: () => Store,
    sensitive: boolean,
    private readonly onError: (error: unknown) => void,
    prefix: string,
  ) {
    this.prefix = prefix;
    this.fallback = sensitive ? new MemoryStore() : undefined;
  }

  init(options: Options): void {
    this.options = options;
    this.fallback?.init(options);
  }

  private store(): Store {
    if (!this.primary) {
      this.primary = this.build();
      // A failed init (the store down at start) surfaces on the next increment, which rebuilds.
      void Promise.resolve(this.options && this.primary.init?.(this.options)).catch(() => {});
    }
    return this.primary;
  }

  async increment(key: string): Promise<IncrementResponse> {
    try {
      return await this.store().increment(key);
    } catch (error) {
      this.primary = undefined;
      this.onError(error);
      if (this.fallback) return this.fallback.increment(key);
      return { totalHits: 0, resetTime: undefined };
    }
  }

  async decrement(key: string): Promise<void> {
    try {
      await this.store().decrement(key);
    } catch {
      this.primary = undefined;
      await this.fallback?.decrement(key);
    }
  }

  async resetKey(key: string): Promise<void> {
    try {
      await this.store().resetKey(key);
    } catch {
      this.primary = undefined;
      await this.fallback?.resetKey(key);
    }
  }
}

export function createRateLimit(deps: RateLimitDeps): (policy: PolicyName) => RequestHandler[] {
  const now = deps.now ?? Date.now;
  const hash = (value: string) =>
    createHmac('sha256', deps.pepper).update(value).digest('hex').slice(0, 32);
  let lastOutageReport: number | undefined;
  const onStoreError = (policy: PolicyName) => (error: unknown) => {
    const t = now();
    if (lastOutageReport !== undefined && t - lastOutageReport < OUTAGE_REPORT_MS) return;
    lastOutageReport = t;
    const reason = error instanceof Error ? error.message : String(error);
    deps.logger.error(
      { policy, reason },
      'rate limit store unavailable; failing open (auth: in-memory)',
    );
    deps.errorReporter.captureException(error, { component: 'rate-limit', policy });
  };

  // 429 counts per policy, logged at most once a minute (counts only, D-187).
  const blocked = new Map<string, number>();
  let lastCountLog = now();
  const countBlocked = (policy: PolicyName, keyBy: KeyBy) => {
    const label = `${policy}:${keyBy}`;
    blocked.set(label, (blocked.get(label) ?? 0) + 1);
    if (now() - lastCountLog >= COUNT_LOG_MS) {
      deps.logger.info({ blocked: Object.fromEntries(blocked) }, 'rate limit 429 counts');
      blocked.clear();
      lastCountLog = now();
    }
  };

  const warned = new Set<string>();
  const keyFor = (req: Request, rule: RateRule, policy: PolicyName): string => {
    const ipKey = () => `ip:${hash(ipKeyGenerator(req.ip ?? ''))}`;
    if (rule.keyBy === 'ip') return ipKey();
    if (rule.keyBy === 'user') {
      const userId = (req as { actor?: { userId?: string } }).actor?.userId;
      return userId ? `user:${userId}` : ipKey();
    }
    const body = (req as { valid?: { body?: Record<string, unknown> } }).valid?.body ?? {};
    const value = body[rule.keyBy];
    if (typeof value === 'string' && value.trim() !== '') {
      const normalized = rule.keyBy === 'email' ? value.trim().toLowerCase() : value;
      return `${rule.keyBy}:${hash(normalized)}`;
    }
    if (!warned.has(`${policy}:${rule.keyBy}`)) {
      warned.add(`${policy}:${rule.keyBy}`);
      deps.logger.warn(
        { policy, keyBy: rule.keyBy },
        'rate limit key missing from the validated body; using the IP key (run validate() first)',
      );
    }
    return ipKey();
  };

  const cache = new Map<PolicyName, RequestHandler[]>();
  return (policy) => {
    const rules = deps.policies[policy];
    if (!rules) throw new Error(`Unknown rate-limit policy "${policy}"`);
    const cached = cache.get(policy);
    if (cached) return cached;
    const handlers = rules.map((rule) => {
      // The window is part of the name so two rules with the same key (per minute and per hour,
      // PP1.9-S03) keep separate counters.
      const prefix = `rl:${policy}:${rule.keyBy}:${rule.windowSec}:`;
      const windowMs = rule.windowSec * 1_000;
      const handler = expressRateLimit({
        windowMs,
        limit: rule.max,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        // A server error (5xx) gives the attempt back, so a failing API never locks anyone out;
        // wrong passwords (401), our own 429s and other 4xx still count (D-421).
        skipFailedRequests: true,
        requestWasSuccessful: (_req, res) => res.statusCode < 500,
        keyGenerator: (req) => keyFor(req, rule, policy),
        store: new ResilientStore(
          () => deps.createStore(prefix, windowMs),
          SENSITIVE_AUTH_POLICIES.has(policy),
          onStoreError(policy),
          prefix,
        ),
        // Our key generator already groups IPv6 and hashes; skip the library's raw-IP checks.
        validate: { keyGeneratorIpFallback: false, ip: false },
        handler: (req, _res, next, options) => {
          countBlocked(policy, rule.keyBy);
          const resetTime = (req as { rateLimit?: { resetTime?: Date } }).rateLimit?.resetTime;
          const retryAfterSec = Math.max(
            1,
            Math.ceil(((resetTime?.getTime() ?? now() + options.windowMs) - now()) / 1_000),
          );
          // Per-IP trips say "your network" and never reveal whether an account exists (D-188).
          next(
            new RateLimitedError(
              retryAfterSec,
              'RATE_LIMITED',
              rule.keyBy === 'ip' ? { scope: 'network' } : undefined,
            ),
          );
        },
      });
      return markRateLimit(handler, [policy]);
    });
    cache.set(policy, handlers);
    return handlers;
  };
}
