import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { startJobs } from '../../src/jobs/runner.js';
import { hashToken } from '../../src/modules/identity/domain/token.js';
import { Argon2PasswordHasher } from '../../src/modules/identity/infrastructure/argon2.hasher.js';
import { seedLegalDocuments } from '../../src/modules/identity/infrastructure/legal-documents.seed.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { captureLogs } from '../helpers/log-capture.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.1-S04: POST /auth/sign-up with consents, the outbox handlers and both emails, end to end
// (real database, outbox and email.send job; fake mailer).
const logs = captureLogs();
const { app, container, clock, mailer } = buildTestApp({
  logger: logs.logger,
  jobScope: `test-${randomUUID()}`,
});
const { prisma } = container;
const t0 = new Date('2026-01-01T00:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const PASSWORD = 'correct horse battery';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check: () => boolean | Promise<boolean>, timeoutMs = 8_000) {
  const start = Date.now();
  while (!(await check())) {
    if (Date.now() - start > timeoutMs) throw new Error('waitFor timed out');
    await sleep(25);
  }
}
/** Waits until the outbox is drained, then until `count` emails have arrived. */
async function emails(count: number) {
  await waitFor(
    async () => (await prisma.outboxEvent.count({ where: { dispatchedAt: null } })) === 0,
  );
  await waitFor(() => mailer.sent.length >= count);
  await sleep(300); // nothing more arrives
  return mailer.sent;
}

const body = (patch: Record<string, unknown> = {}) => ({
  name: 'Abebe Kebede',
  email: 'Abebe@Example.com',
  password: PASSWORD,
  acceptedDocuments: [
    { type: 'terms', version: '0' },
    { type: 'privacy', version: '0' },
    { type: 'code_of_conduct', version: '0' },
  ],
  dataHostingConsent: true,
  ...patch,
});
const signUp = (patch: Record<string, unknown> = {}, ip = '203.0.113.10') =>
  request(app).post('/api/v1/auth/sign-up').set('X-Forwarded-For', ip).send(body(patch));
const tokenFrom = (text: string) => /verify-email\?token=([A-Za-z0-9_-]+)/.exec(text)?.[1];

async function clearRateLimits() {
  await clearCounters(prisma, 'rl:', 'rlc:');
}

beforeAll(() => void startJobs(container));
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

describe('POST /auth/sign-up (PP1.1-S04)', () => {
  it('[ACC-01] a new email → 202; unverified member with profile; exactly one verification email', async () => {
    const res = await signUp().expect(202);
    expect(res.body).toEqual({ data: { status: 'check_email' } });

    const user = await prisma.user.findUniqueOrThrow({
      where: { emailNormalized: 'abebe@example.com' },
      include: { roles: true, profile: true },
    });
    expect(user).toMatchObject({ email: 'Abebe@Example.com', emailVerifiedAt: null });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user.roles.map((r) => r.role)).toEqual(['member']);
    expect(user.profile?.displayName).toBe('Abebe Kebede');

    const [email] = await emails(1);
    expect(mailer.sent).toHaveLength(1);
    expect(email!.to).toBe('Abebe@Example.com');
    expect(email!.subject).toBe('Confirm your email for AyoungVest');
    const raw = tokenFrom(email!.text);
    expect(raw).toBeDefined();
    expect(email!.text).toContain(`${container.config.APP_ORIGIN}/verify-email?token=`);
    const token = await prisma.authToken.findUniqueOrThrow({
      where: { tokenHash: hashToken(raw!) },
    });
    expect(token).toMatchObject({ userId: user.id, purpose: 'email_verify', usedAt: null });
    expect(token.expiresAt.getTime() - t0.getTime()).toBe(24 * HOUR);
    // The raw token is stored nowhere: not in the token table, not in the outbox.
    const outbox = await prisma.outboxEvent.findMany();
    expect(JSON.stringify(outbox)).not.toContain(raw);
    expect(outbox.map((e) => e.type)).toEqual(['UserSignedUp']);
  });

  it('[TRS-08] records four consents with versions and the sign-up time', async () => {
    await signUp().expect(202);
    const consents = await prisma.consent.findMany({ orderBy: { kind: 'asc' } });
    expect(consents.map((c) => [c.kind, c.documentVersion, c.grantedAt.toISOString()])).toEqual([
      ['code_of_conduct', '0', t0.toISOString()],
      ['data_hosting', '0', t0.toISOString()],
      ['privacy', '0', t0.toISOString()],
      ['terms', '0', t0.toISOString()],
    ]);
  });

  it('[ACC-01] a 9-character password or a 101-character name → 422', async () => {
    const short = await signUp({ password: 'nine char' }).expect(422);
    expect(short.body.error.details.fieldErrors.password).toEqual(['PASSWORD_LENGTH']);
    const long = await signUp({ name: 'n'.repeat(101) }).expect(422);
    expect(long.body.error.details.fieldErrors.name).toEqual(['NAME_LENGTH']);
    expect(await prisma.user.count()).toBe(0);
  });

  it('[TRS-08] missing acceptance, an old version or no hosting consent → 422 with the current versions', async () => {
    const missing = await signUp({ acceptedDocuments: [{ type: 'terms', version: '0' }] }).expect(
      422,
    );
    expect(missing.body.error.code).toBe('LEGAL_ACCEPTANCE_REQUIRED');
    expect(await signUp({ dataHostingConsent: false }).expect(422)).toBeTruthy();

    await prisma.legalDocument.create({
      data: {
        id: newId(),
        type: 'terms',
        version: '1',
        locale: 'en',
        url: '/legal/terms',
        publishedAt: new Date('2026-11-01T00:00:00.000Z'),
      },
    });
    const old = await signUp().expect(422);
    expect(old.body.error.details.current).toContainEqual({ type: 'terms', version: '1' });
    expect(old.body.error.details.current).toHaveLength(3); // the IP Notice isn't accepted
    expect(await prisma.user.count()).toBe(0);
  });

  it('an existing verified email → same 202, nothing created, one notice an hour', async () => {
    const owner = await createVerifiedUser(container, { email: 'abebe@example.com' });
    const first = await signUp({ name: 'Someone Else' }).expect(202);
    expect(first.body).toEqual({ data: { status: 'check_email' } });
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.consent.count()).toBe(0);

    const [notice] = await emails(1);
    expect(notice!.subject).toBe('Someone tried to sign up with your email');
    expect(notice!.text).toContain(`${container.config.APP_ORIGIN}/sign-in`);
    expect(notice!.to).toBe(owner.email);

    await signUp().expect(202);
    await emails(1);
    expect(mailer.sent).toHaveLength(1); // second attempt within the hour: no email
  });

  it('an existing unverified email → 202; the old link stops working; name and password unchanged', async () => {
    await signUp().expect(202);
    const [firstEmail] = await emails(1);
    const before = await prisma.user.findUniqueOrThrow({
      where: { emailNormalized: 'abebe@example.com' },
      include: { profile: true },
    });

    clock.advance(HOUR);
    await signUp({ name: 'Changed Name', password: 'another password' }).expect(202);
    const sent = await emails(2);
    expect(sent).toHaveLength(2);

    const oldToken = await prisma.authToken.findUniqueOrThrow({
      where: { tokenHash: hashToken(tokenFrom(firstEmail!.text)!) },
    });
    expect(oldToken.usedAt).not.toBeNull();
    const newToken = await prisma.authToken.findUniqueOrThrow({
      where: { tokenHash: hashToken(tokenFrom(sent[1]!.text)!) },
    });
    expect(newToken.usedAt).toBeNull();

    const after = await prisma.user.findUniqueOrThrow({
      where: { id: before.id },
      include: { profile: true },
    });
    expect(after.passwordHash).toBe(before.passwordHash);
    expect(after.profile?.displayName).toBe('Abebe Kebede');
  });

  it('every branch hashes the password and answers the same (no enumeration)', async () => {
    const spy = vi.spyOn(Argon2PasswordHasher.prototype, 'hash');
    const answers = [];
    answers.push(await signUp({ email: 'new@example.com' })); // new
    answers.push(await signUp({ email: 'new@example.com' })); // existing unverified
    await createVerifiedUser(container, { email: 'verified@example.com' });
    answers.push(await signUp({ email: 'verified@example.com' })); // existing verified
    expect(answers.map((r) => [r.status, JSON.stringify(r.body)])).toEqual(
      Array(3).fill([202, JSON.stringify({ data: { status: 'check_email' } })]),
    );
    expect(spy).toHaveBeenCalledTimes(3);
    spy.mockRestore();
    await emails(3);
  });

  it('concurrent identical sign-ups → both 202, one account', async () => {
    const [a, b] = await Promise.all([signUp(), signUp()]);
    expect([a.status, b.status]).toEqual([202, 202]);
    expect(await prisma.user.count()).toBe(1);
    await emails(2);
  });

  it('[SEC-05] the 21st sign-up from one IP within an hour → 429 (signUp policy, D-188)', async () => {
    for (let i = 0; i < 20; i += 1) {
      await signUp({ email: 'x', password: 'short' }, '198.51.100.7').expect(422);
    }
    const res = await signUp({}, '198.51.100.7').expect(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });

  it('[SEC-01] a signed-in caller gets the same public behavior, and the session is untouched', async () => {
    const member = await signInAs(app, container, await createVerifiedUser(container));
    await member.agent.post('/api/v1/auth/sign-up').send(body()).expect(202);
    expect(await prisma.session.count({ where: { id: member.sessionId } })).toBe(1);
    await emails(1);
  });

  it('a foreign Origin → 403 CSRF_INVALID (allow-listed, but the Origin check applies)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/sign-up')
      .set('Origin', 'https://evil.example')
      .send(body())
      .expect(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('no log line contains the password, the raw token or the verification link', async () => {
    await signUp().expect(202);
    const [email] = await emails(1);
    const raw = tokenFrom(email!.text)!;
    expect(logs.lines.length).toBeGreaterThan(0);
    for (const secret of [PASSWORD, raw, 'verify-email?token', 'Abebe@Example.com']) {
      expect(logs.text()).not.toContain(secret);
    }
  });
});

// PP1.14-Y10, D-683: the live site takes no new accounts until legal v1 (A3).
describe('sign-up closed (SIGN_UP_OPEN=false)', () => {
  const closed = buildTestApp({
    jobScope: `test-${randomUUID()}`,
    config: { SIGN_UP_OPEN: false },
  });

  it('answers 404 as if the route were not there, creating and sending nothing', async () => {
    const res = await request(closed.app)
      .post('/api/v1/auth/sign-up')
      .set('X-Forwarded-For', '203.0.113.11')
      .send(body({ email: 'closed@example.com' }));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(await prisma.user.count({ where: { emailNormalized: 'closed@example.com' } })).toBe(0);
    expect(await prisma.outboxEvent.count()).toBe(0);
    expect(closed.mailer.sent).toHaveLength(0);
  });

  it('still signs existing accounts in', async () => {
    const passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
    await createVerifiedUser(closed.container, { email: 'member@example.com', passwordHash });
    const res = await request(closed.app)
      .post('/api/v1/auth/sign-in')
      .set('X-Forwarded-For', '203.0.113.12')
      .send({ email: 'member@example.com', password: PASSWORD });
    expect(res.status).toBe(200);
  });
});
