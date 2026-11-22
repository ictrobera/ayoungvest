import { describe, expect, it } from 'vitest';

import { domainMatches, hostOf, normalizeSourceUrl } from './source-url.js';

// Source URLs (PP1.10-S01b, D-422 duplicates and registered sources).

describe('normalizeSourceUrl (duplicate warnings)', () => {
  it('lowercases the host, strips www., the fragment, a trailing slash and tracking params', () => {
    expect(
      normalizeSourceUrl(
        'https://WWW.Example.org/Calls/Green-Seed/?utm_source=x&id=42&fbclid=abc&gclid=1#apply',
      ),
    ).toBe('https://example.org/Calls/Green-Seed?id=42');
  });

  it('treats http and https, default ports and an empty path as the same page', () => {
    expect(normalizeSourceUrl('http://example.org:80/')).toBe('https://example.org');
    expect(normalizeSourceUrl('https://example.org:443')).toBe('https://example.org');
    expect(normalizeSourceUrl('https://example.org:8443/x')).toBe('https://example.org:8443/x');
  });

  it('keeps meaningful params in their order, and drops every utm_* one', () => {
    expect(normalizeSourceUrl('https://example.org/c?b=2&utm_campaign=z&a=1&UTM_Medium=m')).toBe(
      'https://example.org/c?b=2&a=1',
    );
  });

  it('rejects what is not an http(s) URL', () => {
    expect(() => normalizeSourceUrl('ftp://example.org/x')).toThrow();
    expect(() => normalizeSourceUrl('not a url')).toThrow();
  });
});

describe('domainMatches (registered sources, A-3)', () => {
  const domains = ['example.org', 'grants.gov.et'];
  it('matches the domain and its subdomains, ignoring www. and case', () => {
    expect(domainMatches('https://example.org/x', domains)).toBe(true);
    expect(domainMatches('https://www.Example.org/x', domains)).toBe(true);
    expect(domainMatches('https://apply.example.org/x', domains)).toBe(true);
    expect(domainMatches('https://grants.gov.et/call', domains)).toBe(true);
  });

  it("doesn't match look-alikes or a parent domain", () => {
    expect(domainMatches('https://badexample.org/x', domains)).toBe(false);
    expect(domainMatches('https://example.org.evil.com/x', domains)).toBe(false);
    expect(domainMatches('https://gov.et/x', domains)).toBe(false);
    expect(domainMatches('not a url', domains)).toBe(false);
  });

  it('hostOf gives the comparable host', () => {
    expect(hostOf('https://WWW.Apply.Example.org:8443/x')).toBe('apply.example.org');
    expect(hostOf('mailto:x@example.org')).toBeNull();
  });
});
