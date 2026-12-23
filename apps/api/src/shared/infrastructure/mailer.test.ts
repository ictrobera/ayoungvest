import { describe, expect, it } from 'vitest';

import { loadConfig } from '../../config/env.js';

import { createMailer } from './mailer.factory.js';
import { classifySmtpError, SmtpMailer } from './mailer.smtp.js';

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
    STORAGE_DIR: '/tmp/ayoungvest-files-unit',
    STORAGE_URL_SECRET: 'change-me-files-link-secret',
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

  it('sends through SMTP (the only adapter since Y11, D-684)', () => {
    expect(createMailer(loadConfig(base))).toBeInstanceOf(SmtpMailer);
  });
});
