import type { ActiveBanner } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../test/render-app';
import { sessionFor, type TestRole } from '../../test/session';

import { bannerLanguage } from './api';
import { SiteBanner } from './SiteBanner';

import { ToastHost } from '@/shared/ui/toast';

// The banner in the layouts (PP1.13-S05b; D-559, D-576, D-584): the page's language, its own lang
// attribute, dismissals in the browser (visitors, blocked storage failing safely) and on the server
// (members, and a browser dismissal sent quietly), warnings that stay, and a failed dismissal.

beforeAll(async () => {
  await setupAppTest();
  await Promise.all([import('sonner'), import('@/shared/ui/sonner')]); // lazy toast chunks
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

const KEY = 'av:banner-dismissed';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const failure = (status: number, code: string) =>
  json({ error: { code, message: code, requestId: 'test' } }, status);

const INFO: ActiveBanner = {
  id: '0193a000-0000-7000-8000-000000000001',
  text: 'Maintenance on Sunday from 02:00.',
  lang: 'en',
  level: 'info',
  linkUrl: 'https://example.org/status',
  endsAt: '2030-01-01T00:00:00.000Z',
  dismissible: true,
};
const WARNING: ActiveBanner = { ...INFO, id: 'w-1', level: 'warning', dismissible: false };

type Call = { path: string; method: string };

function serve({
  as = 'visitor' as TestRole,
  banners = [INFO] as (ActiveBanner | null)[],
  dismissal = () => new Response(null, { status: 204 }),
} = {}) {
  const calls: Call[] = [];
  let shown = 0;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://x');
    calls.push({ path: url.pathname + url.search, method: init?.method ?? 'GET' });
    if (url.pathname.endsWith('/auth/session')) return json({ data: sessionFor(as) });
    if (url.pathname.endsWith('/banner')) {
      const banner = banners[Math.min(shown, banners.length - 1)] ?? null;
      shown += 1;
      return json({ data: banner });
    }
    if (url.pathname.includes('/me/banner-dismissals/')) return dismissal();
    return failure(404, 'ROUTE_NOT_FOUND');
  });
  renderApp(
    <>
      <ToastHost />
      <SiteBanner />
    </>,
  );
  return calls;
}
const region = () => screen.findByRole('region', { name: 'Announcement' });
const dismissals = (calls: Call[]) => calls.filter((c) => c.method === 'POST');

describe('the banner in the layouts', () => {
  it('asks in the page’s language and marks the text with its own', async () => {
    const calls = serve();
    const banner = await region();
    expect(calls.some((c) => c.path.endsWith('/banner?lang=en'))).toBe(true);
    expect(screen.getByText(INFO.text).getAttribute('lang')).toBe('en');
    expect(banner.textContent).toContain('See details');
    expect(bannerLanguage('am')).toBe('am');
    expect(bannerLanguage('om')).toBe('om');
    expect(bannerLanguage('en-XA')).toBe('en');
    expect(bannerLanguage(undefined)).toBe('en');
  });

  it('a visitor’s dismissal stays in the browser, with nothing sent', async () => {
    const calls = serve();
    await region();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss announcement' }));
    expect(screen.queryByRole('region', { name: 'Announcement' })).toBeNull();
    expect(window.localStorage.getItem(KEY)).toBe(INFO.id);
    expect(dismissals(calls)).toEqual([]);
  });

  it('a banner this browser dismissed isn’t shown to a visitor', async () => {
    window.localStorage.setItem(KEY, INFO.id);
    const calls = serve();
    await waitFor(() => expect(calls.some((c) => c.path.includes('/banner?'))).toBe(true));
    expect(screen.queryByRole('region', { name: 'Announcement' })).toBeNull();
  });

  it('blocked storage: the banner still shows and can be closed for this visit', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    serve();
    await region();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss announcement' }));
    expect(screen.queryByRole('region', { name: 'Announcement' })).toBeNull();
  });

  it('a member’s dismissal goes to the server and to the browser', async () => {
    const calls = serve({ as: 'member' });
    await region();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss announcement' }));
    expect(screen.queryByRole('region', { name: 'Announcement' })).toBeNull();
    await waitFor(() =>
      expect(dismissals(calls).map((c) => c.path)).toEqual([
        `/api/v1/me/banner-dismissals/${INFO.id}`,
      ]),
    );
    expect(window.localStorage.getItem(KEY)).toBe(INFO.id);
  });

  it('signed in, a banner dismissed in this browser is sent to the server quietly', async () => {
    window.localStorage.setItem(KEY, INFO.id);
    const calls = serve({ as: 'member' });
    await waitFor(() => expect(dismissals(calls)).toHaveLength(1));
    expect(screen.queryByRole('region', { name: 'Announcement' })).toBeNull();
  });

  it('a warning has no close button, even if an earlier one was dismissed here', async () => {
    window.localStorage.setItem(KEY, WARNING.id);
    serve({ as: 'member', banners: [WARNING] });
    await region();
    expect(screen.queryByRole('button', { name: 'Dismiss announcement' })).toBeNull();
  });

  it('a failed dismissal brings the banner back and says why', async () => {
    serve({ as: 'member', dismissal: () => failure(500, 'INTERNAL_ERROR') });
    await region();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss announcement' }));
    expect(await screen.findByText(/Something went wrong on our side/)).toBeTruthy();
    expect(await region()).toBeTruthy();
  });

  it('a banner replaced meanwhile (404) loads the new one', async () => {
    const next: ActiveBanner = { ...INFO, id: 'next', text: 'The new announcement.' };
    serve({
      as: 'member',
      banners: [INFO, next],
      dismissal: () => failure(404, 'BANNER_NOT_FOUND'),
    });
    await region();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss announcement' }));
    expect(await screen.findByText(next.text)).toBeTruthy();
  });

  it('shows nothing when there is no banner', async () => {
    const calls = serve({ banners: [null] });
    await waitFor(() => expect(calls.some((c) => c.path.includes('/banner?'))).toBe(true));
    expect(screen.queryByRole('region', { name: 'Announcement' })).toBeNull();
  });
});
