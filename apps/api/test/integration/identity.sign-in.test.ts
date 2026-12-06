import { hash, type Algorithm } from '@node-rs/argon2';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { Argon2PasswordHasher } from '../../src/modules/identity/infrastructure/argon2.hasher.js';
import type { ErrorContext, ErrorReporter } from '../../src/shared/application/ports.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { captureLogs } from '../helpers/log-capture.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.1-S06: POST /auth/sign-in with the ACC-04 lockout (real database; counters in it since PP1.14-H2). D-235: the
// lockout is identical for emails without an account, and an account's state is revealed only
// after the correct password.
class FakeReporter implements ErrorReporter {
  readonly reports: ErrorContext[] = [];
  captureException(_error: unknown, context: ErrorContext) {
    this.reports.push(context);
  }
  async flush() {}
}

const logs = captureLogs();
const reporter = new FakeReporter();
const { app, container, clock } = buildTestApp({ logger: logs.logger, errorReporter: reporter });
const { prisma } = container;
const t0 = new Date('2026-01-01T00:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const COOKIE = container.config.SESSION_COOKIE_NAME;
const EMAIL = 'abebe@example.com';
const PASSWORD = 'correct horse battery';
const WRONG = 'wrong horse battery';

let passwordHash: string;
const user = (overrides: Parameters<typeof createVerifiedUser>[1] = {}) =>
  createVerifiedUser(container, { email: EMAIL, passwordHash, ...overrides });
const signIn = (email: string, password: string, ip = '203.0.113.30') =>
  request(app).post('/api/v1/auth/sign-in').set('X-Forwarded-For', ip).send({ email, password });
const setCookie = (res: request.Response): string => {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined;
  return header?.find((c) => c.startsWith(`${COOKIE}=`)) ?? '';
};
/** The error without its request ID, for comparing answers byte for byte. */
const answer = (res: request.Response) => {
  const error = { ...(res.body.error as Record<string, unknown>), requestId: undefined };
  return JSON.stringify({ status: res.status, error });
};

async function resetCounters() {
  await clearCounters(prisma, 'rl:', 'rlc:', 'login_fail:', 'login_lock:');
}

beforeAll(async () => {
  passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
});
beforeEach(async () => {
  await truncateAll(prisma);
  await resetCounters();
  clock.set(t0);
  reporter.reports.length = 0;
  logs.lines.length = 0;
});
afterAll(async () => {
  await resetCounters();
  await prisma.$disconnect();
});

describe('POST /auth/sign-in (PP1.1-S06)', () => {
  it('[ACC-04] correct credentials → 200, the session user, the cookie and last_active_at', async () => {
    const { id } = await user();
    const res = await signIn('  Abebe@Example.com ', PASSWORD).expect(200);
    expect(res.body.data.user).toMatchObject({ id, emailVerified: true, status: 'active' });
    const cookie = setCookie(res);
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=2592000']) {
      expect(cookie).toContain(flag);
    }
    const row = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(row.lastActiveAt).toEqual(t0);

    const session = await request(app)
      .get('/api/v1/auth/session')
      .set('Cookie', cookie.split(';')[0]!)
      .expect(200);
    expect(session.body.data.user.id).toBe(id);
  });

  it('[ACC-04] 5 wrong passwords → 401s; then even the right one → 429; after the lock ends → 200', async () => {
    await user();
    for (let i = 0; i < 5; i += 1) {
      const res = await signIn(EMAIL, WRONG).expect(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    }
    const locked = await signIn(EMAIL, PASSWORD).expect(429);
    expect(locked.body.error.code).toBe('SIGN_IN_LOCKED');
    const retryAfter = Number(locked.headers['retry-after']);
    expect(retryAfter).toBeGreaterThan(890);
    expect(retryAfter).toBeLessThanOrEqual(900);

    // The lock and the failures expire (as if 15 minutes had passed).
    await prisma.counter.updateMany({
      where: { key: { startsWith: 'login_' } },
      data: { expiresAt: new Date(Date.now() - 1) },
    });
    await signIn(EMAIL, PASSWORD).expect(200);
  });

  it('[D-235] an unknown email behaves exactly like a real one: same 401s, same lock, dummy hash', async () => {
    await user();
    const dummy = vi.spyOn(Argon2PasswordHasher.prototype, 'verifyDummy');
    for (let i = 0; i < 5; i += 1) {
      const real = await signIn(EMAIL, WRONG).expect(401);
      const unknown = await signIn('nobody@example.com', WRONG).expect(401);
      expect(answer(unknown)).toBe(answer(real));
    }
    expect(dummy).toHaveBeenCalledTimes(5);
    dummy.mockRestore();

    const realLocked = await signIn(EMAIL, WRONG).expect(429);
    const unknownLocked = await signIn('nobody@example.com', WRONG).expect(429);
    expect(unknownLocked.body.error.code).toBe('SIGN_IN_LOCKED');
    expect(answer(unknownLocked)).toBe(answer(realLocked));
  });

  it('a correct sign-in clears the failures', async () => {
    await user();
    for (let i = 0; i < 4; i += 1) await signIn(EMAIL, WRONG).expect(401);
    await signIn(EMAIL, PASSWORD).expect(200);
    for (let i = 0; i < 4; i += 1) await signIn(EMAIL, WRONG).expect(401);
    await signIn(EMAIL, PASSWORD).expect(200);
  });

  it('[D-235] the account state shows only after the correct password', async () => {
    const until = new Date(t0.getTime() + DAY);
    const cases = [
      { email: 'unverified@example.com', verified: false, status: 403, code: 'EMAIL_NOT_VERIFIED' },
      {
        email: 'suspended@example.com',
        accountStatus: 'suspended' as const,
        suspendedUntil: until,
        status: 403,
        code: 'ACCOUNT_SUSPENDED',
      },
      {
        email: 'open@example.com',
        accountStatus: 'suspended' as const,
        status: 403,
        code: 'ACCOUNT_SUSPENDED',
      },
      {
        email: 'banned@example.com',
        accountStatus: 'banned' as const,
        status: 403,
        code: 'ACCOUNT_BANNED',
      },
    ];
    for (const c of cases) {
      await user({
        email: c.email,
        ...(c.verified === false ? { verified: false } : {}),
        ...(c.accountStatus ? { status: c.accountStatus } : {}),
        ...(c.suspendedUntil ? { suspendedUntil: c.suspendedUntil } : {}),
      });
      const wrong = await signIn(c.email, WRONG).expect(401);
      expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
      expect(wrong.body.error.details).toBeUndefined();
      const right = await signIn(c.email, PASSWORD).expect(c.status);
      expect(right.body.error.code).toBe(c.code);
      expect(setCookie(right)).toBe('');
    }
    expect(await prisma.session.count()).toBe(0);

    const dated = await signIn('suspended@example.com', PASSWORD);
    expect(dated.body.error.details).toEqual({ suspendedUntil: until.toISOString() });
    const open = await signIn('open@example.com', PASSWORD);
    expect(open.body.error.details).toEqual({ suspendedUntil: null });
    const unverified = await signIn('unverified@example.com', PASSWORD);
    expect(unverified.body.error.details).toEqual({ canResend: true });
  });

  it('a suspension that has ended → 200 and the account is active again (A-2)', async () => {
    const { id } = await user({
      status: 'suspended',
      suspendedUntil: new Date(t0.getTime() - DAY),
    });
    await signIn(EMAIL, PASSWORD).expect(200);
    const row = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ status: 'active', suspendedUntil: null });
  });

  it('accounts being deleted answer like a wrong password, and count toward the lock (A-3)', async () => {
    await user({ status: 'pending_deletion' });
    await user({ email: 'deleted@example.com', status: 'deleted' });
    const pending = await signIn(EMAIL, PASSWORD).expect(401);
    const deleted = await signIn('deleted@example.com', PASSWORD).expect(401);
    const unknown = await signIn('nobody@example.com', PASSWORD).expect(401);
    expect(answer(pending)).toBe(answer(unknown));
    expect(answer(deleted)).toBe(answer(unknown));
    for (let i = 0; i < 4; i += 1) await signIn(EMAIL, PASSWORD).expect(401);
    await signIn(EMAIL, PASSWORD).expect(429);
  });

  it('an account without a password → the same 401, with the dummy hash', async () => {
    await createVerifiedUser(container, { email: EMAIL });
    const dummy = vi.spyOn(Argon2PasswordHasher.prototype, 'verifyDummy');
    const res = await signIn(EMAIL, PASSWORD).expect(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(dummy).toHaveBeenCalledTimes(1);
    dummy.mockRestore();
  });

  it('[SEC-03] a hash with weaker parameters is upgraded on sign-in', async () => {
    const weak = await hash(PASSWORD, {
      algorithm: 2 as Algorithm,
      memoryCost: 19456,
      timeCost: 1,
      parallelism: 1,
    });
    const { id } = await user({ passwordHash: weak });
    await signIn(EMAIL, PASSWORD).expect(200);
    const row = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(row.passwordHash).toContain('t=2');
    await signIn(EMAIL, PASSWORD).expect(200); // the new hash still works
  });

  it('[A-6] signing in with an old session cookie ends that session', async () => {
    const other = await signInAs(app, container, await createVerifiedUser(container));
    const { id } = await user();
    await other.agent
      .post('/api/v1/auth/sign-in')
      .send({ email: EMAIL, password: PASSWORD })
      .expect(200);
    expect(await prisma.session.count({ where: { id: other.sessionId } })).toBe(0);
    expect(await prisma.session.count({ where: { userId: id } })).toBe(1);
  });

  it('[D-235] counter store failing → sign-in still works and the failure is reported', async () => {
    await user();
    const failure = () => Promise.reject(new Error('counters down'));
    const { counters } = container;
    const spies = [
      vi.spyOn(counters, 'remainingMs').mockImplementation(failure),
      vi.spyOn(counters, 'hit').mockImplementation(failure),
      vi.spyOn(counters, 'clear').mockImplementation(failure),
    ];
    await signIn(EMAIL, WRONG).expect(401);
    await signIn(EMAIL, PASSWORD).expect(200);
    spies.forEach((spy) => spy.mockRestore());
    expect(reporter.reports).toContainEqual({ component: 'attempt-counter' });
  });

  it('[SEC-05] the 11th attempt for one email → 429 RATE_LIMITED, whatever the IP (D-188)', async () => {
    await user();
    for (let i = 0; i < 10; i += 1) {
      const res = await signIn(EMAIL, WRONG, `198.51.100.${i + 1}`);
      expect(res.status).toBe(i < 5 ? 401 : 429);
    }
    const res = await signIn(EMAIL, WRONG).expect(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });

  it('[SEC-05] the 51st attempt from one IP → 429 RATE_LIMITED (shared IPs, D-188)', async () => {
    for (let i = 0; i < 50; i += 1) {
      await signIn(`person${i}@example.com`, WRONG, '198.51.100.200').expect(401);
    }
    const res = await signIn('person50@example.com', WRONG, '198.51.100.200').expect(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
    expect(res.body.error.details).toEqual({ scope: 'network' });
  });

  it('malformed input → 422 before any lookup; a foreign Origin → 403', async () => {
    await signIn('not-an-email', PASSWORD).expect(422);
    await signIn(EMAIL, '').expect(422);
    await signIn(EMAIL, PASSWORD).set('Origin', 'https://evil.example').expect(403);
  });

  it('counter keys hold no email, and logs hold no password or email', async () => {
    await user();
    await signIn(EMAIL, WRONG).expect(401);
    await signIn(EMAIL, PASSWORD).expect(200);
    await signIn(EMAIL, WRONG).expect(401);
    const keys = (await prisma.counter.findMany({ where: { key: { startsWith: 'login_' } } })).map(
      (row) => row.key,
    );
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.join()).not.toContain('abebe');
    expect(logs.lines.length).toBeGreaterThan(0);
    for (const secret of [PASSWORD, WRONG, EMAIL]) expect(logs.text()).not.toContain(secret);
  });
});
