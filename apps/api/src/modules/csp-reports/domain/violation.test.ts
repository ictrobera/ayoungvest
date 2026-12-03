import { describe, expect, it } from 'vitest';

import { MAX_VIOLATIONS_PER_REQUEST, violationsFrom } from './violation.js';

// PP1.14-S02 (D-595 Q-4): what's kept from a browser's CSP report.

describe('violationsFrom', () => {
  it('reads report-uri reports, keeping origins and paths only', () => {
    expect(
      violationsFrom({
        'csp-report': {
          'document-uri': 'https://ayoungvest.pages.dev/u/abc?ref=mail#x',
          'violated-directive': 'img-src',
          'effective-directive': 'img-src',
          'blocked-uri': 'https://tracker.example/pixel.gif?user=42',
          'source-file': 'https://ayoungvest.pages.dev/assets/index-1.js?v=2',
          'line-number': 12,
          'column-number': 7,
          disposition: 'report',
          'script-sample': 'secret stuff',
        },
      }),
    ).toEqual([
      {
        directive: 'img-src',
        blocked: 'https://tracker.example',
        page: '/u/abc',
        source: 'https://ayoungvest.pages.dev/assets/index-1.js',
        line: 12,
        column: 7,
        disposition: 'report',
      },
    ]);
  });

  it('reads Reporting API reports and skips other report types', () => {
    expect(
      violationsFrom([
        { type: 'deprecation', body: { id: 'x' } },
        {
          type: 'csp-violation',
          url: 'https://ayoungvest.pages.dev/home',
          body: {
            documentURL: 'https://ayoungvest.pages.dev/home?tab=1',
            effectiveDirective: 'script-src-elem',
            blockedURL: 'inline',
            disposition: 'enforce',
          },
        },
      ]),
    ).toEqual([
      { directive: 'script-src-elem', blocked: 'inline', page: '/home', disposition: 'enforce' },
    ]);
  });

  it('keeps only the scheme of data:, blob: and similar URLs', () => {
    const one = (blocked: string) =>
      violationsFrom({
        'csp-report': { 'violated-directive': 'img-src', 'blocked-uri': blocked },
      })[0]?.blocked;
    expect(one('data:image/png;base64,AAAA')).toBe('data');
    expect(one('blob:https://ayoungvest.pages.dev/123')).toBe('blob');
    expect(one('eval')).toBe('eval');
    expect(one('not a url')).toBe('other');
  });

  it('uses the first word of an old-style violated-directive', () => {
    expect(
      violationsFrom({ 'csp-report': { 'violated-directive': "style-src 'self'" } })[0]?.directive,
    ).toBe('style-src');
  });

  it('skips reports without a directive and anything that isn’t a report', () => {
    expect(violationsFrom({ 'csp-report': { 'blocked-uri': 'inline' } })).toEqual([]);
    expect(violationsFrom('hello')).toEqual([]);
    expect(violationsFrom(null)).toEqual([]);
    expect(violationsFrom({ other: 1 })).toEqual([]);
  });

  it('takes at most 10 violations from one request', () => {
    const many = Array.from({ length: 25 }, () => ({
      type: 'csp-violation',
      body: { effectiveDirective: 'img-src', blockedURL: 'https://x.example/a' },
    }));
    expect(violationsFrom(many)).toHaveLength(MAX_VIOLATIONS_PER_REQUEST);
  });

  it('caps long strings and ignores bad numbers', () => {
    const [v] = violationsFrom({
      'csp-report': {
        'violated-directive': `img-src${'x'.repeat(500)}`,
        'line-number': -1,
        'column-number': 1.5,
      },
    });
    expect(v?.directive.length).toBeLessThanOrEqual(200);
    expect(v?.line).toBeUndefined();
    expect(v?.column).toBeUndefined();
  });
});
