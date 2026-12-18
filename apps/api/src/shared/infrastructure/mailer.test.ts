import { describe, expect, it } from 'vitest';

import { loadConfig } from '../../config/env.js';

import { MailDeliveryError } from './email/errors.js';
import { createMailer } from './mailer.factory.js';
import { ResendMailer } from './mailer.resend.js';
import { classifySmtpError, SmtpMailer } from './mailer.smtp.js';

const KEY = 're_unit_test_key_42'; // gitleaks:allow fake key, checked never to appear in errors
const message = {
  to: 'abebe+x@example.com',
  subject: 'Hi',
  html: '<p>Hi</p>',
  text: 'Hi',
  idempotencyKey: 'evt-123',
};

function stubFetch(status: number, body: unknown = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

async function failure(promise: Promise<unknown>): Promise<MailDeliveryError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(MailDeliveryError);
    return error as MailDeliveryError;
  }
  throw new Error('expected a failure');
}

describe('ResendMailer', () => {
  it('posts the message with the key, the idempotency key and a timeout', async () => {
    const { fn, calls } = stubFetch(200, { id: 'abc' });
    await new ResendMailer({ MAIL_FROM: 'AV <no-reply@av.example>', RESEND_API_KEY: KEY }, fn).send(
      message,
    );

    expect(calls).toHaveLength(1);
    const { url, init } = calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({
      Authorization: `Bearer ${KEY}`,
      'Idempotency-Key': 'evt-123',
      'Content-Type': 'application/json',
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init.body as string)).toEqual({
      from: 'AV <no-reply@av.example>',
      to: ['abebe+x@example.com'],
      subject: 'Hi',
      html: '<p>Hi</p>',
      text: 'Hi',
    });
  });

  it.each([
    [429, 'retryable'],
    [500, 'retryable'],
    [503, 'retryable'],
    [400, 'permanent'],
    [422, 'permanent'],
    [401, 'configuration'],
    [403, 'configuration'],
  ] as const)(
    'classifies %i as %s, without the key or recipient in the message',
    async (status, kind) => {
      const { fn } = stubFetch(status, {
        name: 'validation_error',
        message: `bad ${message.to} ${KEY}`,
      });
      const error = await failure(
        new ResendMailer({ MAIL_FROM: 'a@b.example', RESEND_API_KEY: KEY }, fn).send(message),
      );
      expect(error.kind).toBe(kind);
      expect(error.message).toBe(`Resend ${status} validation_error`);
      expect(error.message).not.toContain(KEY);
      expect(error.message).not.toContain('abebe');
    },
  );

  it('treats network failures as retryable and rejects a bad address before any request', async () => {
    const down = (async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch;
    expect(
      (
        await failure(
          new ResendMailer({ MAIL_FROM: 'a@b.example', RESEND_API_KEY: KEY }, down).send(message),
        )
      ).kind,
    ).toBe('retryable');
    const { fn, calls } = stubFetch(200);
    const bad = await failure(
      new ResendMailer({ MAIL_FROM: 'a@b.example', RESEND_API_KEY: KEY }, fn).send({
        ...message,
        to: 'A <a@b.example>',
      }),
    );
    expect(bad.kind).toBe('permanent');
    expect(calls).toHaveLength(0);
  });
});

describe('SMTP errors', () => {
  it.each([
    [{ code: 'EAUTH', responseCode: 535 }, 'configuration'],
    [{ responseCode: 550, response: '550 5.1.1 <abebe@example.com> unknown' }, 'permanent'],
    [{ responseCode: 451 }, 'retryable'],
    [{ code: 'ECONNREFUSED' }, 'retryable'],
    // cPanel's own hourly cap answers 550 but clears within the hour (PP1.14-Y4, D-664).
    [
      {
        responseCode: 550,
        response:
          '550 Domain example.com has exceeded the max emails per hour (150/150 (100%)) allowed. abebe@example.com',
      },
      'retryable',
    ],
    [{ code: 'ETLS' }, 'configuration'],
    [
      Object.assign(new Error("Hostname/IP does not match certificate's altnames"), {
        code: 'ESOCKET',
      }),
      'configuration',
    ],
    [Object.assign(new Error('socket hang up'), { code: 'ESOCKET' }), 'retryable'],
  ] as const)('classifies %j as %s without echoing the server reply', (error, kind) => {
    const classified = classifySmtpError(error);
    expect(classified.kind).toBe(kind);
    expect(classified.message).not.toContain('abebe');
  });
});

describe('SMTP connection (PP1.14-Y4, D-661)', () => {
  const options = (tls?: 'implicit' | 'starttls' | 'off', port = 465) =>
    (
      Reflect.get(
        new SmtpMailer({
          MAIL_SMTP_HOST: 'mail.example.com',
          MAIL_SMTP_PORT: port,
          MAIL_SMTP_TLS: tls,
          MAIL_SMTP_USER: 'no-reply@example.com',
          MAIL_SMTP_PASS: 'x',
          MAIL_FROM: 'AV <no-reply@example.com>',
        }),
        'transport',
      ) as { options: Record<string, unknown> }
    ).options;

  it('uses implicit TLS on 465, requires STARTTLS when asked, and always checks the certificate', () => {
    expect(options()).toMatchObject({ secure: true, requireTLS: false });
    expect(options('starttls', 587)).toMatchObject({ secure: false, requireTLS: true });
    expect(options('off', 1025)).toMatchObject({ secure: false, requireTLS: false });
    for (const o of [options(), options('starttls', 587)]) {
      expect(o.tls).toEqual({ rejectUnauthorized: true, minVersion: 'TLSv1.2' });
      expect(o).toMatchObject({ connectionTimeout: 10_000, socketTimeout: 30_000 });
    }
  });
});

describe('createMailer', () => {
  const base = {
    APP_ENV: 'development',
    DATABASE_URL: 'postgresql://ayoungvest:ayoungvest@localhost:5432/ayoungvest',
    S3_ENDPOINT: 'http://localhost:9000',
    S3_REGION: 'us-east-1',
    S3_ACCESS_KEY_ID: 'ayoungvest-local',
    S3_SECRET_ACCESS_KEY: 'ayoungvest-local-secret',
    S3_BUCKET_PUBLIC: 'av-public',
    S3_BUCKET_PRIVATE: 'av-private',
    S3_FORCE_PATH_STYLE: 'true',
    S3_PUBLIC_BASE_URL: 'http://localhost:9000/av-public',
    MAIL_PROVIDER: 'smtp',
    MAIL_SMTP_HOST: 'localhost',
    MAIL_SMTP_PORT: '1025',
    MAIL_FROM: 'AyoungVest <no-reply@localhost>',
    APP_ORIGIN: 'http://localhost:5173',
    API_ORIGIN: 'http://localhost:3000',
    PORT: '3000',
    SESSION_SECRET: 'change-me',
    SESSION_COOKIE_NAME: 'av_sid',
    RATE_LIMIT_PEPPER: 'change-me-rate-limit-pepper',
    IP_HASH_SALT: 'change-me-ip-hash-salt',
    PSEUDONYM_SECRET: 'change-me-pseudonym-secret',
  };

  it('fails with "email not configured" when the SMTP host is a placeholder (D-189)', async () => {
    const mailer = createMailer(
      loadConfig({ ...base, MAIL_SMTP_HOST: 'preview-placeholder.invalid' }),
    );
    await expect(
      mailer.send({ to: 'a@example.com', subject: 's', html: 'h', text: 't' }),
    ).rejects.toMatchObject({
      name: 'MailDeliveryError',
      kind: 'configuration',
      message: 'email not configured',
    });
  });

  it('picks SMTP or Resend from MAIL_PROVIDER', () => {
    expect(createMailer(loadConfig(base))).toBeInstanceOf(SmtpMailer);
    expect(
      createMailer(loadConfig({ ...base, MAIL_PROVIDER: 'resend', RESEND_API_KEY: KEY })),
    ).toBeInstanceOf(ResendMailer);
  });
});
