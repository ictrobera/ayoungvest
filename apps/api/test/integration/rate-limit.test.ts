import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config/env.js';
import { buildContainer } from '../../src/container.js';
import type { ErrorContext } from '../../src/shared/application/ports.js';
import { errorHandler } from '../../src/shared/http/middleware/error-handler.js';
import type { DbCounters } from '../../src/shared/infrastructure/counters.js';
import { DbRateLimiter } from '../../src/shared/infrastructure/rate-limiter.db.js';
import { buildTestApp } from '../helpers/app.js';
import { clearRateLimitKeys } from '../helpers/rate-limit.js';

// Rate limiting on the database counters (PM0.2-S11; PP1.14-H2, before Redis): shared counters
// across instances, hashed keys (D-169/D-187), the RateLimiter port, and fail-open behavior when
// the store fails.

const config = loadConfig();
const { container: admin } = buildTestApp();
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const clear = () => clearRateLimitKeys(admin.prisma);

beforeAll(clear);
afterAll(async () => {
  await clear();
  await admin.lifecycle.shutdown();
});

describe('rateLimit middleware (real database)', () => {
  it('shares the health counter across two app instances and stores no raw IP', async () => {
    const one = buildTestApp();
    const two = buildTestApp();
    for (let i = 0; i < 60; i += 1) {
      const app = i % 2 ? one.app : two.app;
      const res = await request(app).get('/api/v1/health').set('X-Forwarded-For', '198.51.100.23');
      expect(res.status).not.toBe(429);
    }
    const res = await request(one.app).get('/api/v1/health');
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
    expect((await request(one.app).get('/api/v1/health/live')).status).toBe(200); // never limited

    const keys = (
      await admin.prisma.counter.findMany({ where: { key: { startsWith: 'rl:' } } })
    ).map((row) => row.key);
    expect(keys.length).toBeGreaterThan(0);
    // The rule window is part of the name (PP1.9-S03): rl:<policy>:<keyBy>:<windowSec>:…
    expect(keys.every((k) => /^rl:health:ip:60:ip:[0-9a-f]{32}$/.test(k))).toBe(true);
    expect(keys.join(' ')).not.toMatch(/127\.0\.0\.1|::1|198\.51/);
    await one.container.lifecycle.shutdown();
    await two.container.lifecycle.shutdown();
  });
});

describe('DbRateLimiter (real database)', () => {
  it('allows max hits, denies the next with a retry time, and resets after the window', async () => {
    const { container } = buildTestApp();
    const { rateLimiter } = container;
    for (let i = 0; i < 3; i += 1)
      expect((await rateLimiter.hit('test:x', 2, 3)).allowed).toBe(true);
    const denied = await rateLimiter.hit('test:x', 2, 3);
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSec).toBeGreaterThan(0);
    expect(denied.retryAfterSec).toBeLessThanOrEqual(2);
    await sleep(2_200);
    expect((await rateLimiter.hit('test:x', 2, 3)).allowed).toBe(true);
    await container.lifecycle.shutdown();
  });

  it('fails open when the store fails and reports once', async () => {
    const failing = { hit: () => Promise.reject(new Error('down')) } as unknown as DbCounters;
    const reports: ErrorContext[] = [];
    const limiter = new DbRateLimiter({
      counters: failing,
      logger: { error: () => {} },
      errorReporter: { captureException: (_e, c) => void reports.push(c), flush: async () => {} },
    });
    const started = Date.now();
    const first = await limiter.hit('test:dead', 60, 1);
    const second = await limiter.hit('test:dead', 60, 1);
    expect(first.allowed && second.allowed).toBe(true);
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(reports).toHaveLength(1);
  });
});

describe('rateLimit with the database unreachable', () => {
  it('keeps serving: health fails open, the auth fallback still limits', async () => {
    // Nothing listens on port 1, so every counter call fails at once.
    const deadContainer = buildContainer({
      ...config,
      DATABASE_URL: 'postgresql://x:y@127.0.0.1:1/none',
    });
    const deadApp = createApp(deadContainer);
    for (let i = 0; i < 65; i += 1) {
      const res = await request(deadApp).get('/api/v1/health');
      expect(res.status).not.toBe(429); // fails open (503 from the dependency check is expected)
    }
    const authApp = express()
      .post('/t', ...deadContainer.rateLimit('signUp'), (_req, res) => {
        res.json({});
      })
      .use(
        errorHandler({ logger: deadContainer.logger, errorReporter: deadContainer.errorReporter }),
      );
    for (let i = 0; i < 20; i += 1) expect((await request(authApp).post('/t')).status).toBe(200);
    expect((await request(authApp).post('/t')).status).toBe(429); // in-memory fallback
    await deadContainer.lifecycle.shutdown();
  }, 60_000);
});
