import { describe, expect, it } from 'vitest';

import {
  checkErrorReportingSource,
  CSP_MODE,
  contentSecurityPolicy,
  dsnOrigin,
  ERROR_REPORTING_SOURCES,
  DETACHED_HEADERS,
  headersFile,
  INLINE_SCRIPT_HASHES,
  securityHeaders,
  withSecurityHeaders,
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

  it('allows images from R2 signed links, plus extra sources only when given', () => {
    expect(directive(contentSecurityPolicy(), 'img-src')).toEqual([
      "'self'",
      'data:',
      'blob:',
      'https://*.eu.r2.cloudflarestorage.com',
    ]);
    const local = contentSecurityPolicy({ extraImgSources: ['http://localhost:9000'] });
    expect(directive(local, 'img-src')).toContain('http://localhost:9000');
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

  it('reports to the API through the relay, by report-uri only', () => {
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

  it('writes a _headers file that applies every header to every path', () => {
    const lines = headersFile().split('\n');
    const start = lines.indexOf('/*');
    expect(start).toBeGreaterThan(-1);
    const rules = lines.slice(start + 1).filter(Boolean);
    const set = rules.filter((line) => !line.startsWith('  ! '));
    expect(set).toHaveLength(Object.keys(securityHeaders()).length);
    expect(set.every((line) => /^ {2}[A-Za-z-]+: \S/.test(line))).toBe(true);
  });

  it('detaches Cloudflare Pages’ Access-Control-Allow-Origin: * (A7-F1, D-632)', () => {
    expect(DETACHED_HEADERS).toEqual(['Access-Control-Allow-Origin']);
    expect(headersFile().split('\n')).toContain('  ! Access-Control-Allow-Origin');
  });

  it('adds the headers to a response, replacing any of the same name, removing the detached ones and keeping the rest', async () => {
    const original = new Response('<html></html>', {
      status: 404,
      headers: {
        'Content-Type': 'text/html',
        'X-Frame-Options': 'SAMEORIGIN',
        'Access-Control-Allow-Origin': '*',
      },
    });
    const response = withSecurityHeaders(original);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(response.status).toBe(404);
    expect(response.headers.get('Content-Type')).toBe('text/html');
    expect(response.headers.get('X-Frame-Options')).toBe('DENY');
    expect(response.headers.get('Content-Security-Policy-Report-Only')).toContain(
      "default-src 'self'",
    );
    expect(await response.text()).toBe('<html></html>');
  });
});
