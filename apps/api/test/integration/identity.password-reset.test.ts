import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobWorkers } from '../../src/jobs/runner.js';
import { hashToken } from '../../src/modules/identity/domain/token.js';
import { Argon2PasswordHasher } from '../../src/modules/identity/infrastructure/argon2.hasher.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { captureLogs } from '../helpers/log-capture.js';

// PP1.1-S07: POST /auth/password/forgot and POST /auth/password/reset (ACC-05), end to end through
// the outbox and the email.send worker (fake mailer). Copy approved in D-241.
const logs = captureLogs();
const { app, container, clock, mailer } = buildTestApp({
  logger: logs.logger,
  queuePrefix: `av:test:${randomUUID()}`,
});
const { prisma, redis } = container;
const t0 = new Date('2026-01-01T00:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const EMAIL = 'abebe@example.com';
const OLD_PASSWORD = 'correct horse battery';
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
const tokenFrom = (text: string) => /reset-password\?token=([A-Za-z0-9_-]+)/.exec(text)![1]!;

let passwordHash: string;
const user = (overrides: Parameters<typeof createVerifiedUser>[1] = {}) =>
  createVerifiedUser(container, { email: EMAIL, passwordHash, ...overrides });
const forgot = (email: string, ip = '203.0.113.40') =>
  request(app).post('/api/v1/auth/password/forgot').set('X-Forwarded-For', ip).send({ email });
const reset = (token: string, newPassword = NEW_PASSWORD) =>
  request(app).post('/api/v1/auth/password/reset').send({ token, newPassword });
const signIn = (password: string, email = EMAIL) =>
  request(app)
    .post('/api/v1/auth/sign-in')
    .set('X-Forwarded-For', '203.0.113.41')
    .send({ email, password });
/** The answer without its request ID, for comparing byte for byte. */
const answer = (res: request.Response) =>
  JSON.stringify({ status: res.status, body: { ...res.body, requestId: undefined } });

/** Asks for a reset and returns the raw token from the newest reset email. */
async function requestResetToken(email = EMAIL): Promise<string> {
  const before = mailer.sent.length;
  await forgot(email).expect(202);
  const sent = await emails(before + 1);
  const resetEmails = sent.filter((m) => m.subject === 'Reset your AyoungVest password');
  return tokenFrom(resetEmails.at(-1)!.text);
}

async function clearCounters() {
  for (const pattern of ['rl:*', 'rlc:*', 'login_fail:*', 'login_lock:*']) {
    const keys = await redis.keys(pattern);
    if (keys.length > 0) await redis.del(...keys);
  }
}

beforeAll(async () => {
  passwordHash = await new Argon2PasswordHasher().hash(OLD_PASSWORD);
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

describe('POST /auth/password/forgot (PP1.1-S07)', () => {
  it('[ACC-05] an unknown email → 202 and no email; a known one → 202 and exactly one email', async () => {
    const unknown = await forgot('nobody@example.com').expect(202);
    expect(unknown.body.data).toEqual({ status: 'check_email' });
    await emails(0);
    expect(mailer.sent).toHaveLength(0);

    const { id } = await user();
    const known = await forgot(EMAIL).expect(202);
    expect(answer(known)).toBe(answer(unknown)); // nothing shows whether the account exists
    const sent = await emails(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe(EMAIL);
    expect(sent[0]!.subject).toBe('Reset your AyoungVest password');
    for (const line of [
      'Someone asked to reset the password for your AyoungVest account. If it was you, choose a new password below.',
      'This link works for 1 hour and can be used once. If it expires, you can ask for a new one from the sign-in page.',
      'Choosing a new password signs you out on all your devices.',
      'Your password stays the same unless you use this link.',
      'Choose a new password',
    ]) {
      expect(sent[0]!.text).toContain(line);
    }
    const token = tokenFrom(sent[0]!.text);
    const row = await prisma.authToken.findUniqueOrThrow({
      where: { tokenHash: hashToken(token) },
    });
    expect(row).toMatchObject({ userId: id, purpose: 'password_reset', usedAt: null });
    expect(row.expiresAt).toEqual(new Date(t0.getTime() + HOUR));
  });

  it('a newer request invalidates the older link; only the newest works', async () => {
    await user();
    const first = await requestResetToken();
    const second = await requestResetToken();
    expect(first).not.toBe(second);
    const old = await reset(first).expect(400);
    expect(old.body.error.code).toBe('RESET_LINK_INVALID');
    await reset(second).expect(204);
  });

  it('accounts being deleted get no email; suspended and banned accounts do', async () => {
    await createVerifiedUser(container, { email: 'gone@example.com', status: 'deleted' });
    await createVerifiedUser(container, {
      email: 'leaving@example.com',
      status: 'pending_deletion',
    });
    await createVerifiedUser(container, { email: 'paused@example.com', status: 'suspended' });
    await createVerifiedUser(container, { email: 'banned@example.com', status: 'banned' });
    for (const email of [
      'gone@example.com',
      'leaving@example.com',
      'paused@example.com',
      'banned@example.com',
    ]) {
      await forgot(email).expect(202);
    }
    const sent = await emails(2);
    expect(sent.map((m) => m.to).sort()).toEqual(['banned@example.com', 'paused@example.com']);
  });

  it('[SEC-05] the 4th request for one email within an hour → 429 RATE_LIMITED', async () => {
    await user();
    for (let i = 0; i < 3; i += 1) await forgot(EMAIL, `203.0.113.${50 + i}`).expect(202);
    const res = await forgot(EMAIL, '203.0.113.60').expect(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });

  it('malformed input → 422 before any lookup; a foreign Origin → 403', async () => {
    const bad = await forgot('not-an-email').expect(422);
    expect(bad.body.error.code).toBe('VALIDATION_FAILED');
    await request(app)
      .post('/api/v1/auth/password/forgot')
      .set('Origin', 'https://evil.example')
      .send({ email: EMAIL })
      .expect(403);
  });
});

describe('POST /auth/password/reset (PP1.1-S07)', () => {
  it('[ACC-05] a valid link sets the new password, signs out every device and clears the link', async () => {
    const member = await user();
    const phone = await signInAs(app, container, member);
    const laptop = await signInAs(app, container, member);
    const token = await requestResetToken();

    const res = await reset(token).expect(204);
    expect(res.text).toBe('');
    expect(await prisma.session.count({ where: { userId: member.id } })).toBe(0);
    for (const client of [phone, laptop]) {
      const session = await client.agent.get('/api/v1/auth/session').expect(200);
      expect(session.body.data.user).toBeNull();
    }
    const row = await prisma.authToken.findUniqueOrThrow({
      where: { tokenHash: hashToken(token) },
    });
    expect(row.usedAt).toEqual(t0);

    await signIn(OLD_PASSWORD).expect(401);
    await signIn(NEW_PASSWORD).expect(200);
  });

  it('[D-243] a reset sends one "password changed" email, with a link to ask for a new reset', async () => {
    await user();
    const token = await requestResetToken();
    await reset(token).expect(204);
    const sent = await emails(2);
    expect(sent).toHaveLength(2);
    const changed = sent[1]!;
    expect(changed.to).toBe(EMAIL);
    expect(changed.subject).toBe('Your AyoungVest password was changed');
    for (const line of [
      'The password for your AyoungVest account was just changed.',
      "If you did this, you don't need to do anything.",
      "If you didn't, reset your password from the sign-in page now. That also signs you out on all your devices.",
      `Reset your password: ${container.config.APP_ORIGIN}/forgot-password`,
    ]) {
      expect(changed.text).toContain(line);
    }
    expect(changed.text).not.toContain('token=');

    // A rejected reset changes nothing, so it sends nothing.
    await reset(token).expect(400);
    await emails(2);
    expect(mailer.sent).toHaveLength(2);
  });

  it('[ACC-05] 1 hour + 1 second later → 410 TOKEN_EXPIRED; a second use → 400 RESET_LINK_INVALID', async () => {
    await user();
    const late = await requestResetToken();
    clock.set(new Date(t0.getTime() + HOUR + 1000));
    const expired = await reset(late).expect(410);
    expect(expired.body.error.code).toBe('TOKEN_EXPIRED');

    clock.set(t0);
    const token = await requestResetToken();
    await reset(token).expect(204);
    const again = await reset(token, 'yet another passphrase').expect(400);
    expect(again.body.error.code).toBe('RESET_LINK_INVALID');
  });

  it('an unknown link → 400 RESET_LINK_INVALID; a malformed one → 422', async () => {
    const unknown = await reset('A'.repeat(43)).expect(400);
    expect(unknown.body.error.code).toBe('RESET_LINK_INVALID');
    const malformed = await reset('short').expect(422);
    expect(malformed.body.error.code).toBe('VALIDATION_FAILED');
    expect(malformed.body.error.details.fieldErrors.token).toEqual(['RESET_LINK_INVALID']);
  });

  it('a 9-character password → 422 and the link still works afterwards', async () => {
    await user();
    const token = await requestResetToken();
    const res = await reset(token, 'ninechars').expect(422);
    expect(res.body.error.details.fieldErrors.newPassword).toEqual(['PASSWORD_LENGTH']);
    const row = await prisma.authToken.findUniqueOrThrow({
      where: { tokenHash: hashToken(token) },
    });
    expect(row.usedAt).toBeNull();
    await reset(token).expect(204);
  });

  it('a reset clears the sign-in lockout, so the new password works at once', async () => {
    await user();
    for (let i = 0; i < 5; i += 1) await signIn('wrong horse battery').expect(401);
    const locked = await signIn(OLD_PASSWORD).expect(429);
    expect(locked.body.error.code).toBe('SIGN_IN_LOCKED');

    const token = await requestResetToken();
    await reset(token).expect(204);
    await signIn(NEW_PASSWORD).expect(200);
  });

  it('[A-1] an unverified account that resets has its email verified', async () => {
    const { id } = await user({ verified: false });
    const token = await requestResetToken();
    await reset(token).expect(204);
    const row = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(row.emailVerifiedAt).toEqual(t0);
  });

  it('a banned account can reset, but sign-in still says banned (D-235)', async () => {
    await user({ status: 'banned' });
    const token = await requestResetToken();
    await reset(token).expect(204);
    const res = await signIn(NEW_PASSWORD).expect(403);
    expect(res.body.error.code).toBe('ACCOUNT_BANNED');
  });

  it('a link for an account deleted since → 400 RESET_LINK_INVALID', async () => {
    const { id } = await user();
    const token = await requestResetToken();
    await prisma.user.update({ where: { id }, data: { status: 'deleted' } });
    const res = await reset(token).expect(400);
    expect(res.body.error.code).toBe('RESET_LINK_INVALID');
  });

  it('no log line contains the reset token, the email or either password', async () => {
    await user();
    const token = await requestResetToken();
    await reset(token).expect(204);
    expect(logs.lines.length).toBeGreaterThan(0);
    for (const secret of [token, EMAIL, OLD_PASSWORD, NEW_PASSWORD]) {
      expect(logs.text()).not.toContain(secret);
    }
  });
});
