import { describe, expect, it } from 'vitest';

import { loadConfig } from './env.js';
import { isPlaceholderValue } from './preview.js';

// A live service's env as a PR preview copies it (D-189, D-190): every credential is real-looking.
const LIVE_SECRET = 'live-session-secret-0123456789abcdef0123456789'; // gitleaks:allow
const LIVE_PEPPER = 'live-rate-limit-pepper-0123456789abcdef012345'; // gitleaks:allow fake pepper, proves previews drop it
const live = {
  APP_ENV: 'preview',
  NODE_ENV: 'production',
  DATABASE_URL:
    'postgresql://av_live:LiveDbPassw0rd@dpg-live.frankfurt-postgres.render.com/ayoungvest?sslmode=verify-full',
  S3_ENDPOINT: 'https://acct.r2.cloudflarestorage.com',
  S3_REGION: 'auto',
  S3_ACCESS_KEY_ID: 'LIVEACCESSKEYID0001',
  S3_SECRET_ACCESS_KEY: 'liveSecretAccessKeyValue0123456789',
  S3_BUCKET_PUBLIC: 'av-public',
  S3_BUCKET_PRIVATE: 'av-private',
  S3_FORCE_PATH_STYLE: 'false',
  S3_PUBLIC_BASE_URL: 'https://media.ayoungvest.example',
  MAIL_PROVIDER: 'resend',
  RESEND_API_KEY: 'fake-live-resend-key-for-test',
  MAIL_SMTP_HOST: 'smtp.live.example',
  MAIL_SMTP_PORT: '587',
  MAIL_SMTP_USER: 'live-user',
  MAIL_SMTP_PASS: 'live-pass',
  MAIL_FROM: 'AyoungVest <no-reply@ayoungvest.example>',
  SENTRY_DSN: 'https://abc@o1.ingest.sentry.io/1',
  APP_ORIGIN: 'https://app.ayoungvest.example',
  API_ORIGIN: 'https://api.ayoungvest.example',
  PORT: '10000',
  SESSION_SECRET: LIVE_SECRET,
  SESSION_COOKIE_NAME: 'av_sid',
  RATE_LIMIT_PEPPER: LIVE_PEPPER,
  IP_HASH_SALT: 'live-ip-hash-salt-0123456789abcdef0123',
  PSEUDONYM_SECRET: 'live-pseudonym-secret-0123456789abcdef', // gitleaks:allow fake, proves previews drop it
  JOB_TICK: 'timer',
};

describe('preview mode (IS_PULL_REQUEST=true, D-189/D-190)', () => {
  it('never uses the copied live URLs, keys or secrets, even when they are set', () => {
    const config = loadConfig({ ...live, IS_PULL_REQUEST: 'true' });

    expect(config.PREVIEW_MODE).toBe(true);
    expect(config.APP_ENV).toBe('preview');
    const text = JSON.stringify(config);
    for (const value of Object.values(live).filter((v) =>
      /live|ayoungvest\.example|r2\.|sentry/i.test(v),
    )) {
      if (value === live.APP_ORIGIN || value === live.API_ORIGIN || value === live.MAIL_FROM)
        continue;
      expect(text).not.toContain(value);
    }
    for (const name of [
      'DATABASE_URL',
      'S3_ENDPOINT',
      'S3_PUBLIC_BASE_URL',
      'S3_ACCESS_KEY_ID',
      'S3_SECRET_ACCESS_KEY',
      'MAIL_SMTP_HOST',
    ] as const) {
      expect(isPlaceholderValue(String(config[name]))).toBe(true);
    }
    expect(config.MAIL_PROVIDER).toBe('smtp');
    expect(config.RESEND_API_KEY).toBeUndefined();
    expect(config.MAIL_SMTP_USER).toBeUndefined();
    expect(config.MAIL_SMTP_PASS).toBeUndefined();
    expect(config.SENTRY_DSN).toBeUndefined();
    expect(config.JOB_TICK).toBe('off');
  });

  it('a live service on disk storage still gets placeholder S3 in its previews (PP1.14-Y1)', () => {
    const s3Live = Object.keys(live).filter((name) => name.startsWith('S3_'));
    const onDisk = Object.fromEntries(Object.entries(live).filter(([k]) => !s3Live.includes(k)));
    const config = loadConfig({
      ...onDisk,
      STORAGE_DRIVER: 'disk',
      STORAGE_DIR: '/home/live/ayoungvest-files',
      STORAGE_URL_SECRET: 'live-files-link-secret-0123456789abcdef',
      IS_PULL_REQUEST: 'true',
    });
    expect(config.STORAGE_DRIVER).toBe('s3');
    expect(config.STORAGE_DIR).toBeUndefined();
    expect(config.STORAGE_URL_SECRET).toBeUndefined();
    expect(isPlaceholderValue(String(config.S3_ENDPOINT))).toBe(true);
  });

  it('replaces SESSION_SECRET, RATE_LIMIT_PEPPER and IP_HASH_SALT with fresh random values (≥ 32 bytes)', () => {
    const a = loadConfig({ ...live, IS_PULL_REQUEST: 'true' });
    const b = loadConfig({ ...live, IS_PULL_REQUEST: 'true' });

    for (const config of [a, b]) {
      expect(config.SESSION_SECRET).not.toBe(LIVE_SECRET);
      expect(config.RATE_LIMIT_PEPPER).not.toBe(LIVE_PEPPER);
      expect(config.SESSION_SECRET).toMatch(/^[0-9a-f]{64}$/);
      expect(config.RATE_LIMIT_PEPPER).toMatch(/^[0-9a-f]{64}$/);
      expect(config.IP_HASH_SALT).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(a.SESSION_SECRET).not.toBe(b.SESSION_SECRET);
    expect(a.SESSION_SECRET).not.toBe(a.RATE_LIMIT_PEPPER);
  });

  it("[D-416] never trusts the live web relay's secret", () => {
    const config = loadConfig({
      ...live,
      WEB_PROXY_SECRETS: 'w'.repeat(40),
      IS_PULL_REQUEST: 'true',
    });
    expect(config.WEB_PROXY_SECRETS).toEqual([]);
  });

  it('leaves the live service alone when IS_PULL_REQUEST is not "true"', () => {
    const config = loadConfig(live);
    expect(config.PREVIEW_MODE).toBe(false);
    expect(config.DATABASE_URL).toBe(live.DATABASE_URL);
    expect(config.SESSION_SECRET).toBe(LIVE_SECRET);
  });
});

describe('isPlaceholderValue', () => {
  it('recognizes placeholders and .invalid hosts only', () => {
    expect(isPlaceholderValue('https://preview-placeholder.invalid/public')).toBe(true);
    expect(isPlaceholderValue('preview-placeholder')).toBe(true);
    expect(isPlaceholderValue('postgresql://u:p@db.invalid:5432/x')).toBe(true);
    expect(isPlaceholderValue('https://acct.r2.cloudflarestorage.com')).toBe(false);
    expect(isPlaceholderValue('av-public')).toBe(false);
  });
});
