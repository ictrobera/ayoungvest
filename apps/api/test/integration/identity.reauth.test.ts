import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobWorkers } from '../../src/jobs/runner.js';
import { Argon2PasswordHasher } from '../../src/modules/identity/infrastructure/argon2.hasher.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { captureLogs } from '../helpers/log-capture.js';

// PP1.1-S08: POST /auth/reauthenticate, the requireRecentAuth guard and POST /auth/password/change
// (SEC-03). Re-authentication failures share the sign-in lockout (A-4, D-243); a change sends the
// "password changed" email (D-243).
const logs = captureLogs();
const { app, container, clock, mailer } = buildTestApp({
  logger: logs.logger,
  queuePrefix: `av:test:${randomUUID()}`,
});
const { prisma, redis } = container;
const t0 = new Date('2026-01-01T00:00:00.000Z');
const MINUTE = 60 * 1000;
const EMAIL = 'abebe@example.com';
const PASSWORD = 'correct horse battery';
const WRONG = 'wrong horse battery';
const NEW_PASSWORD = 'a brand new passphrase';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check: () => boolean | Promise<boolean>, timeoutMs = 8_000) {
  const start = Date.now();
  while (!(await check())) {
    if (Date.now() - start > timeoutMs) throw new Error('waitFor timed out');
    await sleep(25);
  }
}
/** Waits until the outbox is drained and `count` emails have arrived; then nothing more. */
async function emails(count: number) {
  await waitFor(
    async () => (await prisma.outboxEvent.count({ where: { dispatchedAt: null } })) === 0,
  );
  await waitFor(() => mailer.sent.length >= count);
  await sleep(300);
  return mailer.sent;
}

let passwordHash: string;
type Client = Awaited<ReturnType<typeof signInAs>>;
const member = (overrides: Parameters<typeof createVerifiedUser>[1] = {}) =>
  createVerifiedUser(container, { email: EMAIL, passwordHash, ...overrides });
const reauth = (client: Client, password: string) =>
  client.agent
    .post('/api/v1/auth/reauthenticate')
    .set('X-CSRF-Token', client.csrf)
    .send({ password });
const change = (client: Client, newPassword = NEW_PASSWORD) =>
  client.agent
    .post('/api/v1/auth/password/change')
    .set('X-CSRF-Token', client.csrf)
    .send({ newPassword });
const signIn = (password: string, email = EMAIL) =>
  request(app)
    .post('/api/v1/auth/sign-in')
    .set('X-Forwarded-For', '203.0.113.70')
    .send({ email, password });

async function clearCounters() {
  for (const pattern of ['rl:*', 'rlc:*', 'login_fail:*', 'login_lock:*']) {
    const keys = await redis.keys(pattern);
    if (keys.length > 0) await redis.del(...keys);
  }
}

beforeAll(async () => {
  passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
  startJobWorkers(container);
});
beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters();
  clock.set(t0);
  mailer.clear();
  logs.lines.length = 0;
});
afterAll(async () => {
  await clearCounters();
  await container.lifecycle.shutdown();
});

describe('re-authentication and password change (PP1.1-S08)', () => {
  it('[SEC-01] visitors get 401 from both endpoints', async () => {
    const r = await request(app).post('/api/v1/auth/reauthenticate').send({ password: PASSWORD });
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('UNAUTHENTICATED');
    const c = await request(app)
      .post('/api/v1/auth/password/change')
      .send({ newPassword: NEW_PASSWORD });
    expect(c.status).toBe(401);
    expect(c.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('[SEC-03] change without re-authentication → 403 REAUTH_REQUIRED', async () => {
    const client = await signInAs(app, container, await member());
    const res = await change(client).expect(403);
    expect(res.body.error.code).toBe('REAUTH_REQUIRED');
  });

  it('[SEC-03] wrong password → 401; right → 204; then change → 204, other sessions end, this one stays', async () => {
    const user = await member();
    const client = await signInAs(app, container, user);
    const other = await signInAs(app, container, user);

    const wrong = await reauth(client, WRONG).expect(401);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
    await reauth(client, PASSWORD).expect(204);
    const session = await prisma.session.findUniqueOrThrow({ where: { id: client.sessionId } });
    expect(session.reauthAt).toEqual(t0);

    const res = await change(client).expect(204);
    expect(res.text).toBe('');
    const left = await prisma.session.findMany({ where: { userId: user.id } });
    expect(left.map((s) => s.id)).toEqual([client.sessionId]);
    const stillIn = await client.agent.get('/api/v1/auth/session').expect(200);
    expect(stillIn.body.data.user).toMatchObject({ id: user.id });
    const signedOut = await other.agent.get('/api/v1/auth/session').expect(200);
    expect(signedOut.body.data.user).toBeNull();

    await signIn(PASSWORD).expect(401);
    await signIn(NEW_PASSWORD).expect(200);
  });

  it('[D-243] a change sends one "password changed" email', async () => {
    const client = await signInAs(app, container, await member());
    await reauth(client, PASSWORD).expect(204);
    await change(client).expect(204);
    const sent = await emails(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe(EMAIL);
    expect(sent[0]!.subject).toBe('Your AyoungVest password was changed');
    expect(sent[0]!.text).toContain(
      `Reset your password: ${container.config.APP_ORIGIN}/forgot-password`,
    );
  });

  it('[SEC-03] the window is 10 minutes: 9 min 59 s → 204; 10 min 1 s → 403', async () => {
    const client = await signInAs(app, container, await member());
    await reauth(client, PASSWORD).expect(204);
    clock.set(new Date(t0.getTime() + 10 * MINUTE + 1000));
    const late = await change(client).expect(403);
    expect(late.body.error.code).toBe('REAUTH_REQUIRED');

    clock.set(t0);
    await reauth(client, PASSWORD).expect(204);
    clock.set(new Date(t0.getTime() + 10 * MINUTE - 1000));
    await change(client).expect(204);
  });

  it('[A-4] 5 wrong re-entries lock re-authentication and sign-in for that email (429 SIGN_IN_LOCKED)', async () => {
    const client = await signInAs(app, container, await member());
    for (let i = 0; i < 5; i += 1) await reauth(client, WRONG).expect(401);
    const locked = await reauth(client, PASSWORD).expect(429);
    expect(locked.body.error.code).toBe('SIGN_IN_LOCKED');
    const signInLocked = await signIn(PASSWORD).expect(429);
    expect(signInLocked.body.error.code).toBe('SIGN_IN_LOCKED');
  });

  it('[SEC-01] a missing CSRF token → 403 CSRF_INVALID on both', async () => {
    const client = await signInAs(app, container, await member());
    const r = await client.agent.post('/api/v1/auth/reauthenticate').send({ password: PASSWORD });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('CSRF_INVALID');
    const c = await client.agent
      .post('/api/v1/auth/password/change')
      .send({ newPassword: NEW_PASSWORD });
    expect(c.status).toBe(403);
    expect(c.body.error.code).toBe('CSRF_INVALID');
  });

  it('[SEC-01] a member changes only their own password', async () => {
    const abebe = await member();
    const other = await createVerifiedUser(container, {
      email: 'other@example.com',
      passwordHash,
    });
    const client = await signInAs(app, container, other);
    await reauth(client, PASSWORD).expect(204);
    await change(client).expect(204);
    await signIn(PASSWORD).expect(200); // Abebe's password is unchanged
    await signIn(NEW_PASSWORD, 'other@example.com').expect(200);
    expect(abebe.email).toBe(EMAIL);
  });

  it('a 9-character new password → 422 and nothing changes', async () => {
    const client = await signInAs(app, container, await member());
    await reauth(client, PASSWORD).expect(204);
    const res = await change(client, 'ninechars').expect(422);
    expect(res.body.error.details.fieldErrors.newPassword).toEqual(['PASSWORD_LENGTH']);
    await signIn(PASSWORD).expect(200);
  });

  it('an account without a password cannot re-authenticate by password (401)', async () => {
    const user = await createVerifiedUser(container, { email: 'google@example.com' });
    const client = await signInAs(app, container, user);
    const res = await reauth(client, PASSWORD).expect(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('no log line contains a password or the email', async () => {
    const client = await signInAs(app, container, await member());
    await reauth(client, WRONG).expect(401);
    await reauth(client, PASSWORD).expect(204);
    await change(client).expect(204);
    expect(logs.lines.length).toBeGreaterThan(0);
    for (const secret of [PASSWORD, WRONG, NEW_PASSWORD, EMAIL]) {
      expect(logs.text()).not.toContain(secret);
    }
  });
});
