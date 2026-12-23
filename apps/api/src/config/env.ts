import { isAbsolute } from 'node:path';

import { AUTO_HIDE_TARGET_TYPES, type ReportTargetType } from '@ayoungvest/shared';
import { z } from 'zod';

import { isPreviewInstance, previewSource } from './preview.js';

// Configuration is read once and validated at boot (PM0.2-S01; C-2, SEC-02; D-151, D-161–D-163).
// Error messages name each variable and its expected format but never echo any value.

const APP_ENVS = ['development', 'test', 'preview', 'staging', 'production'] as const;
const HOSTED = new Set(['preview', 'staging', 'production']);

/** True for a mysql:// URL whose host is this machine (null when it doesn't parse). */
function isLocalMysql(url: string): boolean | null {
  try {
    const u = new URL(url);
    return ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  } catch {
    return null;
  }
}

/**
 * True for a postgresql:// URL that reaches a server on this machine: a Unix socket (`?host=/…`,
 * or an encoded `/…` host) or localhost (PP1.14-Y8, D-678: Yegara's Web Apps give
 * the container the socket folder). Null when it doesn't parse.
 */
export function isLocalPostgres(url: string): boolean | null {
  try {
    const u = new URL(url);
    if (u.searchParams.get('host')?.startsWith('/')) return true;
    const host = decodeURIComponent(u.hostname);
    return (
      host === '' || host.startsWith('/') || ['localhost', '127.0.0.1', '[::1]'].includes(host)
    );
  } catch {
    return null;
  }
}

/** The `sslmode` of a database URL, or null (also for a URL that doesn't parse). */
function sslModeOf(url: string): string | null {
  try {
    return new URL(url).searchParams.get('sslmode');
  } catch {
    return null;
  }
}
const STRICT = new Set(['staging', 'production']);
// Local Docker values and obvious placeholders: refused in staging and production (D-151, D-161).
const LOCAL_VALUES = ['ayoungvest-local', 'change-me', 'preview-placeholder'];
const LOCAL_DB_PASSWORD = 'ayoungvest';

const urlWith = (...protocols: string[]) =>
  z.string().refine((value) => {
    try {
      return protocols.includes(new URL(value).protocol);
    } catch {
      return false;
    }
  });
const text = z.string().min(1);
const port = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(65535));
const days = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(3650));
const count = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(1000));
const bounded = (min: number, max: number) =>
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max));
// At least 3 reports, so one report can never hide someone's content (D-448).
const AUTO_HIDE_MIN = 3;
const autoHideThresholds = z
  .string()
  .default('')
  .transform((value, ctx) => {
    const result: Partial<Record<ReportTargetType, number>> = {};
    for (const part of value
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)) {
      const [type, n] = part.split('=');
      const threshold = Number(n);
      const ok = AUTO_HIDE_TARGET_TYPES.includes(type as ReportTargetType);
      if (
        !ok ||
        !/^\d+$/.test(n ?? '') ||
        threshold < AUTO_HIDE_MIN ||
        threshold > 1000 ||
        type! in result
      ) {
        ctx.addIssue({ code: 'custom', message: part });
        return z.NEVER;
      }
      result[type as ReportTargetType] = threshold;
    }
    return Object.freeze(result);
  });
const boolFromString = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  APP_ENV: z.enum(APP_ENVS).default('development'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  // The API's log file (PP1.14-Y10, D-683): LiteSpeed's Node runner on Yegara keeps only stderr,
  // so without it the request log is lost. Unset: stdout (Render, locally). Moved aside at
  // LOG_FILE_MAX_MB, one old file kept.
  LOG_FILE: z
    .string()
    .refine((value) => isAbsolute(value))
    .optional(),
  LOG_FILE_MAX_MB: bounded(1, 100).default(10),
  // PostgreSQL, or MySQL for Yegara (PP1.14-Y2, D-648), side by side until Y7.
  DATABASE_URL: urlWith('postgresql:', 'postgres:', 'mysql:'),
  DATABASE_URL_TEST: urlWith('postgresql:', 'postgres:', 'mysql:').optional(),
  // Where uploaded files live (PP1.14-Y1, D-646): `s3` an S3-compatible bucket (RustFS locally,
  // R2 when hosted); `disk` a folder on the server's disk (Yegara shared hosting), served by the API.
  STORAGE_DRIVER: z.enum(['s3', 'disk']).default('s3'),
  // Required for STORAGE_DRIVER=disk: an absolute folder outside the web root, and the secret that
  // signs the expiring links to private files.
  STORAGE_DIR: z
    .string()
    .refine((value) => isAbsolute(value))
    .optional(),
  STORAGE_URL_SECRET: text.optional(),
  // The web app's built files when the API shares its domain (Yegara, PP1.14-Y5, D-666): the
  // folder served as the site (public_html). Set: the API serves the link-preview pages from its
  // index.html, and answers the site's own paths (robots.txt, sitemaps, previews) too.
  WEB_DIST_DIR: z
    .string()
    .refine((value) => isAbsolute(value))
    .optional(),
  // The API also serves the site's files from WEB_DIST_DIR (PP1.14-Y8, D-677): cPanel's Web Apps
  // run it in a container with nothing in front that reads public_html/.htaccess. Off on LiteSpeed.
  WEB_SERVE_FILES: boolFromString.default(false),
  // Required for STORAGE_DRIVER=s3 (checked in loadConfig).
  S3_ENDPOINT: urlWith('http:', 'https:').optional(),
  S3_REGION: text.optional(),
  S3_ACCESS_KEY_ID: text.optional(),
  S3_SECRET_ACCESS_KEY: text.optional(),
  S3_BUCKET_PUBLIC: text.optional(),
  S3_BUCKET_PRIVATE: text.optional(),
  S3_FORCE_PATH_STYLE: boolFromString.optional(),
  // Base URL of the public bucket (PM0.2-S09): R2's public domain differs from its API endpoint.
  S3_PUBLIC_BASE_URL: urlWith('http:', 'https:')
    .transform((url) => url.replace(/\/+$/, ''))
    .optional(),
  MAIL_PROVIDER: z.enum(['smtp', 'resend']),
  // Required only for MAIL_PROVIDER=smtp (PP1.14-S00b, D-592): Resend doesn't use them.
  MAIL_SMTP_HOST: text.optional(),
  MAIL_SMTP_PORT: port.optional(),
  MAIL_FROM: text,
  MAIL_SMTP_USER: text.optional(),
  MAIL_SMTP_PASS: text.optional(),
  // How the SMTP connection is encrypted (PP1.14-Y4, D-661): `implicit` TLS (465), `starttls`
  // (587, refused if the server doesn't offer it), or `off` (Mailpit). Unset: implicit on 465.
  // The certificate is always checked when TLS is used.
  MAIL_SMTP_TLS: z.enum(['implicit', 'starttls', 'off']).optional(),
  // Emails sent in any 60 minutes, by all processes together (D-662); Yegara allows 150. Unset:
  // 120 in hosted environments, 10,000 locally and in tests (the suites send hundreds an hour).
  MAIL_HOURLY_LIMIT: bounded(1, 10_000).optional(),
  // Server-side only (C-2, SEC-02); required when MAIL_PROVIDER=resend (PM0.2-S10).
  RESEND_API_KEY: text.optional(),
  // A trailing slash would never match a browser Origin header (PM0.2-S04).
  APP_ORIGIN: urlWith('http:', 'https:').transform((origin) => origin.replace(/\/+$/, '')),
  API_ORIGIN: urlWith('http:', 'https:'),
  PORT: port,
  // Number of proxies in front of the API, 0 locally (PM0.2-S04): Render's load balancer (1; the
  // Pages relay is handled by WEB_PROXY_SECRETS), or LiteSpeed on Yegara (1, D-667).
  TRUST_PROXY: z.string().regex(/^\d+$/).transform(Number).default(0),
  // The web app's /api relay (Cloudflare Pages Function, D-196, D-416): it sends one of these
  // secrets with the visitor's IP. Comma-separated, so a new one can be added before the old one
  // goes (rotation). Empty: the relay's IP header is never trusted.
  WEB_PROXY_SECRETS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.string().min(32))),
  // How long notifications are kept (PP1.4-S01, D-e, PRIV-01); moderation notices longer.
  NOTIFICATIONS_RETENTION_DAYS: days.default(90),
  MODERATION_NOTICE_RETENTION_DAYS: days.default(365),
  // How long a deleted project can be restored before the nightly purge (PP1.6-S06, D-i).
  PROJECT_RESTORE_DAYS: days.default(30),
  // How long "Mark all as read" can be undone (PP1.4-S02, A-4).
  NOTIFICATIONS_UNDO_SECONDS: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(60))
    .default(10),
  // Connection requests (PP1.5-S02, NET-03, your P1.5 decisions).
  CONNECTION_PENDING_LIMIT: count.default(50),
  CONNECTION_DAILY_LIMIT: count.default(20),
  CONNECTION_DAILY_WINDOW_HOURS: count.default(24),
  CONNECTION_REQUEST_EXPIRY_DAYS: days.default(30),
  CONNECTION_DECLINE_COOLDOWN_DAYS: days.default(90),
  // Posts, updates and comments (PP1.8-S01, NET-07): mention caps and how long old versions and
  // removed content are kept.
  MENTIONS_PER_ITEM: count.default(10),
  MENTIONS_PER_DAY: count.default(50),
  CONTENT_REVISION_RETENTION_DAYS: days.default(90),
  REMOVED_CONTENT_HOLD_DAYS: days.default(30),
  // Search (PP1.9-S02, your decisions D-e, D-i): accounts this young use the stricter search limits;
  // search abuse records are kept this long.
  SEARCH_NEW_ACCOUNT_DAYS: days.default(7),
  SEARCH_ABUSE_RETENTION_DAYS: days.default(90),
  // Email-invite attempts (PP1.9-S05, A-4): kept this long, with hashed emails only.
  EMAIL_INVITE_LOG_RETENTION_DAYS: days.default(90),
  // Opportunity Hub (PP1.10-S03b, D-422): when true, a curator can't verify a listing they
  // created or last edited.
  REQUIRE_SECOND_CURATOR: boolFromString.default(false),
  // Moderation (PP1.11-S01a, your P1.11 decisions D-b, D-e, D-g, D-i; D-447).
  REPORTS_PER_USER_PER_DAY: count.default(10),
  URGENT_REVIEW_TARGET_HOURS: count.default(24),
  APPEAL_WINDOW_DAYS: days.default(30),
  APPEAL_REVIEW_TARGET_DAYS: days.default(7),
  APPEAL_TOKEN_TTL_DAYS: days.default(30),
  WARNING_WINDOW_MONTHS: bounded(1, 120).default(12),
  WARNING_SUGGEST_THRESHOLD: bounded(1, 100).default(3),
  MY_REPORTS_RETENTION_DAYS: days.default(90),
  // Reports that hide content automatically, per type ("post=5,comment=3"). Empty: off for every
  // type. Opportunities keep their own rules below (D-447 answer 4).
  AUTO_HIDE_THRESHOLDS: autoHideThresholds,
  // The opportunity report rules (P1.10, D-447 answer 3): distinct reporters for "Under review",
  // and how old a reporter's account must be for an instant hide. Changes are audited at start.
  OPP_UNDER_REVIEW_REPORTERS: bounded(2, 10).default(3),
  OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS: bounded(1, 30).default(7),
  IP_BLOCK_DEFAULT_HOURS: count.default(24),
  /** The longest search IP block and account search restriction (S05c, D-489). */
  IP_BLOCK_MAX_HOURS: bounded(1, 8760).default(720),
  SEARCH_RESTRICTION_MAX_DAYS: bounded(1, 365).default(90),
  // Report abuse (PP1.11-S03b, D-469): this many reports rejected as abusive within the window add
  // one entry to the abuse list for admins (A-4); nothing is restricted automatically.
  REPORT_ABUSE_THRESHOLD: count.default(3),
  REPORT_ABUSE_WINDOW_DAYS: days.default(90),
  /** The longest suspension (D-484); longer means a ban. */
  SUSPENSION_MAX_DAYS: days.default(365),
  // Project teams (PP1.7-S01, your P1.7 decisions D-b, D-c, D-e, D-h).
  TEAM_CAP: count.default(50),
  JOIN_REQUEST_EXPIRY_DAYS: days.default(30),
  INVITATION_EXPIRY_DAYS: days.default(30),
  JOIN_DECLINE_COOLDOWN_DAYS: days.default(30),
  JOIN_EXPIRY_REMINDER_DAYS: days.default(3),
  OWNERSHIP_OFFER_EXPIRY_DAYS: days.default(14),
  TEAM_HISTORY_RETENTION_DAYS: days.default(90),
  // Whether the API takes new accounts (PP1.14-Y10, D-683): false on the live site until legal v1
  // (A3), where the web's production build already shows "Coming soon" for sign-up (D-229).
  SIGN_UP_OPEN: boolFromString.default(true),
  SESSION_SECRET: text,
  SESSION_COOKIE_NAME: text,
  // HMAC pepper for rate-limit keys (D-169): its own secret, rotatable (old counters just expire).
  RATE_LIMIT_PEPPER: text,
  // HMAC salt for session IP hashes (PP1.1-S03, PRIV-01): raw IPs are never stored.
  IP_HASH_SALT: text,
  // HMAC secret for the stable pseudonymous ID of a deleted person (PP1.12-S01, A-3, D-517).
  PSEUDONYM_SECRET: text,
  // Account deletion, export, data-subject requests and retention (PP1.12-S01; D-f, D-g, D-h).
  DELETION_GRACE_DAYS: bounded(1, 23).default(7),
  DELETION_REMINDER_HOURS: bounded(1, 552).default(48),
  EXPORT_COOLDOWN_HOURS: bounded(1, 720).default(24),
  EXPORT_LINK_TTL_DAYS: bounded(1, 30).default(7),
  DSR_DUE_DAYS: bounded(1, 90).default(30),
  // Metrics (PP1.13-S01a, D-559): the zone days and weeks are counted in, and the activation window.
  REPORTING_TZ: z
    .string()
    .default('Africa/Addis_Ababa')
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }),
  ACTIVATION_WINDOW_DAYS: bounded(1, 90).default(14),
  RETENTION_AUTH_TOKEN_DAYS: days.default(30),
  RETENTION_OUTBOX_DAYS: days.default(30),
  RETENTION_DELETED_CONTENT_DAYS: days.default(30),
  RETENTION_CLOSED_OPPORTUNITY_DAYS: days.default(1095),
  RETENTION_REVIEW_DAYS: days.default(1095),
  // Optional JSON overrides of the rate-limit policy table (D-188); checked per policy at startup.
  RATE_LIMIT_OVERRIDES: z
    .string()
    .transform((value, ctx) => {
      try {
        const parsed: unknown = JSON.parse(value);
        if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // fall through
      }
      ctx.addIssue({ code: 'custom', message: 'not a JSON object' });
      return z.NEVER;
    })
    .optional(),
  // `off`: no error tracking on purpose, accepted in production until the Sentry account exists
  // (PP1.14-Y10, D-683); the API warns at every start. Read as unset.
  SENTRY_DSN: z
    .union([z.literal('off'), urlWith('https:', 'http:')])
    .transform((value) => (value === 'off' ? undefined : value))
    .optional(),
  // How background jobs run (PP1.14-H1, D-618): `timer` = the API ticks every minute and after
  // requests that queued work (a host that keeps the process up, like Render); `cron` = after
  // requests only, with `npm run tick` from cron every 5 minutes (Yegara shared hosting); `off` =
  // never (a preview with no data services).
  JOB_TICK: z.enum(['timer', 'cron', 'off']).default('timer'),
  // Minutes between the cron ticks (PP1.14-Y6, D-670): 5 by default; if Yegara's cron allows
  // less often, set the same number as the cron line. A tick runs for up to a minute less.
  CRON_TICK_MINUTES: bounded(1, 60).default(5),
  // Database connections this process may open on MySQL (PP1.14-Y6, D-670); Yegara allows 20
  // for the account. Unset: 3 in hosted environments (2 for a cron tick), else the URL's
  // connection_limit or the driver's 10.
  DATABASE_POOL_SIZE: bounded(1, 20).optional(),
  // The MySQL audit triggers (D-651, D-669): `on` when Yegara's binary log allows them (the
  // release creates them after the migrations), `off` when it doesn't (the hash chain check then
  // shows any change).
  MYSQL_AUDIT_TRIGGERS: z.enum(['on', 'off']).default('on'),
});

type Name = keyof typeof schema.shape;

const S3_STORAGE_VARS = [
  'S3_ENDPOINT',
  'S3_REGION',
  'S3_ACCESS_KEY_ID',
  'S3_SECRET_ACCESS_KEY',
  'S3_BUCKET_PUBLIC',
  'S3_BUCKET_PRIVATE',
  'S3_FORCE_PATH_STYLE',
  'S3_PUBLIC_BASE_URL',
] as const satisfies readonly Name[];
const DISK_STORAGE_VARS = ['STORAGE_DIR', 'STORAGE_URL_SECRET'] as const satisfies readonly Name[];

const EXPECTED: Record<Name, string> = {
  APP_ENV: 'one of development, test, preview, staging, production',
  NODE_ENV: 'one of development, test, production',
  LOG_LEVEL: 'one of fatal, error, warn, info, debug, trace, silent',
  LOG_FILE: 'an absolute file path, or empty for stdout',
  LOG_FILE_MAX_MB: 'a whole number of megabytes from 1 to 100',
  DATABASE_URL:
    'a postgresql:// URL (with sslmode=verify-full in hosted environments) or a mysql:// URL (on localhost in hosted environments)',
  DATABASE_URL_TEST: 'a postgresql:// or mysql:// URL (required in test)',
  STORAGE_DRIVER: 's3 or disk',
  STORAGE_DIR: 'an absolute folder path (required when STORAGE_DRIVER=disk)',
  WEB_DIST_DIR: "an absolute folder path (the web app's built files)",
  WEB_SERVE_FILES: 'true or false (set WEB_DIST_DIR with it)',
  STORAGE_URL_SECRET:
    'a non-empty secret (required when STORAGE_DRIVER=disk; at least 32 characters in hosted environments)',
  S3_ENDPOINT: 'an http(s):// URL (required when STORAGE_DRIVER=s3)',
  S3_REGION: 'a non-empty region name (required when STORAGE_DRIVER=s3)',
  S3_ACCESS_KEY_ID: 'a non-empty access key id (required when STORAGE_DRIVER=s3)',
  S3_SECRET_ACCESS_KEY: 'a non-empty secret (required when STORAGE_DRIVER=s3)',
  S3_BUCKET_PUBLIC: 'a non-empty bucket name (required when STORAGE_DRIVER=s3)',
  S3_BUCKET_PRIVATE: 'a non-empty bucket name (required when STORAGE_DRIVER=s3)',
  S3_FORCE_PATH_STYLE: 'true, false, 1 or 0 (required when STORAGE_DRIVER=s3)',
  S3_PUBLIC_BASE_URL:
    'an http(s):// URL of the public bucket (required when STORAGE_DRIVER=s3; https:// in hosted environments)',
  MAIL_PROVIDER: 'smtp or resend',
  MAIL_SMTP_HOST: 'a non-empty host name (required when MAIL_PROVIDER=smtp)',
  MAIL_SMTP_PORT: 'an integer port 1-65535 (required when MAIL_PROVIDER=smtp)',
  MAIL_FROM: 'a non-empty sender, e.g. "Name <address>"',
  MAIL_SMTP_USER: 'a non-empty SMTP user name, or empty for no authentication',
  MAIL_SMTP_PASS: 'a non-empty SMTP password, or empty',
  MAIL_SMTP_TLS: 'implicit, starttls or off',
  MAIL_HOURLY_LIMIT: 'a whole number of emails from 1 to 10000 (at most 150 in production)',
  RESEND_API_KEY: 'a Resend API key (required when MAIL_PROVIDER=resend)',
  APP_ORIGIN: 'an http(s):// origin (https:// in hosted environments)',
  API_ORIGIN: 'an http(s):// origin (https:// in hosted environments)',
  PORT: 'an integer port 1-65535',
  TRUST_PROXY: 'a whole number of proxy hops (0 or more)',
  WEB_PROXY_SECRETS: 'empty, or comma-separated secrets of at least 32 characters each',
  NOTIFICATIONS_RETENTION_DAYS: 'a whole number of days from 1 to 3650',
  MODERATION_NOTICE_RETENTION_DAYS: 'a whole number of days from 1 to 3650',
  PROJECT_RESTORE_DAYS: 'a whole number of days from 1 to 3650',
  NOTIFICATIONS_UNDO_SECONDS: 'a whole number of seconds from 1 to 60',
  CONNECTION_PENDING_LIMIT: 'a whole number from 1 to 1000',
  CONNECTION_DAILY_LIMIT: 'a whole number from 1 to 1000',
  CONNECTION_DAILY_WINDOW_HOURS: 'a whole number of hours from 1 to 1000',
  CONNECTION_REQUEST_EXPIRY_DAYS: 'a whole number of days from 1 to 3650',
  CONNECTION_DECLINE_COOLDOWN_DAYS: 'a whole number of days from 1 to 3650',
  MENTIONS_PER_ITEM: 'a whole number from 1 to 1000',
  MENTIONS_PER_DAY: 'a whole number from 1 to 1000',
  CONTENT_REVISION_RETENTION_DAYS: 'a whole number of days from 1 to 3650',
  SEARCH_NEW_ACCOUNT_DAYS: 'a whole number of days from 1 to 3650',
  SEARCH_ABUSE_RETENTION_DAYS: 'a whole number of days from 1 to 3650',
  EMAIL_INVITE_LOG_RETENTION_DAYS: 'a whole number of days from 1 to 3650',
  REQUIRE_SECOND_CURATOR: 'true, false, 1 or 0',
  REPORTS_PER_USER_PER_DAY: 'a whole number from 1 to 1000',
  URGENT_REVIEW_TARGET_HOURS: 'a whole number of hours from 1 to 1000',
  APPEAL_WINDOW_DAYS: 'a whole number of days from 1 to 3650',
  APPEAL_REVIEW_TARGET_DAYS: 'a whole number of days from 1 to 3650',
  APPEAL_TOKEN_TTL_DAYS: 'a whole number of days from 1 to 3650',
  WARNING_WINDOW_MONTHS: 'a whole number of months from 1 to 120',
  WARNING_SUGGEST_THRESHOLD: 'a whole number from 1 to 100',
  MY_REPORTS_RETENTION_DAYS: 'a whole number of days from 1 to 3650',
  AUTO_HIDE_THRESHOLDS:
    'empty, or type=count pairs, each count 3-1000, e.g. post=5,comment=3 (not opportunity)',
  OPP_UNDER_REVIEW_REPORTERS: 'a whole number of reporters from 2 to 10',
  OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS: 'a whole number of days from 1 to 30',
  IP_BLOCK_DEFAULT_HOURS: 'a whole number of hours from 1 to 1000',
  IP_BLOCK_MAX_HOURS: 'a whole number of hours from 1 to 8760',
  SEARCH_RESTRICTION_MAX_DAYS: 'a whole number of days from 1 to 365',
  REPORT_ABUSE_THRESHOLD: 'a whole number from 1 to 1000',
  REPORT_ABUSE_WINDOW_DAYS: 'a whole number of days from 1 to 3650',
  SUSPENSION_MAX_DAYS: 'a whole number of days from 1 to 3650',
  REMOVED_CONTENT_HOLD_DAYS: 'a whole number of days from 1 to 3650',
  TEAM_CAP: 'a whole number from 1 to 1000',
  JOIN_REQUEST_EXPIRY_DAYS: 'a whole number of days from 1 to 3650',
  INVITATION_EXPIRY_DAYS: 'a whole number of days from 1 to 3650',
  JOIN_DECLINE_COOLDOWN_DAYS: 'a whole number of days from 1 to 3650',
  JOIN_EXPIRY_REMINDER_DAYS: 'a whole number of days from 1 to 3650',
  OWNERSHIP_OFFER_EXPIRY_DAYS: 'a whole number of days from 1 to 3650',
  TEAM_HISTORY_RETENTION_DAYS: 'a whole number of days from 1 to 3650',
  SIGN_UP_OPEN: 'true, false, 1 or 0',
  SESSION_SECRET: 'a non-empty secret (at least 32 characters in hosted environments)',
  SESSION_COOKIE_NAME: 'a non-empty cookie name',
  RATE_LIMIT_PEPPER: 'a non-empty secret (at least 32 characters in hosted environments)',
  IP_HASH_SALT: 'a non-empty secret (at least 32 characters in hosted environments)',
  PSEUDONYM_SECRET: 'a non-empty secret (at least 32 characters in hosted environments)',
  DELETION_GRACE_DAYS: 'a whole number of days from 1 to 23 (the purge stays within 30 days)',
  DELETION_REMINDER_HOURS: 'a whole number of hours from 1 to 552',
  EXPORT_COOLDOWN_HOURS: 'a whole number of hours from 1 to 720',
  EXPORT_LINK_TTL_DAYS: 'a whole number of days from 1 to 30',
  DSR_DUE_DAYS: 'a whole number of days from 1 to 90',
  REPORTING_TZ: 'an IANA time zone, e.g. Africa/Addis_Ababa',
  ACTIVATION_WINDOW_DAYS: 'a whole number of days from 1 to 90',
  RETENTION_AUTH_TOKEN_DAYS: 'a whole number of days from 1 to 3650',
  RETENTION_OUTBOX_DAYS: 'a whole number of days from 1 to 3650',
  RETENTION_DELETED_CONTENT_DAYS: 'a whole number of days from 1 to 3650',
  RETENTION_CLOSED_OPPORTUNITY_DAYS: 'a whole number of days from 1 to 3650',
  RETENTION_REVIEW_DAYS: 'a whole number of days from 1 to 3650',
  RATE_LIMIT_OVERRIDES: 'a JSON object of policy name → rules, or empty',
  SENTRY_DSN:
    'an https:// DSN, or empty to disable (required in production: a DSN, or off until the account exists)',
  JOB_TICK: 'timer, cron or off',
  CRON_TICK_MINUTES: 'a whole number of minutes from 1 to 60',
  DATABASE_POOL_SIZE: 'a whole number from 1 to 20',
  MYSQL_AUDIT_TRIGGERS: 'on or off',
};

export type Config = Readonly<
  Omit<z.output<typeof schema>, 'MAIL_HOURLY_LIMIT'> & {
    MAIL_HOURLY_LIMIT: number;
    APP_VERSION: string;
    /** A Render PR preview: live credentials replaced (D-189). */
    PREVIEW_MODE: boolean;
  }
>;

export type SmtpTls = 'implicit' | 'starttls' | 'off';

/** The SMTP encryption in effect: as set, or implicit TLS on port 465 and none elsewhere. */
export function smtpTls(setting: SmtpTls | undefined, port: number | undefined): SmtpTls {
  return setting ?? (port === 465 ? 'implicit' : 'off');
}

export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

const isLocalValue = (name: Name, value: string): boolean => {
  if (LOCAL_VALUES.some((local) => value.includes(local))) return true;
  if (name === 'DATABASE_URL' || name === 'DATABASE_URL_TEST') {
    try {
      return decodeURIComponent(new URL(value).password) === LOCAL_DB_PASSWORD;
    } catch {
      return false;
    }
  }
  return false;
};

export function loadConfig(input: Record<string, string | undefined> = process.env): Config {
  const preview = isPreviewInstance(input);
  const source = preview ? previewSource(input) : input;
  const problems: string[] = [];
  const raw: Partial<Record<Name, string>> = {};

  for (const name of Object.keys(schema.shape) as Name[]) {
    const value = source[name];
    const present = value !== undefined && value !== '';
    if (present) raw[name] = value;
    const result = schema.shape[name].safeParse(present ? value : undefined);
    if (!result.success) {
      problems.push(`${name} — ${present ? 'invalid' : 'missing'} (expected ${EXPECTED[name]})`);
    }
  }

  const appEnv = (raw.APP_ENV ?? 'development') as (typeof APP_ENVS)[number];
  if ((appEnv === 'test' || raw.NODE_ENV === 'test') && !raw.DATABASE_URL_TEST) {
    if (!problems.some((p) => p.startsWith('DATABASE_URL_TEST'))) {
      problems.push(`DATABASE_URL_TEST — missing (expected ${EXPECTED.DATABASE_URL_TEST})`);
    }
  }
  const required = (names: readonly Name[]) => {
    for (const name of names) {
      if (!raw[name] && !problems.some((p) => p.startsWith(`${name} `))) {
        problems.push(`${name} — missing (expected ${EXPECTED[name]})`);
      }
    }
  };
  required(raw.STORAGE_DRIVER === 'disk' ? DISK_STORAGE_VARS : S3_STORAGE_VARS);
  if ((raw.WEB_SERVE_FILES === 'true' || raw.WEB_SERVE_FILES === '1') && !raw.WEB_DIST_DIR) {
    required(['WEB_DIST_DIR']);
  }
  if (raw.MAIL_PROVIDER === 'resend' && !raw.RESEND_API_KEY) {
    problems.push(`RESEND_API_KEY — missing (expected ${EXPECTED.RESEND_API_KEY})`);
  }
  if (raw.MAIL_PROVIDER === 'smtp') {
    for (const name of ['MAIL_SMTP_HOST', 'MAIL_SMTP_PORT'] as const) {
      if (!raw[name] && !problems.some((p) => p.startsWith(name))) {
        problems.push(`${name} — missing (expected ${EXPECTED[name]})`);
      }
    }
  }
  // Production can't run without a decision on error tracking (D-592; `off` is that decision
  // until the Sentry account exists, D-683), nor send mail through SMTP without TLS and a login
  // (D-661, replacing D-592's refusal of SMTP). Values are never echoed.
  if (appEnv === 'production') {
    if (!raw.SENTRY_DSN) {
      problems.push(
        `SENTRY_DSN — missing (expected an https:// DSN in production, or off until the account exists)`,
      );
    }
    if (raw.MAIL_PROVIDER === 'smtp') {
      const port = Number(raw.MAIL_SMTP_PORT);
      if (smtpTls(raw.MAIL_SMTP_TLS as SmtpTls | undefined, port) === 'off') {
        problems.push(
          `MAIL_SMTP_TLS — ${raw.MAIL_SMTP_TLS ? 'invalid' : 'missing'} (expected implicit or starttls in production)`,
        );
      }
      if (Number(raw.MAIL_HOURLY_LIMIT ?? 0) > 150) {
        problems.push(`MAIL_HOURLY_LIMIT — invalid (expected at most 150 in production)`);
      }
      for (const name of ['MAIL_SMTP_USER', 'MAIL_SMTP_PASS'] as const) {
        if (!raw[name]) {
          problems.push(`${name} — missing (expected the mailbox login in production)`);
        }
      }
    }
  }
  if (HOSTED.has(appEnv)) {
    for (const name of ['APP_ORIGIN', 'API_ORIGIN'] as const) {
      const value = raw[name];
      if (value && !value.startsWith('https://')) {
        problems.push(`${name} — invalid (expected an https:// origin in ${appEnv})`);
      }
    }
    if (raw.S3_PUBLIC_BASE_URL && !raw.S3_PUBLIC_BASE_URL.startsWith('https://')) {
      problems.push(`S3_PUBLIC_BASE_URL — invalid (expected an https:// URL in ${appEnv})`);
    }
    // PostgreSQL over TLS with its certificate checked (PP1.14-S03, D-596; D-400), unless it is on
    // this machine (Yegara, D-678). MySQL only on the same machine (Yegara: no remote database access, no TLS on localhost; D-653). Never
    // echoes the URL, which holds the password.
    if (raw.DATABASE_URL?.startsWith('mysql:')) {
      if (isLocalMysql(raw.DATABASE_URL) !== true) {
        problems.push(`DATABASE_URL — invalid (expected a mysql:// URL on localhost in ${appEnv})`);
      }
    } else if (
      raw.DATABASE_URL &&
      isLocalPostgres(raw.DATABASE_URL) !== true &&
      sslModeOf(raw.DATABASE_URL) !== 'verify-full'
    ) {
      // A local socket or localhost never leaves the machine, so it needs no TLS (D-678).
      problems.push(
        `DATABASE_URL — invalid (expected sslmode=verify-full, or a server on this machine, in ${appEnv})`,
      );
    }
    if (raw.RATE_LIMIT_PEPPER && raw.RATE_LIMIT_PEPPER.length < 32) {
      problems.push(`RATE_LIMIT_PEPPER — invalid (expected at least 32 characters in ${appEnv})`);
    }
    if (raw.SESSION_SECRET && raw.SESSION_SECRET.length < 32) {
      problems.push(`SESSION_SECRET — invalid (expected at least 32 characters in ${appEnv})`);
    }
    if (raw.IP_HASH_SALT && raw.IP_HASH_SALT.length < 32) {
      problems.push(`IP_HASH_SALT — invalid (expected at least 32 characters in ${appEnv})`);
    }
    if (raw.STORAGE_URL_SECRET && raw.STORAGE_URL_SECRET.length < 32) {
      problems.push(`STORAGE_URL_SECRET — invalid (expected at least 32 characters in ${appEnv})`);
    }
    if (raw.PSEUDONYM_SECRET && raw.PSEUDONYM_SECRET.length < 32) {
      problems.push(`PSEUDONYM_SECRET — invalid (expected at least 32 characters in ${appEnv})`);
    }
  }
  if (STRICT.has(appEnv)) {
    for (const [name, value] of Object.entries(raw) as [Name, string][]) {
      if (isLocalValue(name, value)) {
        problems.push(
          `${name} — refused (local Docker or placeholder values are not allowed in ${appEnv}; set a real value)`,
        );
      }
    }
  }

  if (problems.length > 0) throw new ConfigError(problems);

  const parsed = schema.parse(raw);
  const APP_VERSION = source.APP_VERSION || source.RENDER_GIT_COMMIT || 'dev';
  const MAIL_HOURLY_LIMIT = parsed.MAIL_HOURLY_LIMIT ?? (HOSTED.has(appEnv) ? 120 : 10_000);
  const DATABASE_POOL_SIZE = parsed.DATABASE_POOL_SIZE ?? (HOSTED.has(appEnv) ? 3 : undefined);
  return Object.freeze({
    ...parsed,
    MAIL_HOURLY_LIMIT,
    DATABASE_POOL_SIZE,
    APP_VERSION,
    PREVIEW_MODE: preview,
  });
}
