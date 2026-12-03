import express, { type RequestHandler } from 'express';
import { MemoryStore, type Store } from 'express-rate-limit';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import type { ErrorContext } from '../../application/ports.js';
import {
  defaultRateLimitPolicies,
  resolveRateLimitPolicies,
  type PolicyName,
} from '../rate-limit-policies.js';

import { errorHandler } from './error-handler.js';
import { markRateLimit, rateLimitPoliciesOf } from './rate-limit-mark.js';
import { createRateLimit } from './rate-limit.js';
import { requestId } from './request-id.js';

type Line = { level: string; obj: Record<string, unknown>; msg: string };

function setup(
  options: { createStore?: () => Store; policies?: typeof defaultRateLimitPolicies } = {},
) {
  const lines: Line[] = [];
  const reports: ErrorContext[] = [];
  const log = (level: string) => (obj: Record<string, unknown>, msg: string) =>
    lines.push({ level, obj, msg });
  const rateLimit = createRateLimit({
    policies: options.policies ?? defaultRateLimitPolicies,
    pepper: 'unit-test-pepper',
    createStore: options.createStore ?? (() => new MemoryStore()),
    logger: { info: log('info'), warn: log('warn'), error: log('error') },
    errorReporter: { captureException: (_e, c) => void reports.push(c), flush: async () => {} },
  });
  const app = (policy: PolicyName, before: RequestHandler[] = []) =>
    express()
      .set('trust proxy', true)
      .use(requestId())
      .use(express.json())
      .post('/t', ...before, ...rateLimit(policy), (_req, res) => {
        res.json({ ok: true });
      })
      .use(
        errorHandler({
          logger: pino({ level: 'silent' }),
          errorReporter: { captureException: () => {}, flush: async () => {} },
        }),
      );
  return { app, lines, reports, rateLimit };
}

/** Stands in for validate(): exposes the parsed body as req.valid.body. */
const valid: RequestHandler = (req, _res, next) => {
  Object.assign(req, { valid: { body: req.body } });
  next();
};
const actor =
  (userId: string): RequestHandler =>
  (req, _res, next) => {
    Object.assign(req, { actor: { userId } });
    next();
  };

describe('rateLimit (memory store)', () => {
  it('signUp: 20 per hour per IP, then 429 RATE_LIMITED with Retry-After, request id and network scope', async () => {
    const app = setup().app('signUp');
    for (let i = 0; i < 20; i += 1) {
      expect((await request(app).post('/t').set('X-Forwarded-For', '203.0.113.7')).status).toBe(
        200,
      );
    }
    const res = await request(app).post('/t').set('X-Forwarded-For', '203.0.113.7');
    expect(res.status).toBe(429);
    expect(res.body.error).toMatchObject({ code: 'RATE_LIMITED', details: { scope: 'network' } });
    expect(res.body.error.requestId).toEqual(expect.any(String));
    expect(Number(res.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect((await request(app).post('/t').set('X-Forwarded-For', '203.0.113.8')).status).toBe(200);
  });

  it('counts per user when req.actor is set, per IP otherwise', async () => {
    const { app } = setup();
    const a = app('post', [actor('user-a')]);
    for (let i = 0; i < 20; i += 1) expect((await request(a).post('/t')).status).toBe(200);
    expect((await request(a).post('/t')).status).toBe(429);
    const b = app('post', [actor('user-b')]);
    expect((await request(b).post('/t')).status).toBe(200);
  });

  it('signIn: email keys are normalized; the email rule trips before the looser IP rule', async () => {
    const app = setup().app('signIn', [valid]);
    for (let i = 0; i < 10; i += 1) {
      const email = i % 2 ? ' Abebe@Example.com ' : 'abebe@example.com';
      expect((await request(app).post('/t').send({ email })).status).toBe(200);
    }
    const blocked = await request(app).post('/t').send({ email: 'ABEBE@example.com' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.details).toBeUndefined(); // account scope: no network hint
    expect((await request(app).post('/t').send({ email: 'other@example.com' })).status).toBe(200);
  });

  it('signIn: server errors give the attempt back; wrong passwords (401) still count (D-421)', async () => {
    let status = 500;
    const reply: RequestHandler = (_req, res, next) => {
      if (status === 200) return next();
      res.status(status).json({ error: { code: 'X' } });
    };
    const { rateLimit } = setup();
    const app = express()
      .use(express.json())
      .use(valid)
      .post('/t', ...rateLimit('signIn'), reply, (_req, res) => {
        res.json({ ok: true });
      })
      .use(
        errorHandler({
          logger: pino({ level: 'silent' }),
          errorReporter: { captureException: () => {}, flush: async () => {} },
        }),
      );
    const send = () => request(app).post('/t').send({ email: 'abebe@example.com' });
    for (let i = 0; i < 15; i += 1) expect((await send()).status).toBe(500);
    status = 401;
    for (let i = 0; i < 10; i += 1) expect((await send()).status).toBe(401);
    expect((await send()).status).toBe(429);
  });

  it('passwordForgot: the IP rule trips across different emails', async () => {
    const app = setup().app('passwordForgot', [valid]);
    for (let i = 0; i < 20; i += 1) {
      expect(
        (
          await request(app)
            .post('/t')
            .send({ email: `u${i}@example.com` })
        ).status,
      ).toBe(200);
    }
    const res = await request(app).post('/t').send({ email: 'u99@example.com' });
    expect(res.status).toBe(429);
    expect(res.body.error.details).toEqual({ scope: 'network' });
  });

  it('logs 429 counts per policy (counts only)', async () => {
    let now = 0;
    const lines: Line[] = [];
    const log = (level: string) => (obj: Record<string, unknown>, msg: string) =>
      lines.push({ level, obj, msg });
    const rateLimit = createRateLimit({
      policies: resolveRateLimitPolicies({ health: [{ windowSec: 60, max: 1, keyBy: 'ip' }] })
        .policies,
      pepper: 'p',
      createStore: () => new MemoryStore(),
      logger: { info: log('info'), warn: log('warn'), error: log('error') },
      errorReporter: { captureException: () => {}, flush: async () => {} },
      now: () => now,
    });
    const app = express()
      .post('/t', ...rateLimit('health'), (_req, res) => {
        res.json({});
      })
      .use(
        errorHandler({
          logger: pino({ level: 'silent' }),
          errorReporter: { captureException: () => {}, flush: async () => {} },
        }),
      );
    await request(app).post('/t');
    await request(app).post('/t');
    now = 61_000;
    await request(app).post('/t');
    expect(lines).toContainEqual({
      level: 'info',
      obj: { blocked: { 'health:ip': 2 } },
      msg: 'rate limit 429 counts',
    });
  });

  it('fails open for normal policies and falls back to memory for auth when the store throws', async () => {
    const broken = (): Store => ({
      increment: () => Promise.reject(new Error('connect ECONNREFUSED')),
      decrement: () => Promise.reject(new Error('down')),
      resetKey: () => Promise.reject(new Error('down')),
    });
    const { app, lines, reports } = setup({ createStore: broken });
    const post = app('post', [actor('u1')]);
    for (let i = 0; i < 25; i += 1) expect((await request(post).post('/t')).status).toBe(200);
    const signUp = app('signUp');
    for (let i = 0; i < 20; i += 1) expect((await request(signUp).post('/t')).status).toBe(200);
    expect((await request(signUp).post('/t')).status).toBe(429); // in-memory fallback still limits
    expect(lines.filter((l) => l.level === 'error')).toHaveLength(1); // throttled to once a minute
    expect(reports).toHaveLength(1);
  });

  it('throws at route definition for an unknown policy', () => {
    const { rateLimit } = setup();
    expect(() => rateLimit('nope' as PolicyName)).toThrow('Unknown rate-limit policy "nope"');
  });

  it('marks each handler with its policy, for the attachment test (PP1.14-S01, D-594)', () => {
    const { rateLimit } = setup();
    expect(rateLimit('signIn').map(rateLimitPoliciesOf)).toEqual([['signIn'], ['signIn']]);
    const plain: RequestHandler = (_req, _res, next) => next();
    expect(rateLimitPoliciesOf(plain)).toEqual([]);
    expect(rateLimitPoliciesOf(undefined)).toEqual([]);
    const wrapper = markRateLimit(plain, ['searchVisitor', 'searchMember']);
    expect(rateLimitPoliciesOf(wrapper)).toEqual(['searchVisitor', 'searchMember']);
    expect(Object.keys(wrapper)).toEqual([]); // not enumerable
  });
});

describe('rate-limit policies (D-187, D-188)', () => {
  it('has every §2.4 policy with the amended values', () => {
    expect(defaultRateLimitPolicies).toEqual({
      signUp: [{ windowSec: 3600, max: 20, keyBy: 'ip' }],
      signIn: [
        { windowSec: 900, max: 10, keyBy: 'email' },
        { windowSec: 900, max: 50, keyBy: 'ip' },
      ],
      passwordForgot: [
        { windowSec: 3600, max: 3, keyBy: 'email' },
        { windowSec: 3600, max: 20, keyBy: 'ip' },
      ],
      passwordReset: [
        { windowSec: 3600, max: 5, keyBy: 'token' },
        { windowSec: 3600, max: 30, keyBy: 'ip' },
      ],
      resendVerification: [
        { windowSec: 3600, max: 3, keyBy: 'email' },
        { windowSec: 3600, max: 20, keyBy: 'ip' },
      ],
      post: [{ windowSec: 3600, max: 20, keyBy: 'user' }],
      comment: [{ windowSec: 3600, max: 60, keyBy: 'user' }],
      connectionRequest: [{ windowSec: 3600, max: 30, keyBy: 'user' }],
      connectionsList: [{ windowSec: 3600, max: 60, keyBy: 'user' }], // PP1.5-S04 (A-6)
      likersList: [{ windowSec: 3600, max: 60, keyBy: 'user' }], // PP1.8-S08 (A-5)
      mentionSearch: [{ windowSec: 3600, max: 300, keyBy: 'user' }], // PP1.8-S10
      // PP1.9-S02 (D-e): search tiers.
      searchMember: [
        { windowSec: 60, max: 60, keyBy: 'user' },
        { windowSec: 3600, max: 600, keyBy: 'user' },
      ],
      searchNewAccount: [
        { windowSec: 60, max: 20, keyBy: 'user' },
        { windowSec: 3600, max: 200, keyBy: 'user' },
      ],
      searchVisitor: [
        { windowSec: 60, max: 20, keyBy: 'ip' },
        { windowSec: 3600, max: 200, keyBy: 'ip' },
      ],
      emailInvite: [{ windowSec: 86_400, max: 20, keyBy: 'user' }], // PP1.9-S05 (D-d)
      // PP1.12-S03a: the account-deletion email link, as the password reset link.
      deletionLink: [
        { windowSec: 3600, max: 5, keyBy: 'token' },
        { windowSec: 3600, max: 30, keyBy: 'ip' },
      ],
      // PP1.12-S05a: data-subject requests, 5 a day per account.
      dataRequest: [{ windowSec: 86_400, max: 5, keyBy: 'user' }],
      // PP1.11-S06a: appeals, also signed out by link token.
      appeal: [{ windowSec: 3600, max: 10, keyBy: 'ip' }],
      // PP1.11-S03a (D-470): a burst limit per account and per IP.
      report: [
        { windowSec: 60, max: 5, keyBy: 'user' },
        { windowSec: 60, max: 5, keyBy: 'ip' },
      ],
      message: [{ windowSec: 3600, max: 120, keyBy: 'user' }],
      ai: [{ windowSec: 60, max: 20, keyBy: 'user' }],
      upload: [{ windowSec: 3600, max: 60, keyBy: 'user' }],
      health: [{ windowSec: 60, max: 60, keyBy: 'ip' }],
      errorTest: [{ windowSec: 60, max: 1, keyBy: 'user' }], // PP1.14-S00b (D-592)
      cspReport: [{ windowSec: 60, max: 30, keyBy: 'ip' }], // PP1.14-S02 (D-595)
    });
  });

  it('applies valid overrides and rejects unsafe ones without echoing values', () => {
    const ok = resolveRateLimitPolicies({ signIn: [{ windowSec: 900, max: 20, keyBy: 'email' }] });
    expect(ok.problems).toEqual([]);
    expect(ok.policies.signIn).toEqual([{ windowSec: 900, max: 20, keyBy: 'email' }]);
    expect(ok.overridden).toEqual({ signIn: [{ windowSec: 900, max: 20, keyBy: 'email' }] });

    const bad = resolveRateLimitPolicies({
      nope: [],
      signUp: [],
      post: [{ windowSec: 60, max: 0, keyBy: 'user' }],
      comment: [{ windowSec: 60, max: 10_001, keyBy: 'user' }],
      report: [{ windowSec: 60, max: 5, keyBy: 'cookie' }],
    });
    expect(bad.problems).toHaveLength(5);
    expect(bad.problems.every((p) => p.startsWith('RATE_LIMIT_OVERRIDES — invalid'))).toBe(true);
  });
});
