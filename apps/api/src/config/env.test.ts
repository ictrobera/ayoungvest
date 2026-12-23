import { describe, expect, it } from 'vitest';

import { ConfigError, isLocalPostgres, loadConfig } from './env.js';

const SECRET = 'super-secret-session-value-1234567890';

/** A complete, valid local development source (mirrors .env.example). */
const valid = (): Record<string, string | undefined> => ({
  APP_ENV: 'development',
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://ayoungvest:ayoungvest@localhost:5432/ayoungvest',
  DATABASE_URL_TEST: 'postgresql://ayoungvest:ayoungvest@localhost:5432/ayoungvest_test',
  STORAGE_DIR: '/tmp/ayoungvest-files',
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
  SENTRY_DSN: '',
});

/** A valid hosted (staging/production) source with real-looking values. */
const hosted = (appEnv: string): Record<string, string | undefined> => ({
  ...valid(),
  APP_ENV: appEnv,
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://app:Str0ngDbPassw0rd@db.internal:5432/ayoungvest?sslmode=verify-full',
  DATABASE_URL_TEST: undefined,
  STORAGE_DIR: '/home/acct/ayoungvest-files',
  STORAGE_URL_SECRET: `${SECRET}-files`,
  // Production needs SMTP with TLS and the mailbox login (D-661), and Sentry or `off` (D-683).
  MAIL_SMTP_HOST: 'mail.example.com',
  MAIL_SMTP_PORT: '465',
  MAIL_SMTP_USER: 'no-reply@example.com',
  MAIL_SMTP_PASS: 'Mailb0xPassw0rdFromCpanel',
  SIGN_UP_OPEN: 'false',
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
    expect(config.MAIL_SMTP_PORT).toBe(1025);
    expect(config.APP_ENV).toBe('development');
    expect(config.LOG_LEVEL).toBe('info');
  });

  it('names a missing DATABASE_URL (T1)', () => {
    const source = omit(valid(), 'DATABASE_URL');
    expect(errorOf(source).message).toContain('DATABASE_URL');
  });

  it('lists every invalid variable in one message', () => {
    const source = omit(valid(), 'DATABASE_URL', 'STORAGE_DIR');
    const message = errorOf(source).message;
    expect(message).toContain('DATABASE_URL');
    expect(message).toContain('STORAGE_DIR');
  });

  it('includes the expected format for invalid values', () => {
    expect(errorOf({ ...valid(), PORT: 'abc' }).message).toMatch(/PORT — .*integer/);
  });

  it('parses "false" as false (not truthy)', () => {
    expect(loadConfig({ ...valid(), SIGN_UP_OPEN: 'false' }).SIGN_UP_OPEN).toBe(false);
    expect(loadConfig({ ...valid(), SIGN_UP_OPEN: '0' }).SIGN_UP_OPEN).toBe(false);
  });

  it('defaults JOB_TICK to timer and accepts cron and off (PP1.14-H1)', () => {
    expect(loadConfig(valid()).JOB_TICK).toBe('timer');
    expect(loadConfig({ ...valid(), JOB_TICK: 'cron' }).JOB_TICK).toBe('cron');
    expect(loadConfig({ ...valid(), JOB_TICK: 'off' }).JOB_TICK).toBe('off');
    expect(() => loadConfig({ ...valid(), JOB_TICK: 'worker' })).toThrow('JOB_TICK');
  });

  it('needs STORAGE_DIR and a link secret; STORAGE_DIR absolute when hosted (PP1.14-Y1, Y11)', () => {
    expect(loadConfig(valid()).STORAGE_DIR).toBe('/tmp/ayoungvest-files');
    expect(() => loadConfig(omit(valid(), 'STORAGE_DIR', 'STORAGE_URL_SECRET'))).toThrow(
      /STORAGE_DIR — missing[\s\S]*STORAGE_URL_SECRET — missing/,
    );
    // Locally a relative folder is resolved from the working folder; hosted, it must be absolute.
    expect(loadConfig({ ...valid(), STORAGE_DIR: '.storage' }).STORAGE_DIR).toBe(
      `${process.cwd()}/.storage`,
    );
    expect(() => loadConfig({ ...hosted('production'), STORAGE_DIR: 'files' })).toThrow(
      'STORAGE_DIR — invalid (expected an absolute folder path in production)',
    );
    expect(() => loadConfig({ ...hosted('production'), STORAGE_URL_SECRET: 'too-short' })).toThrow(
      'STORAGE_URL_SECRET — invalid (expected at least 32 characters in production)',
    );
  });

  it('[SEC-06] requires a database URL with sslmode=verify-full when hosted, without echoing it (D-596)', () => {
    const url = 'postgresql://app:Str0ngDbPassw0rd@db.internal:5432/ayoungvest';
    for (const env of ['staging', 'production'] as const) {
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

  it('accepts PostgreSQL URLs only (MySQL support removed, Y11, D-684)', () => {
    for (const url of ['mysql://app_user:x@localhost:3306/a', 'mariadb://app_user:x@localhost/a']) {
      expect(() => loadConfig({ ...valid(), DATABASE_URL: url })).toThrow('DATABASE_URL — invalid');
    }
  });

  it('requires the SMTP host and port (PP1.14-S00b, D-592)', () => {
    expect(errorOf(omit(valid(), 'MAIL_SMTP_HOST')).message).toContain('MAIL_SMTP_HOST — missing');
    expect(errorOf(omit(valid(), 'MAIL_SMTP_PORT')).message).toContain('MAIL_SMTP_PORT — missing');
  });

  describe('production requirements (PP1.14-S00b, D-592; D-661)', () => {
    it('requires SIGN_UP_OPEN to be set in production only (R1c-F2)', () => {
      expect(errorOf(omit(hosted('production'), 'SIGN_UP_OPEN')).message).toContain(
        'SIGN_UP_OPEN — missing',
      );
      expect(loadConfig(hosted('production')).SIGN_UP_OPEN).toBe(false);
      expect(loadConfig(omit(hosted('staging'), 'SIGN_UP_OPEN')).SIGN_UP_OPEN).toBe(true);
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
        MAIL_SMTP_HOST: 'mail.example.com',
        MAIL_SMTP_PORT: '465',
        MAIL_SMTP_USER: 'no-reply@example.com',
        MAIL_SMTP_PASS: PASS,
      };

      it('accepts implicit TLS on 465 (set or by default) and STARTTLS, with a login', () => {
        expect(loadConfig({ ...hosted('production'), ...smtp }).MAIL_SMTP_PORT).toBe(465);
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
        const message = errorOf(
          omit({ ...hosted('production'), ...smtp }, 'MAIL_SMTP_USER', 'MAIL_SMTP_PASS'),
        ).message;
        expect(message).toContain('MAIL_SMTP_USER — missing (expected the mailbox login');
        expect(message).toContain('MAIL_SMTP_PASS — missing (expected the mailbox login');
      });

      it('keeps the TLS and login rules to production', () => {
        const local = { ...smtp, MAIL_SMTP_TLS: 'off', MAIL_SMTP_USER: undefined };
        expect(loadConfig({ ...hosted('staging'), ...local }).MAIL_SMTP_TLS).toBe('off');
        expect(loadConfig(valid()).MAIL_SMTP_TLS).toBeUndefined();
      });

      it('caps the hourly limit at 150 in production; 120 hosted and 10,000 locally by default', () => {
        expect(
          errorOf({ ...hosted('production'), ...smtp, MAIL_HOURLY_LIMIT: '151' }).message,
        ).toContain('MAIL_HOURLY_LIMIT — invalid (expected at most 150 in production)');
        expect(loadConfig({ ...hosted('production'), ...smtp }).MAIL_HOURLY_LIMIT).toBe(120);
        expect(loadConfig(hosted('staging')).MAIL_HOURLY_LIMIT).toBe(120);
        expect(loadConfig(valid()).MAIL_HOURLY_LIMIT).toBe(10_000);
        expect(loadConfig({ ...valid(), MAIL_HOURLY_LIMIT: '30' }).MAIL_HOURLY_LIMIT).toBe(30);
        expect(errorOf({ ...valid(), MAIL_HOURLY_LIMIT: '0' }).message).toContain(
          'MAIL_HOURLY_LIMIT — invalid',
        );
      });
    });
  });

  it('requires PSEUDONYM_SECRET (32+ characters when hosted; PP1.12-S01, D-517)', () => {
    expect(() => loadConfig(omit(valid(), 'PSEUDONYM_SECRET'))).toThrow(
      'PSEUDONYM_SECRET — missing',
    );
    expect(() => loadConfig({ ...hosted('staging'), PSEUDONYM_SECRET: 'short' })).toThrow(
      'PSEUDONYM_SECRET — invalid (expected at least 32 characters in staging)',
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
    expect(() => loadConfig({ ...hosted('staging'), IP_HASH_SALT: 'short' })).toThrow(
      'IP_HASH_SALT — invalid (expected at least 32 characters in staging)',
    );
  });

  it('requires RATE_LIMIT_PEPPER (32+ characters when hosted) and parses RATE_LIMIT_OVERRIDES', () => {
    expect(() => loadConfig(omit(valid(), 'RATE_LIMIT_PEPPER'))).toThrow('RATE_LIMIT_PEPPER');
    expect(() => loadConfig({ ...hosted('staging'), RATE_LIMIT_PEPPER: 'short' })).toThrow(
      'RATE_LIMIT_PEPPER — invalid (expected at least 32 characters in staging)',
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

  it('resolves APP_VERSION from APP_VERSION, then "dev"', () => {
    expect(loadConfig({ ...valid(), APP_VERSION: '1.2.3' }).APP_VERSION).toBe('1.2.3');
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
    it.each(['staging', 'production'])('%s requires https origins', (appEnv) => {
      const message = errorOf({ ...hosted(appEnv), APP_ORIGIN: 'http://app.example.com' }).message;
      expect(message).toContain('APP_ORIGIN');
    });

    it.each(['staging', 'production'])('%s requires a 32+ char SESSION_SECRET', (appEnv) => {
      const message = errorOf({ ...hosted(appEnv), SESSION_SECRET: 'short-secret' }).message;
      expect(message).toContain('SESSION_SECRET');
      expect(message).not.toContain('short-secret');
    });

    it.each(['staging', 'production'])('%s accepts real-looking values', (appEnv) => {
      expect(loadConfig(hosted(appEnv)).APP_ENV).toBe(appEnv);
    });
  });

  describe('local values refused in staging and production (D-151)', () => {
    const cases: [string, Record<string, string>][] = [
      ['STORAGE_URL_SECRET', { STORAGE_URL_SECRET: 'change-me-files-link-secret-0123456' }],
      ['DATABASE_URL', { DATABASE_URL: 'postgresql://ayoungvest:ayoungvest@db.internal:5432/x' }],
      ['SESSION_SECRET', { SESSION_SECRET: 'change-me-change-me-change-me-change-me' }],
    ];
    for (const appEnv of ['staging', 'production']) {
      it.each(cases)(`${appEnv} refuses a local value in %s`, (name, override) => {
        const message = errorOf({ ...hosted(appEnv), ...override }).message;
        expect(message).toContain(name);
        for (const value of Object.values(override)) expect(message).not.toContain(value);
      });
    }

    it('development and test accept the local values', () => {
      expect(loadConfig(valid()).STORAGE_URL_SECRET).toBe('change-me-files-link-secret');
      expect(loadConfig({ ...valid(), APP_ENV: 'test' }).SESSION_SECRET).toBe('change-me');
    });
  });

  it('never prints any value, not even partially, in error output (D-163)', () => {
    // Unique, random-looking values so any leaked fragment is detectable.
    const leaky = {
      SESSION_SECRET: 'Qz7Wv', // too short for production
      MAIL_SMTP_PASS: 'ayoungvest-local-secret', // refused local value
      DATABASE_URL: 'postgresql://ayoungvest:ayoungvest@Kx3Pm9.internal:5432/Hj4Lt8', // local password
      PORT: 'Rb6Nc2', // not an integer
      MAIL_SMTP_TLS: 'Vf8Gd1', // not an allowed value
      APP_ORIGIN: 'http://Mw2Xs5.example', // not https
      SENTRY_DSN: 'Tg9Ya4', // not a URL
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
  it('leaves the pool at the driver default unless DATABASE_POOL_SIZE is set (Y11)', () => {
    expect(loadConfig(hosted('staging')).DATABASE_POOL_SIZE).toBeUndefined();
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
});
