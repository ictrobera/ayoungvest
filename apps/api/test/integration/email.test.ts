import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { loadConfig } from '../../src/config/env.js';
import { emailSendProcessor, enqueueEmail, sentMarkerKey } from '../../src/jobs/email.send.js';
import { startJobWorkers } from '../../src/jobs/runner.js';
import type {
  EmailRecipient,
  EmailRecipients,
  ErrorContext,
  ErrorReporter,
} from '../../src/shared/application/ports.js';
import { MailDeliveryError } from '../../src/shared/infrastructure/email/errors.js';
import {
  defineEmailTemplate,
  EmailTemplateRegistry,
} from '../../src/shared/infrastructure/email/templates.js';
import { SmtpMailer } from '../../src/shared/infrastructure/mailer.smtp.js';
import { buildTestApp } from '../helpers/app.js';
import { FakeMailer } from '../helpers/mailer.js';

// Email delivery (PM0.2-S10): the SMTP adapter against Mailpit, and the email.send job with a
// fake mailer. Addresses never appear in logs (D-168, D-184).

const MAILPIT = 'http://localhost:8025/api/v1';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check: () => boolean | Promise<boolean>, timeoutMs = 5_000) {
  const start = Date.now();
  while (!(await check())) {
    if (Date.now() - start > timeoutMs) throw new Error('waitFor timed out');
    await sleep(25);
  }
}

// The shipped en dictionary has only layout strings; test templates reuse them.
const securityTemplate = defineEmailTemplate({
  id: 'test.security',
  subjectKey: 'layout.signature',
  paragraphKeys: ['layout.ignoreNotice'],
  recipient: 'current',
});
const verifiedTemplate = defineEmailTemplate({
  ...securityTemplate,
  id: 'test.verified',
  recipient: 'verified',
});

class FakeRecipients implements EmailRecipients {
  readonly users = new Map<string, EmailRecipient>();
  async lookup(userId: string) {
    return this.users.get(userId) ?? null;
  }
}

class FakeErrorReporter implements ErrorReporter {
  readonly reports: ErrorContext[] = [];
  captureException(_error: unknown, context: ErrorContext): void {
    this.reports.push(context);
  }
  async flush(): Promise<void> {}
}

describe('SmtpMailer (real Mailpit)', () => {
  it('delivers a message with HTML and text parts', async () => {
    await fetch(`${MAILPIT}/messages`, { method: 'DELETE' });
    const subject = `S10 smtp ${randomUUID()}`;
    await new SmtpMailer(loadConfig()).send({
      to: 'abebe+smtp@example.com',
      subject,
      html: '<p>Hello <b>HTML</b></p>',
      text: 'Hello text',
    });

    let id: string | undefined;
    await waitFor(async () => {
      const list = (await (await fetch(`${MAILPIT}/messages`)).json()) as {
        messages: { ID: string; Subject: string }[];
      };
      id = list.messages.find((m) => m.Subject === subject)?.ID;
      return id !== undefined;
    });
    const message = (await (await fetch(`${MAILPIT}/message/${id}`)).json()) as {
      HTML: string;
      Text: string;
      To: { Address: string }[];
    };
    expect(message.To.map((t) => t.Address)).toEqual(['abebe+smtp@example.com']);
    expect(message.HTML).toContain('<b>HTML</b>');
    expect(message.Text.trim()).toBe('Hello text');
  }, 20_000); // the first SMTP connection after Mailpit starts can be slow
});

describe('email.send processor (real Redis)', () => {
  const lines: { level: string; text: string }[] = [];
  const logger = {
    info: (obj: Record<string, unknown>, msg: string) =>
      lines.push({ level: 'info', text: JSON.stringify({ ...obj, msg }) }),
    error: (obj: Record<string, unknown>, msg: string) =>
      lines.push({ level: 'error', text: JSON.stringify({ ...obj, msg }) }),
  };
  const { container } = buildTestApp();
  const mailer = new FakeMailer();
  const recipients = new FakeRecipients();
  const reporter = new FakeErrorReporter();
  const templates = new EmailTemplateRegistry();
  templates.register(securityTemplate);
  templates.register(verifiedTemplate);
  const process = emailSendProcessor({
    mailer,
    templates,
    recipients,
    redis: container.redis,
    logger,
    errorReporter: reporter,
    clock: container.clock,
  });
  const job = { id: 'j1', attempt: 1 };
  const key = () => `test-${randomUUID()}`;

  beforeEach(() => {
    mailer.clear();
    mailer.failWith = undefined;
    lines.length = 0;
    recipients.users.clear();
  });
  afterAll(() => container.lifecycle.shutdown());

  it('looks the address up at send time, sends once per idempotency key, and logs no address', async () => {
    recipients.users.set('u1', {
      email: 'abebe+u1@example.com',
      verified: true,
      accountState: 'active',
    });
    const idempotencyKey = key();
    const payload = {
      userId: 'u1',
      templateId: 'test.verified',
      locale: 'en',
      vars: {},
      idempotencyKey,
    };

    await process(payload, job);
    await process(payload, job); // a retry after success

    expect(mailer.sent).toHaveLength(1);
    expect(mailer.last()).toMatchObject({ to: 'abebe+u1@example.com', idempotencyKey });
    expect(await container.redis.get(sentMarkerKey(idempotencyKey))).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(lines.map((l) => l.text).join('\n')).not.toContain('abebe');
    expect(lines.at(-1)?.text).toContain('email already sent; skipping');
  });

  it('skips without sending when there is no eligible address', async () => {
    recipients.users.set('unverified', {
      email: 'x1@example.com',
      verified: false,
      accountState: 'active',
    });
    recipients.users.set('deleted', {
      email: 'x2@example.com',
      verified: true,
      accountState: 'deleted',
    });
    for (const userId of ['missing', 'unverified', 'deleted']) {
      await process(
        { userId, templateId: 'test.verified', locale: 'en', vars: {}, idempotencyKey: key() },
        job,
      );
    }
    expect(mailer.sent).toHaveLength(0);
    expect(lines.filter((l) => l.text.includes('email skipped: no eligible address'))).toHaveLength(
      3,
    );
    expect(lines.map((l) => l.text).join('\n')).not.toMatch(/x[12]@example/);
  });

  it('sends account-security templates to an unverified current address', async () => {
    recipients.users.set('u2', {
      email: 'new@example.com',
      verified: false,
      accountState: 'active',
    });
    await process(
      { userId: 'u2', templateId: 'test.security', locale: 'en', vars: {}, idempotencyKey: key() },
      job,
    );
    expect(mailer.last()?.to).toBe('new@example.com');
  });

  it('fails permanently for an unknown template or an invalid raw address', async () => {
    await expect(
      process(
        { to: 'a@example.com', templateId: 'nope', locale: 'en', vars: {}, idempotencyKey: key() },
        job,
      ),
    ).rejects.toMatchObject({ name: 'PermanentJobError' });
    await expect(
      process(
        {
          to: 'A <a@example.com>',
          templateId: 'test.security',
          locale: 'en',
          vars: {},
          idempotencyKey: key(),
        },
        job,
      ),
    ).rejects.toMatchObject({ name: 'PermanentJobError', message: 'invalid recipient address' });
  });

  it('retries transient failures, fails permanent ones, and reports configuration errors once', async () => {
    const send = (idempotencyKey = key()) =>
      process(
        {
          to: 'a@example.com',
          templateId: 'test.security',
          locale: 'en',
          vars: {},
          idempotencyKey,
        },
        job,
      );

    mailer.failWith = new MailDeliveryError('retryable', 'Resend 503');
    await expect(send()).rejects.toBeInstanceOf(MailDeliveryError);
    mailer.failWith = new MailDeliveryError('permanent', 'Resend 422 validation_error');
    await expect(send()).rejects.toMatchObject({ name: 'PermanentJobError' });
    mailer.failWith = new MailDeliveryError('configuration', 'Resend 401 missing_api_key');
    await expect(send()).rejects.toMatchObject({ name: 'PermanentJobError' });
    await expect(send()).rejects.toMatchObject({ name: 'PermanentJobError' });

    expect(lines.filter((l) => l.level === 'error')).toHaveLength(2);
    expect(reporter.reports).toHaveLength(1); // throttled
    expect(reporter.reports[0]).toMatchObject({
      templateId: 'test.security',
      kind: 'configuration',
    });
  });
});

describe('email.send through the job runtime (real Redis)', () => {
  it('delivers an enqueued email once and does not retry an unknown template', async () => {
    const { container, mailer } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
    container.emailTemplates.register(securityTemplate);
    await startJobWorkers(container);

    await enqueueEmail(container.jobQueue, {
      to: 'abebe+job@example.com',
      templateId: 'test.security',
      locale: 'en',
      vars: {},
      idempotencyKey: `test-${randomUUID()}`,
    });
    await waitFor(() => mailer.sent.length === 1);
    expect(mailer.last()?.to).toBe('abebe+job@example.com');

    const unknownKey = `test-${randomUUID()}`;
    await enqueueEmail(container.jobQueue, {
      to: 'a@example.com',
      templateId: 'does.not.exist',
      locale: 'en',
      vars: {},
      idempotencyKey: unknownKey,
    });
    const { Queue } = await import('bullmq');
    const queue = new Queue('email.send', {
      connection: container.redis,
      prefix: container.queuePrefix,
    });
    await waitFor(async () => (await queue.getJob(unknownKey))?.failedReason !== undefined);
    const failed = await queue.getJob(unknownKey);
    expect(failed?.attemptsMade).toBe(1); // no retries
    // Retention (D-184): completed removed at once, failed kept 24 h.
    expect(failed?.opts.removeOnComplete).toBe(true);
    expect(failed?.opts.removeOnFail).toEqual({ age: 86_400 });
    await queue.close();
    await container.lifecycle.shutdown();
  });

  it('rejects a bad idempotency key or raw address at enqueue time', async () => {
    const { container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
    const base = { templateId: 'test.security', locale: 'en', vars: {} };
    await expect(
      enqueueEmail(container.jobQueue, {
        ...base,
        to: 'a@example.com',
        idempotencyKey: 'has:colon',
      }),
    ).rejects.toThrow(RangeError);
    await expect(
      enqueueEmail(container.jobQueue, {
        ...base,
        to: 'a@example.com; b@example.com',
        idempotencyKey: 'ok-1',
      }),
    ).rejects.toThrow('invalid recipient address');
    await container.lifecycle.shutdown();
  });
});
