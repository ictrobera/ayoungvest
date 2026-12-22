import { describe, expect, it } from 'vitest';

import { ConfigError, isLocalPostgres, loadConfig } from './env.js';

const SECRET = 'super-secret-session-value-1234567890';

/** A complete, valid local development source (mirrors .env.example). */
const valid = (): Record<string, string | undefined> => ({
  APP_ENV: 'development',
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://ayoungvest:ayoungvest@localhost:5432/ayoungvest',
  DATABASE_URL_TEST: 'postgresql://ayoungvest:ayoungvest@localhost:5432/ayoungvest_test',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_REGION: 'us-east-1',
  S3_ACCESS_KEY_ID: 'ayoungvest-local',
  S3_SECRET_ACCESS_KEY: 'ayoungvest-local-secret',
  S3_BUCKET_PUBLIC: 'av-public',
  S3_BUCKET_PRIVATE: 'av-private',
  S3_PUBLIC_BASE_URL: 'http://localhost:9000/av-public',
  S3_FORCE_PATH_STYLE: 'true',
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
  SENTRY_DSN: '',
});

/** A valid hosted (staging/production) source with real-looking values. */
const hosted = (appEnv: string): Record<string, string | undefined> => ({
  ...valid(),
  APP_ENV: appEnv,
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://app:Str0ngDbPassw0rd@db.internal:5432/ayoungvest?sslmode=verify-full',
  DATABASE_URL_TEST: undefined,
  S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
  S3_ACCESS_KEY_ID: 'AKIDREALLOOKINGKEY01',
  S3_SECRET_ACCESS_KEY: 'realLookingSecretKeyValue0123456789abcd',
  S3_PUBLIC_BASE_URL: 'https://media.example.com',
  // Production needs Resend and Sentry (D-592); no SMTP settings with Resend.
  MAIL_PROVIDER: 'resend',
  MAIL_SMTP_HOST: undefined,
  MAIL_SMTP_PORT: undefined,
  RESEND_API_KEY: 're_hosted_test_key', // gitleaks:allow fake Resend key, only for config validation
  SENTRY_DSN: 'https://publickey@o1.ingest.de.sentry.io/1', // gitleaks:allow fake DSN, only for config validation
  APP_ORIGIN: 'https://app.example.com',
  API_ORIGIN: 'https://api.example.com',
  SESSION_SECRET: SECRET,
  RATE_LIMIT_PEPPER: `${SECRET}-rl`,
  IP_HASH_SALT: `${SECRET}-ip`,
  PSEUDONYM_SECRET: `${SECRET}-pseudonym`,
});

const omit = (source: Record<string, string | undefined>, ...names: string[]) =>
  Object.fromEntries(Object.entries(source).filter(([key]) => !names.includes(key)));

const errorOf = (source: Record<string, string | undefined>): ConfigError => {
  try {
    loadConfig(source);
  } catch (error) {
    if (error instanceof ConfigError) return error;
    throw error;
  }
  throw new Error('expected loadConfig to throw');
};

describe('loadConfig', () => {
  it('returns a typed config for a complete valid source', () => {
    const config = loadConfig(valid());
    expect(config.PORT).toBe(3000);
    expect(config.S3_FORCE_PATH_STYLE).toBe(true);
    expect(config.MAIL_SMTP_PORT).toBe(1025);
    expect(config.APP_ENV).toBe('development');
    expect(config.LOG_LEVEL).toBe('info');
  });

  it('names a missing DATABASE_URL (T1)', () => {
    const source = omit(valid(), 'DATABASE_URL');
    expect(errorOf(source).message).toContain('DATABASE_URL');
  });

  it('lists every invalid variable in one message', () => {
    const source = omit(valid(), 'DATABASE_URL', 'S3_ENDPOINT');
    const message = errorOf(source).message;
    expect(message).toContain('DATABASE_URL');
    expect(message).toContain('S3_ENDPOINT');
  });

  it('includes the expected format for invalid values', () => {
    expect(errorOf({ ...valid(), PORT: 'abc' }).message).toMatch(/PORT — .*integer/);
  });

  it('parses "false" as false (not truthy)', () => {
    expect(loadConfig({ ...valid(), S3_FORCE_PATH_STYLE: 'false' }).S3_FORCE_PATH_STYLE).toBe(
      false,
    );
    expect(loadConfig({ ...valid(), S3_FORCE_PATH_STYLE: '0' }).S3_FORCE_PATH_STYLE).toBe(false);
  });

  it('[D-416] WEB_PROXY_SECRETS: empty by default, a comma list, each at least 32 characters', () => {
    expect(loadConfig(valid()).WEB_PROXY_SECRETS).toEqual([]);
    const two = `${'a'.repeat(32)}, ${'b'.repeat(40)}`;
    expect(loadConfig({ ...valid(), WEB_PROXY_SECRETS: two }).WEB_PROXY_SECRETS).toEqual([
      'a'.repeat(32),
      'b'.repeat(40),
    ]);
    const short = errorOf({ ...valid(), WEB_PROXY_SECRETS: 'too-short' }).message;
    expect(short).toContain('WEB_PROXY_SECRETS');
    expect(short).not.toContain('too-short');
  });

  it('defaults JOB_TICK to timer and accepts cron and off (PP1.14-H1)', () => {
    expect(loadConfig(valid()).JOB_TICK).toBe('timer');
    expect(loadConfig({ ...valid(), JOB_TICK: 'cron' }).JOB_TICK).toBe('cron');
    expect(loadConfig({ ...valid(), JOB_TICK: 'off' }).JOB_TICK).toBe('off');
    expect(() => loadConfig({ ...valid(), JOB_TICK: 'worker' })).toThrow('JOB_TICK');
  });

  it('STORAGE_DRIVER=disk needs an absolute STORAGE_DIR and a link secret, not the S3 settings (PP1.14-Y1)', () => {
    expect(loadConfig(valid()).STORAGE_DRIVER).toBe('s3');
    const s3Vars = Object.keys(valid()).filter((name) => name.startsWith('S3_'));
    const disk = {
      ...omit(valid(), ...s3Vars),
      STORAGE_DRIVER: 'disk',
      STORAGE_DIR: '/home/acct/ayoungvest-files',
      STORAGE_URL_SECRET: 'local-link-secret',
    };
    expect(loadConfig(disk)).toMatchObject({
      STORAGE_DRIVER: 'disk',
      STORAGE_DIR: '/home/acct/ayoungvest-files',
    });
    expect(() => loadConfig(omit(disk, 'STORAGE_DIR', 'STORAGE_URL_SECRET'))).toThrow(
      /STORAGE_DIR — missing[\s\S]*STORAGE_URL_SECRET — missing/,
    );
    expect(() => loadConfig({ ...disk, STORAGE_DIR: 'files' })).toThrow('STORAGE_DIR — invalid');
    expect(() => loadConfig({ ...disk, STORAGE_DRIVER: 'ftp' })).toThrow('STORAGE_DRIVER');
    // With S3 (the default) the disk settings aren't needed, and each S3 one is.
    expect(() => loadConfig(omit(valid(), 'S3_BUCKET_PRIVATE'))).toThrow(
      'S3_BUCKET_PRIVATE — missing',
    );
    const hostedDisk = {
      ...omit(hosted('production'), ...s3Vars),
      STORAGE_DRIVER: 'disk',
      STORAGE_DIR: '/home/acct/ayoungvest-files',
    };
    expect(() => loadConfig({ ...hostedDisk, STORAGE_URL_SECRET: 'too-short' })).toThrow(
      'STORAGE_URL_SECRET — invalid (expected at least 32 characters in production)',
    );
    expect(
      loadConfig({ ...hostedDisk, STORAGE_URL_SECRET: `${SECRET}-files` }).STORAGE_DRIVER,
    ).toBe('disk');
  });

  it('requires S3_PUBLIC_BASE_URL, strips a trailing slash and needs https in hosted environments', () => {
    expect(() => loadConfig(omit(valid(), 'S3_PUBLIC_BASE_URL'))).toThrow('S3_PUBLIC_BASE_URL');
    expect(
      loadConfig({ ...valid(), S3_PUBLIC_BASE_URL: 'http://localhost:9000/av-public/' })
        .S3_PUBLIC_BASE_URL,
    ).toBe('http://localhost:9000/av-public');
    expect(() =>
      loadConfig({ ...hosted('preview'), S3_PUBLIC_BASE_URL: 'http://media.example.com' }),
    ).toThrow('S3_PUBLIC_BASE_URL — invalid (expected an https:// URL in preview)');
  });

  it('[SEC-06] requires a database URL with sslmode=verify-full when hosted, without echoing it (D-596)', () => {
    const url = 'postgresql://app:Str0ngDbPassw0rd@db.internal:5432/ayoungvest';
    for (const env of ['preview', 'production'] as const) {
      for (const weak of [url, `${url}?sslmode=require`, `${url}?sslmode=disable`]) {
        let message = '';
        try {
          loadConfig({ ...hosted(env), DATABASE_URL: weak });
        } catch (error) {
          message = (error as Error).message;
        }
        expect(message).toContain(
          `DATABASE_URL — invalid (expected sslmode=verify-full, or a server on this machine, in ${env})`,
        );
        expect(message).not.toContain('Str0ngDbPassw0rd');
      }
    }
    expect(() =>
      loadConfig({
        ...hosted('production'),
        DATABASE_URL: `${url}?pgbouncer=true&sslmode=verify-full`,
      }),
    ).not.toThrow();
    // Local and test runs keep plain local URLs.
    expect(() => loadConfig({ ...hosted('development'), DATABASE_URL: url })).not.toThrow();
  });

  it('accepts PostgreSQL on this machine without TLS when hosted (Y8, D-678)', () => {
    const socketUrls = [
      'postgresql://cp_app:Str0ngDbPassw0rd@localhost/cp_ayoungvest?host=/var/run/postgresql',
      'postgresql://cp_app:Str0ngDbPassw0rd@%2Fvar%2Frun%2Fpostgresql/cp_ayoungvest',
      'postgresql://cp_app:Str0ngDbPassw0rd@localhost:5432/cp_ayoungvest',
      'postgresql://cp_app:Str0ngDbPassw0rd@127.0.0.1:5432/cp_ayoungvest',
    ];
    for (const url of socketUrls) {
      expect(isLocalPostgres(url)).toBe(true);
      expect(() => loadConfig({ ...hosted('production'), DATABASE_URL: url })).not.toThrow();
    }
    // A remote server still needs verify-full, even when it calls itself "localhost" in ?host=.
    const remote = 'postgresql://cp_app:Str0ngDbPassw0rd@db.example.com/cp?host=localhost';
    expect(isLocalPostgres(remote)).toBe(false);
    expect(() => loadConfig({ ...hosted('production'), DATABASE_URL: remote })).toThrow(
      'DATABASE_URL — invalid',
    );
  });

  it('accepts MySQL on localhost when hosted, and nowhere else, without echoing it (Y2, D-653)', () => {
    const local = 'mysql://cp_app:Str0ngDbPassw0rd@localhost:3306/cp_ayoungvest';
    expect(loadConfig({ ...hosted('production'), DATABASE_URL: local }).DATABASE_URL).toBe(local);
    expect(() =>
      loadConfig({
        ...hosted('production'),
        DATABASE_URL: local.replace('localhost', '127.0.0.1'),
      }),
    ).not.toThrow();
    let message = '';
    try {
      loadConfig({
        ...hosted('production'),
        DATABASE_URL: local.replace('localhost', 'db.example.com'),
      });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain(
      'DATABASE_URL — invalid (expected a mysql:// URL on localhost in production)',
    );
    expect(message).not.toContain('Str0ngDbPassw0rd');
    // Local runs may use the Docker MySQL on any host name.
    expect(() =>
      loadConfig({ ...valid(), DATABASE_URL: 'mysql://app_user:x@mysql:3306/ayoungvest' }),
    ).not.toThrow();
    expect(() =>
      loadConfig({ ...valid(), DATABASE_URL: 'mariadb://app_user:x@localhost/a' }),
    ).toThrow('DATABASE_URL — invalid');
  });

  it('requires RESEND_API_KEY only when MAIL_PROVIDER=resend, without echoing values', () => {
    expect(loadConfig(valid()).RESEND_API_KEY).toBeUndefined();
    expect(() => loadConfig({ ...valid(), MAIL_PROVIDER: 'resend' })).toThrow(
      'RESEND_API_KEY — missing',
    );
    const config = loadConfig({
      ...valid(),
      MAIL_PROVIDER: 'resend',
      RESEND_API_KEY: 're_test_123',
    }); // gitleaks:allow fake Resend key, only for config validation
    expect(config.RESEND_API_KEY).toBe('re_test_123');
  });

  it('requires the SMTP host and port only for MAIL_PROVIDER=smtp (PP1.14-S00b, D-592)', () => {
    expect(errorOf(omit(valid(), 'MAIL_SMTP_HOST')).message).toContain('MAIL_SMTP_HOST — missing');
    expect(errorOf(omit(valid(), 'MAIL_SMTP_PORT')).message).toContain('MAIL_SMTP_PORT — missing');
    const config = loadConfig({
      ...omit(valid(), 'MAIL_SMTP_HOST', 'MAIL_SMTP_PORT'),
      MAIL_PROVIDER: 'resend',
      RESEND_API_KEY: 're_test_123',
    }); // gitleaks:allow fake Resend key, only for config validation
    expect(config.MAIL_SMTP_HOST).toBeUndefined();
    expect(config.MAIL_SMTP_PORT).toBeUndefined();
  });

  describe('production requirements (PP1.14-S00b, D-592; D-661)', () => {
    it('accepts Resend without SMTP settings', () => {
      expect(loadConfig(hosted('production')).MAIL_PROVIDER).toBe('resend');
    });

    it('requires SENTRY_DSN in production only', () => {
      expect(errorOf(omit(hosted('production'), 'SENTRY_DSN')).message).toContain(
        'SENTRY_DSN — missing',
      );
      expect(loadConfig(omit(hosted('staging'), 'SENTRY_DSN')).SENTRY_DSN).toBeUndefined();
    });

    it('accepts SENTRY_DSN=off in production, read as unset (PP1.14-Y10, D-683)', () => {
      expect(loadConfig({ ...hosted('production'), SENTRY_DSN: 'off' }).SENTRY_DSN).toBeUndefined();
      expect(errorOf({ ...hosted('production'), SENTRY_DSN: 'of' }).message).toContain(
        'SENTRY_DSN — invalid',
      );
    });

    describe('SMTP in production: TLS and a login (PP1.14-Y4, D-661)', () => {
      const PASS = 'Mailb0xPassw0rdFromCpanel';
      const smtp = {
        MAIL_PROVIDER: 'smtp',
        MAIL_SMTP_HOST: 'mail.example.com',
        MAIL_SMTP_PORT: '465',
        MAIL_SMTP_USER: 'no-reply@example.com',
        MAIL_SMTP_PASS: PASS,
      };

      it('accepts implicit TLS on 465 (set or by default) and STARTTLS, with a login', () => {
        expect(loadConfig({ ...hosted('production'), ...smtp }).MAIL_PROVIDER).toBe('smtp');
        expect(
          loadConfig({ ...hosted('production'), ...smtp, MAIL_SMTP_TLS: 'implicit' }).MAIL_SMTP_TLS,
        ).toBe('implicit');
        const starttls = { ...smtp, MAIL_SMTP_PORT: '587', MAIL_SMTP_TLS: 'starttls' };
        expect(loadConfig({ ...hosted('production'), ...starttls }).MAIL_SMTP_TLS).toBe('starttls');
      });

      it('refuses SMTP without TLS, naming the variable and never the values', () => {
        const plain = errorOf({ ...hosted('production'), ...smtp, MAIL_SMTP_TLS: 'off' });
        expect(plain.message).toContain(
          'MAIL_SMTP_TLS — invalid (expected implicit or starttls in production)',
        );
        // Port 587 without a setting would send in the clear: refused as missing.
        const unset = errorOf({ ...hosted('production'), ...smtp, MAIL_SMTP_PORT: '587' });
        expect(unset.message).toContain('MAIL_SMTP_TLS — missing');
        expect(plain.message + unset.message).not.toContain(PASS);
        expect(plain.message + unset.message).not.toContain('mail.example.com');
      });

      it('refuses SMTP without the mailbox login', () => {
        const message = errorOf({
          ...hosted('production'),
          ...omit(smtp, 'MAIL_SMTP_USER', 'MAIL_SMTP_PASS'),
        }).message;
        expect(message).toContain('MAIL_SMTP_USER — missing (expected the mailbox login');
        expect(message).toContain('MAIL_SMTP_PASS — missing (expected the mailbox login');
      });

      it('keeps the TLS and login rules to production', () => {
        const local = { ...smtp, MAIL_SMTP_TLS: 'off', MAIL_SMTP_USER: undefined };
        expect(loadConfig({ ...hosted('staging'), ...local }).MAIL_PROVIDER).toBe('smtp');
        expect(loadConfig(valid()).MAIL_SMTP_TLS).toBeUndefined();
      });

      it('caps the hourly limit at 150 in production; 120 hosted and 10,000 locally by default', () => {
        expect(
          errorOf({ ...hosted('production'), ...smtp, MAIL_HOURLY_LIMIT: '151' }).message,
        ).toContain('MAIL_HOURLY_LIMIT — invalid (expected at most 150 in production)');
        expect(loadConfig({ ...hosted('production'), ...smtp }).MAIL_HOURLY_LIMIT).toBe(120);
        expect(loadConfig(hosted('preview')).MAIL_HOURLY_LIMIT).toBe(120);
        expect(loadConfig(valid()).MAIL_HOURLY_LIMIT).toBe(10_000);
        expect(loadConfig({ ...valid(), MAIL_HOURLY_LIMIT: '30' }).MAIL_HOURLY_LIMIT).toBe(30);
        expect(errorOf({ ...valid(), MAIL_HOURLY_LIMIT: '0' }).message).toContain(
          'MAIL_HOURLY_LIMIT — invalid',
        );
      });
    });

    it('refuses the placeholder SMTP host left over from preview mode', () => {
      const leftover = { MAIL_SMTP_HOST: 'preview-placeholder.invalid', MAIL_SMTP_PORT: '1025' };
      expect(errorOf({ ...hosted('production'), ...leftover }).message).toContain(
        'MAIL_SMTP_HOST — refused',
      );
    });
  });

  it('requires PSEUDONYM_SECRET (32+ characters when hosted; PP1.12-S01, D-517)', () => {
    expect(() => loadConfig(omit(valid(), 'PSEUDONYM_SECRET'))).toThrow(
      'PSEUDONYM_SECRET — missing',
    );
    expect(() => loadConfig({ ...hosted('preview'), PSEUDONYM_SECRET: 'short' })).toThrow(
      'PSEUDONYM_SECRET — invalid (expected at least 32 characters in preview)',
    );
  });

  it('rejects a deletion grace period over 23 days (D-f)', () => {
    expect(() => loadConfig({ ...valid(), DELETION_GRACE_DAYS: '24' })).toThrow(
      'DELETION_GRACE_DAYS',
    );
    expect(loadConfig({ ...valid(), DELETION_GRACE_DAYS: '23' }).DELETION_GRACE_DAYS).toBe(23);
  });

  it('requires IP_HASH_SALT (32+ characters when hosted)', () => {
    expect(() => loadConfig(omit(valid(), 'IP_HASH_SALT'))).toThrow('IP_HASH_SALT — missing');
    expect(() => loadConfig({ ...hosted('preview'), IP_HASH_SALT: 'short' })).toThrow(
      'IP_HASH_SALT — invalid (expected at least 32 characters in preview)',
    );
  });

  it('requires RATE_LIMIT_PEPPER (32+ characters when hosted) and parses RATE_LIMIT_OVERRIDES', () => {
    expect(() => loadConfig(omit(valid(), 'RATE_LIMIT_PEPPER'))).toThrow('RATE_LIMIT_PEPPER');
    expect(() => loadConfig({ ...hosted('preview'), RATE_LIMIT_PEPPER: 'short' })).toThrow(
      'RATE_LIMIT_PEPPER — invalid (expected at least 32 characters in preview)',
    );
    expect(loadConfig(valid()).RATE_LIMIT_OVERRIDES).toBeUndefined();
    expect(
      loadConfig({
        ...valid(),
        RATE_LIMIT_OVERRIDES: '{"signUp":[{"windowSec":60,"max":9,"keyBy":"ip"}]}',
      }).RATE_LIMIT_OVERRIDES,
    ).toEqual({ signUp: [{ windowSec: 60, max: 9, keyBy: 'ip' }] });
    expect(() => loadConfig({ ...valid(), RATE_LIMIT_OVERRIDES: '[1]' })).toThrow(
      'RATE_LIMIT_OVERRIDES — invalid',
    );
  });

  it('takes LOG_FILE as an absolute path, 10 MB by default (PP1.14-Y10, D-683)', () => {
    expect(loadConfig(valid()).LOG_FILE).toBeUndefined();
    const config = loadConfig({ ...valid(), LOG_FILE: '/home/u/logs/api.log' });
    expect([config.LOG_FILE, config.LOG_FILE_MAX_MB]).toEqual(['/home/u/logs/api.log', 10]);
    expect(errorOf({ ...valid(), LOG_FILE: 'logs/api.log' }).message).toContain(
      'LOG_FILE — invalid',
    );
    expect(errorOf({ ...valid(), LOG_FILE_MAX_MB: '0' }).message).toContain(
      'LOG_FILE_MAX_MB — invalid',
    );
  });

  it('treats an empty SENTRY_DSN as unset', () => {
    expect(loadConfig(valid()).SENTRY_DSN).toBeUndefined();
  });

  it('requires DATABASE_URL_TEST only in test', () => {
    const source = omit(valid(), 'DATABASE_URL_TEST');
    expect(loadConfig(source).DATABASE_URL_TEST).toBeUndefined();
    expect(errorOf({ ...source, APP_ENV: 'test' }).message).toContain('DATABASE_URL_TEST');
  });

  it('resolves APP_VERSION from APP_VERSION, then RENDER_GIT_COMMIT, then "dev"', () => {
    expect(
      loadConfig({ ...valid(), APP_VERSION: '1.2.3', RENDER_GIT_COMMIT: 'abc' }).APP_VERSION,
    ).toBe('1.2.3');
    expect(loadConfig({ ...valid(), RENDER_GIT_COMMIT: 'abc123' }).APP_VERSION).toBe('abc123');
    expect(loadConfig(valid()).APP_VERSION).toBe('dev');
  });

  it('normalises APP_ORIGIN by removing a trailing slash (PM0.2-S04)', () => {
    expect(loadConfig({ ...valid(), APP_ORIGIN: 'http://localhost:5173/' }).APP_ORIGIN).toBe(
      'http://localhost:5173',
    );
  });

  it('parses TRUST_PROXY as a hop count, default 0, and rejects negatives (PM0.2-S04)', () => {
    expect(loadConfig(valid()).TRUST_PROXY).toBe(0);
    expect(loadConfig({ ...valid(), TRUST_PROXY: '2' }).TRUST_PROXY).toBe(2);
    expect(errorOf({ ...valid(), TRUST_PROXY: '-1' }).message).toContain('TRUST_PROXY');
    expect(errorOf({ ...valid(), TRUST_PROXY: 'yes' }).message).toContain('TRUST_PROXY');
  });

  it('returns a frozen object', () => {
    expect(Object.isFrozen(loadConfig(valid()))).toBe(true);
  });

  describe('hosted environments (D-161)', () => {
    it.each(['preview', 'staging', 'production'])('%s requires https origins', (appEnv) => {
      const message = errorOf({ ...hosted(appEnv), APP_ORIGIN: 'http://app.example.com' }).message;
      expect(message).toContain('APP_ORIGIN');
    });

    it.each(['preview', 'staging', 'production'])(
      '%s requires a 32+ char SESSION_SECRET',
      (appEnv) => {
        const message = errorOf({ ...hosted(appEnv), SESSION_SECRET: 'short-secret' }).message;
        expect(message).toContain('SESSION_SECRET');
        expect(message).not.toContain('short-secret');
      },
    );

    it.each(['staging', 'production'])('%s accepts real-looking values', (appEnv) => {
      expect(loadConfig(hosted(appEnv)).APP_ENV).toBe(appEnv);
    });

    it('preview accepts obviously fake placeholders', () => {
      const config = loadConfig({
        ...hosted('preview'),
        DATABASE_URL:
          'postgresql://preview-placeholder:preview-placeholder@preview-placeholder.invalid:5432/preview-placeholder?sslmode=verify-full',
        S3_ACCESS_KEY_ID: 'preview-placeholder',
        S3_SECRET_ACCESS_KEY: 'preview-placeholder',
      });
      expect(config.APP_ENV).toBe('preview');
    });
  });

  describe('local values refused in staging and production (D-151)', () => {
    const cases: [string, Record<string, string>][] = [
      ['S3_ACCESS_KEY_ID', { S3_ACCESS_KEY_ID: 'ayoungvest-local' }],
      ['S3_SECRET_ACCESS_KEY', { S3_SECRET_ACCESS_KEY: 'ayoungvest-local-secret' }],
      ['DATABASE_URL', { DATABASE_URL: 'postgresql://ayoungvest:ayoungvest@db.internal:5432/x' }],
      ['SESSION_SECRET', { SESSION_SECRET: 'change-me-change-me-change-me-change-me' }],
      ['S3_ACCESS_KEY_ID', { S3_ACCESS_KEY_ID: 'preview-placeholder' }],
    ];
    for (const appEnv of ['staging', 'production']) {
      it.each(cases)(`${appEnv} refuses a local value in %s`, (name, override) => {
        const message = errorOf({ ...hosted(appEnv), ...override }).message;
        expect(message).toContain(name);
        for (const value of Object.values(override)) expect(message).not.toContain(value);
      });
    }

    it('development and test accept the local values', () => {
      expect(loadConfig(valid()).S3_ACCESS_KEY_ID).toBe('ayoungvest-local');
      expect(loadConfig({ ...valid(), APP_ENV: 'test' }).SESSION_SECRET).toBe('change-me');
    });
  });

  it('never prints any value, not even partially, in error output (D-163)', () => {
    // Unique, random-looking values so any leaked fragment is detectable.
    const leaky = {
      SESSION_SECRET: 'Qz7Wv', // too short for production
      S3_SECRET_ACCESS_KEY: 'ayoungvest-local-secret', // refused local value
      DATABASE_URL: 'postgresql://ayoungvest:ayoungvest@Kx3Pm9.internal:5432/Hj4Lt8', // local password
      PORT: 'Rb6Nc2', // not an integer
      MAIL_PROVIDER: 'Vf8Gd1', // not an allowed value
      APP_ORIGIN: 'http://Mw2Xs5.example', // not https
      S3_ENDPOINT: 'Tg9Ya4', // not a URL
    };
    const message = errorOf({ ...hosted('production'), ...leaky }).message;
    for (const name of Object.keys(leaky)) expect(message).toContain(name);
    for (const token of ['Qz7Wv', 'Kx3Pm9', 'Hj4Lt8', 'Rb6Nc2', 'Vf8Gd1', 'Mw2Xs5', 'Tg9Ya4']) {
      for (let i = 0; i + 4 <= token.length; i++)
        expect(message).not.toContain(token.slice(i, i + 4));
    }
    expect(message).not.toContain('ayoungvest-local-secret');
    expect(message).not.toContain('ayoungvest:ayoungvest');
  });
});

describe('moderation settings (PP1.11-S01a, D-447)', () => {
  it('has the planned defaults; automatic hiding is off for every type', () => {
    const config = loadConfig(valid());
    expect(config.REPORTS_PER_USER_PER_DAY).toBe(10);
    expect(config.URGENT_REVIEW_TARGET_HOURS).toBe(24);
    expect(config.APPEAL_WINDOW_DAYS).toBe(30);
    expect(config.WARNING_SUGGEST_THRESHOLD).toBe(3);
    expect(config.OPP_UNDER_REVIEW_REPORTERS).toBe(3);
    expect(config.OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS).toBe(7);
    expect(config.AUTO_HIDE_THRESHOLDS).toEqual({});
  });

  it('keeps the opportunity rules within their safe bounds (reporters 2–10, age 1–30 days)', () => {
    expect(
      loadConfig({ ...valid(), OPP_UNDER_REVIEW_REPORTERS: '2' }).OPP_UNDER_REVIEW_REPORTERS,
    ).toBe(2);
    expect(() => loadConfig({ ...valid(), OPP_UNDER_REVIEW_REPORTERS: '1' })).toThrow(
      'OPP_UNDER_REVIEW_REPORTERS',
    );
    expect(() => loadConfig({ ...valid(), OPP_UNDER_REVIEW_REPORTERS: '11' })).toThrow(ConfigError);
    expect(() => loadConfig({ ...valid(), OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS: '0' })).toThrow(
      'OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS',
    );
    expect(() => loadConfig({ ...valid(), OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS: '31' })).toThrow(
      ConfigError,
    );
  });

  it('reads per-type auto-hide thresholds of 3 or more; refuses opportunities, unknown types, repeats', () => {
    const config = loadConfig({ ...valid(), AUTO_HIDE_THRESHOLDS: 'post=5, comment=3' });
    expect(loadConfig({ ...valid(), AUTO_HIDE_THRESHOLDS: 'post=3' }).AUTO_HIDE_THRESHOLDS).toEqual(
      {
        post: 3,
      },
    );
    expect(config.AUTO_HIDE_THRESHOLDS).toEqual({ post: 5, comment: 3 });
    for (const bad of [
      'opportunity=1',
      'event=2',
      'post=0',
      'post=2',
      'post=x',
      'post=2,post=3',
      'post',
    ]) {
      expect(() => loadConfig({ ...valid(), AUTO_HIDE_THRESHOLDS: bad })).toThrow(
        'AUTO_HIDE_THRESHOLDS',
      );
    }
  });
});

describe('Yegara release settings (PP1.14-Y6, D-669, D-670)', () => {
  it('pools 3 connections per hosted process by default, none set locally', () => {
    expect(loadConfig(hosted('staging')).DATABASE_POOL_SIZE).toBe(3);
    expect(loadConfig(valid()).DATABASE_POOL_SIZE).toBeUndefined();
    expect(loadConfig({ ...hosted('staging'), DATABASE_POOL_SIZE: '5' }).DATABASE_POOL_SIZE).toBe(
      5,
    );
    expect(errorOf({ ...valid(), DATABASE_POOL_SIZE: '21' }).message).toContain(
      'DATABASE_POOL_SIZE — invalid',
    );
  });

  it('ticks every 5 minutes by default, 1 to 60 allowed', () => {
    expect(loadConfig(valid()).CRON_TICK_MINUTES).toBe(5);
    expect(loadConfig({ ...valid(), CRON_TICK_MINUTES: '15' }).CRON_TICK_MINUTES).toBe(15);
    expect(errorOf({ ...valid(), CRON_TICK_MINUTES: '0' }).message).toContain(
      'CRON_TICK_MINUTES — invalid',
    );
  });

  it('keeps the MySQL audit triggers on unless set off', () => {
    expect(loadConfig(valid()).MYSQL_AUDIT_TRIGGERS).toBe('on');
    expect(loadConfig({ ...valid(), MYSQL_AUDIT_TRIGGERS: 'off' }).MYSQL_AUDIT_TRIGGERS).toBe(
      'off',
    );
    expect(errorOf({ ...valid(), MYSQL_AUDIT_TRIGGERS: 'no' }).message).toContain(
      'MYSQL_AUDIT_TRIGGERS — invalid (expected on or off)',
    );
  });
});
