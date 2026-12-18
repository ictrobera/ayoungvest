import { randomBytes } from 'node:crypto';

// Preview mode (PM0.2-S12, D-189, D-190). Render PR previews copy every env var of the live
// service, including its database and secrets, and set IS_PULL_REQUEST=true. In that case every
// live credential is replaced before validation, so a preview can never touch live data, send
// real email, use live storage or produce anything valid on the live service.

const P = 'preview-placeholder';

export const isPreviewInstance = (source: Record<string, string | undefined>): boolean =>
  source.IS_PULL_REQUEST === 'true';

/** True for an obvious placeholder value or a URL on the reserved `.invalid` domain. */
export function isPlaceholderValue(value: string): boolean {
  if (value.includes(P)) return true;
  try {
    return new URL(value).hostname.endsWith('.invalid');
  } catch {
    return false;
  }
}

const secret = () => randomBytes(32).toString('hex'); // never logged

export function previewSource(
  source: Record<string, string | undefined>,
): Record<string, string | undefined> {
  return {
    ...source,
    APP_ENV: 'preview',
    DATABASE_URL: `postgresql://${P}:${P}@${P}.invalid:5432/${P}?sslmode=verify-full`,
    DATABASE_URL_TEST: undefined,
    // Placeholder S3, so a preview never writes to the live account's disk either (PP1.14-Y1).
    STORAGE_DRIVER: 's3',
    STORAGE_DIR: undefined,
    STORAGE_URL_SECRET: undefined,
    S3_ENDPOINT: `https://${P}.invalid`,
    S3_REGION: P,
    S3_ACCESS_KEY_ID: P,
    S3_SECRET_ACCESS_KEY: P,
    S3_BUCKET_PUBLIC: P,
    S3_BUCKET_PRIVATE: P,
    S3_FORCE_PATH_STYLE: source.S3_FORCE_PATH_STYLE ?? 'true',
    S3_PUBLIC_BASE_URL: `https://${P}.invalid/public`,
    MAIL_PROVIDER: 'smtp',
    MAIL_SMTP_HOST: `${P}.invalid`,
    MAIL_SMTP_PORT: '1025',
    MAIL_SMTP_USER: undefined,
    MAIL_SMTP_PASS: undefined,
    MAIL_SMTP_TLS: undefined,
    RESEND_API_KEY: undefined,
    MAIL_FROM: `AyoungVest Preview <no-reply@${P}.invalid>`,
    SENTRY_DSN: undefined,
    SESSION_SECRET: secret(),
    RATE_LIMIT_PEPPER: secret(),
    IP_HASH_SALT: secret(),
    PSEUDONYM_SECRET: secret(),
    // A preview never trusts the live web relay's visitor-IP header (D-416).
    WEB_PROXY_SECRETS: undefined,
    // No data services, so no job ticks in the preview API.
    JOB_TICK: 'off',
  };
}
