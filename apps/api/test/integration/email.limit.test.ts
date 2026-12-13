import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';

import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config/env.js';
import { buildContainer } from '../../src/container.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { enqueueEmail } from '../../src/jobs/email.send.js';
import { startJobs, tickOnce } from '../../src/jobs/runner.js';
import { seedLegalDocuments } from '../../src/modules/identity/infrastructure/legal-documents.seed.js';
import { PrismaDisplayNames } from '../../src/modules/identity/infrastructure/prisma-display-names.js';
import { mailTest, TEST_EMAIL } from '../../src/scripts/mail-test.js';
import { systemClock } from '../../src/shared/domain/clock.js';
import { newId } from '../../src/shared/domain/ids.js';
import { MailSendLimit } from '../../src/shared/infrastructure/email/send-limit.js';
import { defineEmailTemplate } from '../../src/shared/infrastructure/email/templates.js';
import { createMailer } from '../../src/shared/infrastructure/mailer.factory.js';
import { PrismaTransactionRunner } from '../../src/shared/infrastructure/prisma.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCounters } from '../helpers/rate-limit.js';

// Email on Yegara (PP1.14-Y4, D-661 to D-665): the hourly limit held across processes, the queue
// order under it (account security first, then oldest first, nothing dropped), the test-email
// command, and sign-up and password reset end to end through real SMTP (Mailpit).

const run = promisify(execFile);
const MAILPIT = 'http://localhost:8025/api/v1';
const SLOTS = 'mail:slot:';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The hour passing: every taken slot expires. */
const hourPasses = (prisma: PrismaClient) =>
  prisma.counter.updateMany({
    where: { key: { startsWith: SLOTS } },
    data: { expiresAt: new Date(Date.now() - 1) },
  });

describe('the hourly limit across two processes (D-662)', () => {
  const { container } = buildTestApp();
  afterAll(() => container.lifecycle.shutdown());

  it('lets two processes together take exactly the limit', async () => {
    await clearCounters(container.prisma, SLOTS);
    const startAt = Date.now() + 3_000;
    const child = () =>
      run(
        process.execPath,
        [
          '--import',
          'tsx',
          '--conditions=development',
          'test/helpers/take-mail-slots.ts',
          ...['15', '20', String(startAt)],
        ],
        {
          env: process.env,
          timeout: 60_000,
        },
      );
    const [a, b] = await Promise.all([child(), child()]);
    expect(Number(a.stdout) + Number(b.stdout)).toBe(15);
    expect(await new MailSendLimit(container.prisma, 15).used()).toBe(15);
    // An hour later the slots are free again.
    await hourPasses(container.prisma);
    expect(await new MailSendLimit(container.prisma, 15).take(false)).toBe(true);
  }, 90_000);
});

describe('the queue under the limit (D-662, D-663)', () => {
  // A limit of 6 keeps 1 slot for account-security emails.
  const { container, mailer, clock } = buildTestApp({
    jobScope: `test-${randomUUID()}`,
    config: { MAIL_HOURLY_LIMIT: 6 },
  });
  const { prisma } = container;
  const base = { subjectKey: 'layout.signature', paragraphKeys: ['layout.ignoreNotice'] };
  container.emailTemplates.register(
    defineEmailTemplate({ ...base, id: 'test.y4.security', recipient: 'current', security: true }),
  );
  container.emailTemplates.register(
    defineEmailTemplate({ ...base, id: 'test.y4.other', recipient: 'verified' }),
  );
  const enqueue = async (kind: 'security' | 'other', n: number) => {
    clock.advance(1); // distinct, ordered run times
    await enqueueEmail(container.jobQueue, {
      templateId: `test.y4.${kind}`,
      to: `${kind}${n}@example.com`,
      locale: 'en',
      vars: {},
      idempotencyKey: `y4-${kind}-${n}-${randomUUID()}`,
    });
  };
  const sentTo = () => mailer.sent.map((m) => m.to.split('@')[0]);
  const queued = () =>
    prisma.job.findMany({
      where: { scope: container.jobScope, name: 'email.send' },
      select: { attempts: true, priority: true, lockedUntil: true },
    });

  beforeAll(() => clearCounters(prisma, SLOTS));
  afterAll(() => container.lifecycle.shutdown());

  it('sends security emails first, keeps the rest queued, and sends them oldest first later', async () => {
    for (let n = 1; n <= 7; n += 1) await enqueue('other', n);
    await enqueue('security', 1);
    await enqueue('security', 2);

    await tickOnce(container, 30_000);
    // Both security emails first; then the others until only the reserved slot is left.
    expect(sentTo()).toEqual(['security1', 'security2', 'other1', 'other2', 'other3']);
    const waiting = await queued();
    expect(waiting).toHaveLength(4);
    // Waiting costs no attempt and holds no lock.
    expect(
      waiting.every((j) => j.attempts === 0 && j.lockedUntil === null && j.priority === 1),
    ).toBe(true);

    // A password reset later in the hour still goes out, on the reserved slot.
    await enqueue('security', 3);
    await tickOnce(container, 30_000);
    expect(sentTo().at(-1)).toBe('security3');
    expect(mailer.sent).toHaveLength(6);

    // Nothing more this hour.
    await enqueue('security', 4);
    await tickOnce(container, 30_000);
    expect(mailer.sent).toHaveLength(6);

    // The next hour: the security email, then the rest oldest first; none dropped.
    await hourPasses(prisma);
    await tickOnce(container, 30_000);
    expect(sentTo().slice(6)).toEqual(['security4', 'other4', 'other5', 'other6', 'other7']);
    expect(await queued()).toHaveLength(0);
  });

  it('runs other jobs while emails wait', async () => {
    // All slots taken: emails wait, other due jobs in the same tick still run.
    await enqueue('other', 8);
    const before = mailer.sent.length;
    await prisma.job.createMany({
      data: [
        {
          id: newId(),
          scope: container.jobScope,
          name: 'counters.purge',
          payload: {},
          runAt: clock.now(),
          maxAttempts: 1,
          backoffMs: 1000,
          createdAt: clock.now(),
        },
      ],
    });
    await tickOnce(container, 30_000);
    expect(mailer.sent.length).toBe(before);
    const purge = await prisma.job.findFirst({
      where: { scope: container.jobScope, name: 'counters.purge' },
    });
    expect(purge?.doneAt).not.toBeNull();
  });
});

type Summary = { ID: string; Subject: string };
async function emailTo(
  address: string,
  subject?: string,
): Promise<{ Subject: string; Text: string }> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:${address}`)}`);
    const { messages } = (await res.json()) as { messages: Summary[] };
    const hit = messages.find((m) => subject === undefined || m.Subject === subject);
    if (hit) return (await (await fetch(`${MAILPIT}/message/${hit.ID}`)).json()) as never;
    await sleep(100);
  }
  throw new Error('no email within the timeout');
}

describe('the test-email command (D-665)', () => {
  const config = loadConfig();
  const { container } = buildTestApp();
  const deps = () => ({
    prisma: container.prisma,
    tx: new PrismaTransactionRunner(container.prisma),
    displayNames: new PrismaDisplayNames(container.prisma),
    clock: systemClock,
    config,
    mailer: createMailer(config),
    limit: new MailSendLimit(container.prisma, 120),
  });
  beforeAll(async () => {
    await truncateAll(container.prisma);
    await clearCounters(container.prisma, SLOTS);
  });
  afterAll(() => container.lifecycle.shutdown());

  it('sends one email to a non-member address and prints no host or login', async () => {
    const to = `y4-test-${randomUUID().slice(0, 8)}@example.com`;
    const out = await mailTest(deps(), ['--to', to]);
    expect(out).toBe('sent (smtp, no TLS, no login); 1 of 120 emails this hour.');
    expect(out).not.toContain(config.MAIL_SMTP_HOST!);
    const email = await emailTo(to);
    expect(email.Subject).toBe(TEST_EMAIL.subject);
    expect(email.Text.trim()).toBe(TEST_EMAIL.text);
  }, 30_000); // the first SMTP connection after Mailpit starts can be slow

  it("refuses a member's address and a malformed one", async () => {
    await createVerifiedUser(container, { email: 'member-y4@example.com' });
    await expect(mailTest(deps(), ['--to', 'Member-Y4@example.com'])).rejects.toThrow(
      'belongs to a member',
    );
    await expect(mailTest(deps(), ['--to', 'Name <x@example.com>'])).rejects.toThrow('usage');
    await expect(mailTest(deps(), [])).rejects.toThrow('usage');
  });
});

describe('sign-up and password reset through SMTP (Mailpit)', () => {
  // The real mailer from the test config (Mailpit), the real clock, jobs ticking as in the API.
  const container = buildContainer(loadConfig(), { jobScope: `test-${randomUUID()}` });
  const app = createApp(container);
  const email = `y4-${randomUUID().slice(0, 8)}@example.com`;
  const ip = '203.0.113.64';

  beforeAll(async () => {
    await truncateAll(container.prisma);
    await clearCounters(container.prisma, SLOTS, 'rl:', 'rlc:');
    await seedLegalDocuments(container.prisma, newId);
    startJobs(container);
  });
  beforeEach(() => clearCounters(container.prisma, 'rl:', 'rlc:'));
  afterAll(() => container.lifecycle.shutdown());

  it('signs up, verifies by the emailed link, resets the password by email, signs in', async () => {
    await request(app)
      .post('/api/v1/auth/sign-up')
      .set('X-Forwarded-For', ip)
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
    const welcome = await emailTo(email);
    const verifyToken = /verify-email\?token=([A-Za-z0-9_-]+)/.exec(welcome.Text)![1]!;
    await request(app).post('/api/v1/auth/verify-email').send({ token: verifyToken }).expect(200);

    await request(app)
      .post('/api/v1/auth/password/forgot')
      .set('X-Forwarded-For', ip)
      .send({ email })
      .expect(202);
    let resetToken: string | undefined;
    const deadline = Date.now() + 20_000;
    while (!resetToken && Date.now() < deadline) {
      const res = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:${email}`)}`);
      const { messages } = (await res.json()) as { messages: Summary[] };
      for (const m of messages) {
        const full = (await (await fetch(`${MAILPIT}/message/${m.ID}`)).json()) as { Text: string };
        resetToken ??= /reset-password\?token=([A-Za-z0-9_-]+)/.exec(full.Text)?.[1];
      }
      if (!resetToken) await sleep(100);
    }
    expect(resetToken).toBeDefined();
    await request(app)
      .post('/api/v1/auth/password/reset')
      .send({ token: resetToken, newPassword: 'a brand new passphrase' })
      .expect(204);
    await request(app)
      .post('/api/v1/auth/sign-in')
      .set('X-Forwarded-For', ip)
      .send({ email, password: 'a brand new passphrase' })
      .expect(200);
    // Each email took one slot of the hour.
    expect(await container.mailLimit.used()).toBeGreaterThanOrEqual(2);
  }, 60_000);
});
