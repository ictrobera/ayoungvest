import { describe, expect, it } from 'vitest';

import {
  checkErrorReportingSource,
  CSP_MODE,
  contentSecurityPolicy,
  dsnOrigin,
  ERROR_REPORTING_SOURCES,
  INLINE_SCRIPT_HASHES,
  securityHeaders,
} from './security-headers';

// PP1.14-S02 (SEC-04, D-595).

const directive = (csp: string, name: string) =>
  csp
    .split('; ')
    .find((d) => d.startsWith(`${name} `))
    ?.split(' ')
    .slice(1);

describe('security headers', () => {
  it('starts report-only (D-590 Q-2) and enforces when asked', () => {
    expect(CSP_MODE).toBe('report-only');
    expect(Object.keys(securityHeaders())).toContain('Content-Security-Policy-Report-Only');
    const enforced = securityHeaders({ mode: 'enforce' });
    expect(Object.keys(enforced)).toContain('Content-Security-Policy');
    expect(Object.keys(enforced)).not.toContain('Content-Security-Policy-Report-Only');
  });

  it('allows scripts only from the site and the hashed theme script', () => {
    const csp = contentSecurityPolicy();
    expect(directive(csp, 'script-src')).toEqual([
      "'self'",
      ...INLINE_SCRIPT_HASHES.map((h) => `'${h}'`),
    ]);
    expect(csp).not.toMatch(/unsafe-eval|script-src[^;]*unsafe-inline/);
    expect(directive(csp, 'object-src')).toEqual(["'none'"]);
    expect(directive(csp, 'frame-ancestors')).toEqual(["'none'"]);
    expect(directive(csp, 'connect-src')).toEqual(["'self'"]);
  });

  it('allows images from the site itself only (D-668)', () => {
    expect(directive(contentSecurityPolicy(), 'img-src')).toEqual(["'self'", 'data:', 'blob:']);
  });

  it('sends error reports only where ERROR_REPORTING_SOURCES allows (PP1.14-S09, D-602 Q-4)', () => {
    expect(ERROR_REPORTING_SOURCES).toEqual([]); // off until the Sentry web project exists
    expect(directive(contentSecurityPolicy(), 'connect-src')).toEqual([
      "'self'",
      ...ERROR_REPORTING_SOURCES,
    ]);
  });

  it('fails the build when a DSN is set but its origin is not in connect-src', () => {
    const dsn = 'https://key123@o1.ingest.de.sentry.io/42';
    expect(dsnOrigin(dsn)).toBe('https://o1.ingest.de.sentry.io');
    expect(() => checkErrorReportingSource(undefined)).not.toThrow();
    expect(() => checkErrorReportingSource('  ')).not.toThrow();
    expect(() => checkErrorReportingSource(dsn, [])).toThrow(
      /https:\/\/o1\.ingest\.de\.sentry\.io isn't in ERROR_REPORTING_SOURCES/,
    );
    expect(() => checkErrorReportingSource(dsn, ['https://o1.ingest.de.sentry.io'])).not.toThrow();
    for (const bad of ['not a url', 'https://o1.ingest.de.sentry.io/42', 'ftp://k@x.test/1']) {
      expect(() => checkErrorReportingSource(bad, [])).toThrow(/not a Sentry DSN/);
    }
    // The message never repeats the DSN's key.
    expect(() => checkErrorReportingSource(dsn, [])).toThrow(/^(?!.*key123)/);
  });

  it('reports to the API on the same origin, by report-uri only', () => {
    expect(directive(contentSecurityPolicy(), 'report-uri')).toEqual(['/api/v1/csp-reports']);
    // With report-to, Chrome would ignore report-uri (see security-headers.ts).
    expect(directive(contentSecurityPolicy(), 'report-to')).toBeUndefined();
    expect(securityHeaders()['Reporting-Endpoints']).toBeUndefined();
  });

  it('sends the other headers (D-595 Q-5)', () => {
    expect(securityHeaders()).toMatchObject({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    });
    expect(securityHeaders()['Permissions-Policy']).toContain('camera=()');
  });
});
