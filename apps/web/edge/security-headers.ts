// The web app's security headers (PP1.14-S02, SEC-04, D-595), defined once and sent four ways:
// - the Vite build writes them into `dist/_headers` for the static files on Cloudflare Pages, and
//   into `dist/.htaccess` and `dist/web-headers.json` for LiteSpeed and the API on Yegara (Y5);
// - `functions/_middleware.ts` adds them to Function responses (Cloudflare doesn't apply `_headers`
//   to those, e.g. the link-preview pages), except the `/api/*` relay, which carries the API's own;
// - `vite preview` sends them with the policy enforced, so every browser test runs under it.

export type CspMode = 'report-only' | 'enforce';

/**
 * Report-only for one week in production (D-590 Q-2), then enforced once the last 3 days have no
 * unexplained violations. Switching is its own one-line PR, recorded as a D-number (D-595 Q-2).
 */
export const CSP_MODE: CspMode = 'report-only';

/**
 * Hashes of the inline scripts in `index.html`: the theme script (PM0.3-S01). CI's
 * `tools/ci/check-csp-hash.mjs` fails when the built page's inline scripts don't hash to exactly
 * these, so a changed script can't ship without its hash.
 */
export const INLINE_SCRIPT_HASHES: readonly string[] = [
  'sha256-Ef3Ez9dYL14bcZpcgju2M2vR1NUA2/jqyY0InUJHlS8=',
];

/** Where browsers send violation reports: the API on the same origin (D-595 Q-4). */
export const CSP_REPORT_PATH = '/api/v1/csp-reports';

/**
 * Image hosts besides the site itself. None: on Yegara the API serves every file under the site's
 * own `/api/v1/files/` (PP1.14-Y1, Y5; D-668), and R2 was never set up (D-647), so `'self'`
 * covers photos and signed links alike.
 */
export const STORAGE_IMG_SOURCES: readonly string[] = [];

/**
 * Where the browser sends error reports (PP1.14-S09, D-602 Q-4): the web Sentry project's ingest
 * origin, from its DSN (`https://o<org>.ingest.de.sentry.io`). Empty while error reporting is off;
 * the origin is added in its own PR before `VITE_SENTRY_DSN` is set for production.
 */
export const ERROR_REPORTING_SOURCES: readonly string[] = [];

/** The origin a Sentry DSN sends to. Throws (without the value) when it isn't a DSN. */
export function dsnOrigin(dsn: string): string {
  let url: URL | null = null;
  try {
    url = new URL(dsn);
  } catch {
    // reported below
  }
  if (!url || !/^https?:$/.test(url.protocol) || !url.username || url.pathname.length < 2) {
    throw new Error('VITE_SENTRY_DSN is not a Sentry DSN (https://<key>@<host>/<project>).');
  }
  return url.origin;
}

/**
 * Fails the build when error reporting is on but the CSP would block its reports (D-602 Q-4):
 * `VITE_SENTRY_DSN` is set and its origin isn't in `ERROR_REPORTING_SOURCES`.
 */
export function checkErrorReportingSource(
  dsn: string | undefined,
  sources: readonly string[] = ERROR_REPORTING_SOURCES,
): void {
  const value = dsn?.trim();
  if (!value) return;
  const origin = dsnOrigin(value);
  if (!sources.includes(origin)) {
    throw new Error(
      `VITE_SENTRY_DSN is set, but ${origin} isn't in ERROR_REPORTING_SOURCES ` +
        '(apps/web/edge/security-headers.ts), so the CSP would block every error report. ' +
        'Add it in its own PR first (D-602 Q-4).',
    );
  }
}

export type SecurityHeaderOptions = {
  mode?: CspMode;
  /** More image sources, e.g. the local storage in the browser tests. */
  extraImgSources?: readonly string[];
};

export function contentSecurityPolicy(options: SecurityHeaderOptions = {}): string {
  const directives: [string, ...string[]][] = [
    ['default-src', "'self'"],
    ['script-src', "'self'", ...INLINE_SCRIPT_HASHES.map((hash) => `'${hash}'`)],
    // Toasts and the dialog scroll lock add <style> elements at run time; a static site can't
    // use nonces, and styles can't run script.
    ['style-src', "'self'", "'unsafe-inline'"],
    // blob: for the avatar crop preview; data: for small inline images in CSS.
    [
      'img-src',
      "'self'",
      'data:',
      'blob:',
      ...STORAGE_IMG_SOURCES,
      ...(options.extraImgSources ?? []),
    ],
    ['font-src', "'self'"],
    ['connect-src', "'self'", ...ERROR_REPORTING_SOURCES],
    ['worker-src', "'self'"],
    ['manifest-src', "'self'"],
    ['object-src', "'none'"],
    ['base-uri', "'self'"],
    ['form-action', "'self'"],
    ['frame-ancestors', "'none'"],
    // report-uri only: Chrome ignores it when report-to is also set, and in the browser tests
    // Chromium never delivered report-to reports, while report-uri arrived at once (PP1.14-S02).
    ['report-uri', CSP_REPORT_PATH],
  ];
  return directives.map((parts) => parts.join(' ')).join('; ');
}

/** Every header, by name. */
export function securityHeaders(options: SecurityHeaderOptions = {}): Record<string, string> {
  const mode = options.mode ?? CSP_MODE;
  const cspName =
    mode === 'enforce' ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only';
  return {
    [cspName]: contentSecurityPolicy(options),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // The file picker isn't affected by camera=(); only direct camera access is.
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
    // D-590 Q-1, as the API. pages.dev is already HSTS-preloaded; this matters on the domain.
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  };
}

/**
 * Headers Cloudflare Pages adds that the web removes (A7-F1, D-632). Pages sends
 * `Access-Control-Allow-Origin: *` on static files by default; nothing cross-origin needs to read
 * them, and the `/api` relay keeps the API's own CORS.
 */
export const DETACHED_HEADERS = ['Access-Control-Allow-Origin'] as const;

/** The `_headers` file for Cloudflare Pages: every path gets every header (`!` detaches one). */
export function headersFile(options: SecurityHeaderOptions = {}): string {
  const lines = Object.entries(securityHeaders(options)).map(
    ([name, value]) => `  ${name}: ${value}`,
  );
  return [
    '# Generated by the Vite build from apps/web/edge/security-headers.ts (PP1.14-S02).',
    '/*',
    ...lines,
    ...DETACHED_HEADERS.map((name) => `  ! ${name}`),
    '',
  ].join('\n');
}

/**
 * A copy of the response with the security headers set (replacing any of the same name) and the
 * detached ones removed.
 */
export function withSecurityHeaders(
  response: Response,
  options: SecurityHeaderOptions = {},
): Response {
  const copy = new Response(response.body, response);
  for (const [name, value] of Object.entries(securityHeaders(options))) {
    copy.headers.set(name, value);
  }
  for (const name of DETACHED_HEADERS) copy.headers.delete(name);
  return copy;
}
