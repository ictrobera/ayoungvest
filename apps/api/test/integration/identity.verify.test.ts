import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobWorkers } from '../../src/jobs/runner.js';
import { hashToken } from '../../src/modules/identity/domain/token.js';
import { seedLegalDocuments } from '../../src/modules/identity/infrastructure/legal-documents.seed.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { captureLogs } from '../helpers/log-capture.js';

// PP1.1-S05: POST /auth/verify-email (verifies and signs in) and POST /auth/verification/resend,
// end to end through sign-up, the outbox and the email.send worker (fake mailer).
const logs = captureLogs();
const { app, container, clock, mailer } = buildTestApp({
  logger: logs.logger,
  queuePrefix: `av:test:${randomUUID()}`,
});
const { prisma, redis } = container;
const t0 = new Date('2026-01-01T00:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const COOKIE = container.config.SESSION_COOKIE_NAME;
const EMAIL = 'abebe@example.com';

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
const tokenFrom = (text: string) => /verify-email\?token=([A-Za-z0-9_-]+)/.exec(text)![1]!;

/** Signs up and returns the raw token from the verification email. */
async function signUpAndGetToken(email = EMAIL): Promise<string> {
  await request(app)
    .post('/api/v1/auth/sign-up')
    .send({
      name: 'Abebe Kebede',
      email,
      password: 'correct horse battery',
      acceptedDocuments: [
        { type: 'terms', version: '0' },
        { type: 'privacy', version: '0' },
        { type: 'code_of_conduct', version: '0' },
      ],
      dataHostingConsent: true,
    })
    .expect(202);
  const sent = await emails(mailer.sent.length + 1);
  return tokenFrom(sent.at(-1)!.text);
}

const verify = (token: string) => request(app).post('/api/v1/auth/verify-email').send({ token });
const resend = (email: string, ip = '203.0.113.20') =>
  request(app).post('/api/v1/auth/verification/resend').set('X-Forwarded-For', ip).send({ email });
const setCookie = (res: request.Response): string => {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined;
  return header?.find((c) => c.startsWith(`${COOKIE}=`)) ?? '';
};

async function clearRateLimits() {
  for (const pattern of ['rl:*', 'rlc:*']) {
    const keys = await redis.keys(pattern);
    if (keys.length > 0) await redis.del(...keys);
  }
}

beforeAll(() => startJobWorkers(container));
beforeEach(async () => {
  await truncateAll(prisma);
  await seedLegalDocuments(prisma, newId);
  await clearRateLimits();
  clock.set(t0);
  mailer.clear();
  logs.lines.length = 0;
});
afterAll(async () => {
  await clearRateLimits();
  await container.lifecycle.shutdown();
});

describe('POST /auth/verify-email (PP1.1-S05)', () => {
  it('[ACC-02] a valid link verifies the email, signs the user in and sets the session cookie', async () => {
    const token = await signUpAndGetToken();
    const res = await verify(token).expect(200);
    expect(res.body.data).toMatchObject({
      verified: true,
      user: { email: 'abebe@example.com', emailVerified: true, displayName: 'Abebe Kebede' },
    });
    const cookie = setCookie(res);
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=2592000']) {
      expect(cookie).toContain(flag);
    }
    const user = await prisma.user.findUniqueOrThrow({ where: { emailNormalized: EMAIL } });
    expect(user.emailVerifiedAt).toEqual(t0);
    const row = await prisma.authToken.findUniqueOrThrow({
      where: { tokenHash: hashToken(token) },
    });
    expect(row.usedAt).toEqual(t0);

    const session = await request(app)
      .get('/api/v1/auth/session')
      .set('Cookie', cookie.split(';')[0]!)
      .expect(200);
    expect(session.body.data.user).toMatchObject({ id: user.id, emailVerified: true });
    expect(session.body.data.csrfToken).toEqual(expect.any(String));
  });

  it('[ACC-02] valid at exactly 24 h; at 24 h + 1 s → 410 TOKEN_EXPIRED, no session', async () => {
    const atLimit = await signUpAndGetToken('limit@example.com');
    clock.advance(24 * HOUR);
    await verify(atLimit).expect(200);

    clock.set(t0);
    const late = await signUpAndGetToken();
    clock.advance(24 * HOUR + 1000);
    const res = await verify(late).expect(410);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
    expect(setCookie(res)).toBe('');
    const user = await prisma.user.findUniqueOrThrow({ where: { emailNormalized: EMAIL } });
    expect(user.emailVerifiedAt).toBeNull();
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it('[ACC-02] reusing a link → 400 TOKEN_INVALID; an unknown link → 400; a malformed one → 422', async () => {
    const token = await signUpAndGetToken();
    await verify(token).expect(200);
    const reused = await verify(token).expect(400);
    expect(reused.body.error.code).toBe('TOKEN_INVALID');
    const unknown = await verify('x'.repeat(43)).expect(400);
    expect(unknown.body.error.code).toBe('TOKEN_INVALID');
    await verify('short').expect(422);
    expect(await prisma.session.count()).toBe(1);
  });

  it('two clicks at once → one 200 and one 400; exactly one session', async () => {
    const token = await signUpAndGetToken();
    const results = await Promise.all([verify(token), verify(token)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(await prisma.session.count()).toBe(1);
  });

  it("a banned account's valid link → 400 TOKEN_INVALID, not verified, no session", async () => {
    const token = await signUpAndGetToken();
    await prisma.user.update({ where: { emailNormalized: EMAIL }, data: { status: 'banned' } });
    const res = await verify(token).expect(400);
    expect(res.body.error.code).toBe('TOKEN_INVALID');
    const user = await prisma.user.findUniqueOrThrow({ where: { emailNormalized: EMAIL } });
    expect(user.emailVerifiedAt).toBeNull();
    expect(await prisma.session.count()).toBe(0);
  });

  it('an already verified account following an older unused link stays verified and is signed in', async () => {
    const token = await signUpAndGetToken();
    const verifiedAt = new Date(t0.getTime() - HOUR);
    await prisma.user.update({
      where: { emailNormalized: EMAIL },
      data: { emailVerifiedAt: verifiedAt },
    });
    await verify(token).expect(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { emailNormalized: EMAIL } });
    expect(user.emailVerifiedAt).toEqual(verifiedAt);
  });

  it('[SEC-01] a signed-in browser verifying a link switches to that account; the old session ends', async () => {
    const other = await createVerifiedUser(container);
    const before = await signInAs(app, container, other);
    const token = await signUpAndGetToken();
    const res = await before.agent.post('/api/v1/auth/verify-email').send({ token }).expect(200);
    expect(res.body.data.user.email).toBe('abebe@example.com');
    expect(await prisma.session.count({ where: { id: before.sessionId } })).toBe(0);
  });
});

describe('POST /auth/verification/resend (PP1.1-S05)', () => {
  it('an unverified account → 202, one new email, and the old link stops working', async () => {
    const oldToken = await signUpAndGetToken();
    clock.advance(HOUR);
    const res = await resend(' Abebe@Example.com ').expect(202);
    expect(res.body).toEqual({ data: { status: 'check_email' } });
    const sent = await emails(2);
    expect(sent).toHaveLength(2);
    const newToken = tokenFrom(sent[1]!.text);
    expect(newToken).not.toBe(oldToken);
    expect((await verify(oldToken).expect(400)).body.error.code).toBe('TOKEN_INVALID');
    await verify(newToken).expect(200);
  });

  it('an unknown email or a verified account → the same 202 and no email', async () => {
    await createVerifiedUser(container, { email: 'verified@example.com' });
    const unknown = await resend('nobody@example.com').expect(202);
    const verified = await resend('verified@example.com').expect(202);
    expect(unknown.body).toEqual(verified.body);
    await emails(0);
    expect(mailer.sent).toHaveLength(0);
    expect(await prisma.outboxEvent.count()).toBe(0);
  });

  it('[SEC-05] the 4th request for one email within an hour → 429; 20 per IP (D-233)', async () => {
    for (let i = 0; i < 3; i += 1) await resend('nobody@example.com').expect(202);
    const res = await resend('nobody@example.com').expect(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');

    await clearRateLimits();
    for (let i = 0; i < 20; i += 1) {
      await resend(`person${i}@example.com`, '198.51.100.9').expect(202);
    }
    await resend('person20@example.com', '198.51.100.9').expect(429);
  });

  it('a foreign Origin → 403 CSRF_INVALID on both endpoints', async () => {
    for (const path of ['/api/v1/auth/verify-email', '/api/v1/auth/verification/resend']) {
      await request(app)
        .post(path)
        .set('Origin', 'https://evil.example')
        .send({ token: 'x'.repeat(43), email: 'a@example.com' })
        .expect(403);
    }
  });
});

describe('logs (PP1.1-S05)', () => {
  it('no log line contains the verification token or the new session cookie', async () => {
    const token = await signUpAndGetToken();
    const res = await verify(token).expect(200);
    const cookieValue = setCookie(res).split(';')[0]!.split('=')[1]!;
    expect(logs.lines.length).toBeGreaterThan(0);
    expect(logs.text()).not.toContain(token);
    expect(logs.text()).not.toContain(cookieValue);
  });
});
