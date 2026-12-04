import type { ErrorEvent } from '@sentry/browser';
import { describe, expect, it } from 'vitest';

import { cleanErrorPath, pageUrl, scrubBreadcrumb, scrubEvent, scrubText } from './scrub';

// PP1.14-S09 (D-602 Q-2): what a browser error report may carry.

const ORIGIN = 'https://ayoungvest.test';
const UUID = '0b5e7a3c-1f2d-4c3b-9a8e-7d6c5b4a3f21';

describe('scrubText', () => {
  it('replaces emails and IP addresses and cuts query strings and fragments from URLs', () => {
    expect(scrubText('no profile for ada@example.com at 10.1.2.3 or fe80::1:2:3')).toBe(
      'no profile for [email] at [ip] or [ip]',
    );
    expect(scrubText('open https://x.test/verify?token=SECRET#done now')).toBe(
      'open https://x.test/verify now',
    );
  });
});

describe('paths', () => {
  it('replaces IDs, profile handles and long hex IDs with :id', () => {
    expect(cleanErrorPath(`/projects/${UUID}/edit`)).toBe('/projects/:id/edit');
    expect(cleanErrorPath('/u/abebe-kebede')).toBe('/u/:id');
    expect(cleanErrorPath(`/api/v1/admin/search-abuse/ip-blocks/${'ab12'.repeat(16)}`)).toBe(
      '/api/v1/admin/search-abuse/ip-blocks/:id',
    );
    expect(cleanErrorPath('/settings/account')).toBe('/settings/account');
  });

  it('gives the page as its origin and clean path', () => {
    expect(pageUrl({ origin: ORIGIN, pathname: `/projects/${UUID}` })).toBe(
      `${ORIGIN}/projects/:id`,
    );
  });
});

describe('scrubBreadcrumb', () => {
  it('keeps navigations as clean paths', () => {
    expect(
      scrubBreadcrumb(
        {
          category: 'navigation',
          timestamp: 1,
          data: { from: '/u/abebe?ref=x', to: `/projects/${UUID}#top` },
        },
        ORIGIN,
      ),
    ).toEqual({
      category: 'navigation',
      timestamp: 1,
      data: { from: '/u/:id', to: '/projects/:id' },
    });
  });

  it('keeps calls to our own API with their method, path and status only', () => {
    expect(
      scrubBreadcrumb(
        {
          category: 'fetch',
          type: 'http',
          level: 'error',
          timestamp: 2,
          data: {
            method: 'GET',
            url: `/api/v1/projects/${UUID}?q=private`,
            status_code: 500,
            request_body_size: 10,
          },
        },
        ORIGIN,
      ),
    ).toEqual({
      category: 'fetch',
      type: 'http',
      level: 'error',
      timestamp: 2,
      data: { method: 'GET', url: '/api/v1/projects/:id', status_code: 500 },
    });
    expect(
      scrubBreadcrumb(
        {
          category: 'xhr',
          data: { method: 'POST', url: `${ORIGIN}/api/v1/media`, status_code: 201 },
        },
        ORIGIN,
      )?.data,
    ).toEqual({ method: 'POST', url: '/api/v1/media', status_code: 201 });
  });

  it('drops calls to other sites or to our static files, and every other breadcrumb', () => {
    const fetchTo = (url: string) => ({ category: 'fetch', data: { method: 'GET', url } });
    expect(scrubBreadcrumb(fetchTo('https://plausible.io/api/event'), ORIGIN)).toBeNull();
    expect(scrubBreadcrumb(fetchTo('/assets/lazy/page.js'), ORIGIN)).toBeNull();
    expect(scrubBreadcrumb({ category: 'ui.click', message: 'button.save' }, ORIGIN)).toBeNull();
    expect(scrubBreadcrumb({ category: 'console', message: 'ada@example.com' }, ORIGIN)).toBeNull();
  });
});

describe('scrubEvent', () => {
  const event = (): ErrorEvent => ({
    type: undefined,
    message: 'failed for ada@example.com',
    request: {
      url: `${ORIGIN}/u/ada?token=x`,
      headers: { Cookie: 'av_session=1', 'User-Agent': 'x' },
      cookies: { av_session: '1' },
      query_string: 'token=x',
    },
    user: { id: 'u-1', email: 'ada@example.com', ip_address: '10.1.2.3' },
    exception: { values: [{ type: 'Error', value: 'no access for 10.1.2.3' }] },
    extra: { note: 'ada@example.com' },
  });

  it('keeps only the clean page URL and the member’s ID, and scrubs the text', () => {
    const scrubbed = scrubEvent(event(), { url: `${ORIGIN}/u/:id`, userId: 'u-1' });
    expect(scrubbed.request).toEqual({ url: `${ORIGIN}/u/:id` });
    expect(scrubbed.user).toEqual({ id: 'u-1' });
    expect(scrubbed.message).toBe('failed for [email]');
    expect(scrubbed.exception?.values?.[0]?.value).toBe('no access for [ip]');
    expect(scrubbed.extra).toEqual({ note: '[email]' });
  });

  it('sends no user for a visitor', () => {
    expect(scrubEvent(event(), { url: ORIGIN }).user).toBeUndefined();
  });
});
