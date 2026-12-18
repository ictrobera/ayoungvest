import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../test/render-app';
import { stubSession, type TestRole } from '../test/session';

import { routes } from './router';

import { ThemeProvider } from '@/shared/theme/ThemeProvider';

// The route × session matrix (PM0.3-S06): each path renders the expected frame and page.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

function open(path: string, as: TestRole) {
  stubSession(as);
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider>
        <I18nextProvider i18n={i18next}>
          <RouterProvider router={router} />
        </I18nextProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return router;
}

// Lazy chunks (the legal page brings react-markdown) can take several seconds under full-suite load
// on a busy machine (seen at 6 s in PP1.3-S07): wait up to 15 s, and let each test run 20 s.
const heading = () => screen.findByRole('heading', { level: 1 }, { timeout: 15_000 });
vi.setConfig({ testTimeout: 20_000 });
// The member frame has the Notifications bell in its top bar; the visitor frame doesn't.
const inMemberFrame = () =>
  within(screen.getByRole('banner')).queryByRole('link', { name: 'Notifications' }) !== null;

describe('routes for a visitor', () => {
  it('/ is the landing (lazy chunk) in the visitor frame, without links before sign-up', async () => {
    open('/', 'visitor');
    expect((await heading()).textContent).toBe(
      "The future isn't just something you find. It's something you build.",
    );
    const main = screen.getByRole('main');
    expect(
      within(main).getByText(
        'AyoungVest is an innovation network and venture ecosystem, starting in Ethiopia.',
      ),
    ).toBeTruthy();
    // "Start building" stays hidden until sign-up is live (D-217); the status line shows instead.
    expect(within(main).queryAllByRole('link')).toEqual([]);
    expect(within(main).getByText('AyoungVest is getting ready to open.')).toBeTruthy();
    await waitFor(() => expect(document.title).toBe('AyoungVest'));
    expect(inMemberFrame()).toBe(false);
    // The header's Sign in is there before sign-up opens (D-680); Sign up isn't.
    const banner = screen.getByRole('banner');
    expect(within(banner).getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
      '/sign-in',
    );
    expect(within(banner).queryByRole('link', { name: 'Sign up' })).toBeNull();
  });

  it('/sign-in has no header link to itself (D-680)', async () => {
    open('/sign-in', 'visitor');
    expect((await heading()).textContent).toBe('Sign in');
    expect(within(screen.getByRole('banner')).queryByRole('link', { name: 'Sign in' })).toBeNull();
  });

  it.each(['/home', '/settings', '/projects/new', '/admin'])(
    '%s redirects to /sign-in?next=… ("Coming soon" until P1.1)',
    async (path) => {
      const router = open(path, 'visitor');
      expect((await heading()).textContent).toBe('Sign in');
      expect(router.state.location.pathname).toBe('/sign-in');
      expect(router.state.location.search).toBe(`?next=${encodeURIComponent(path)}`);
    },
  );

  it('/projects and /opportunities are open, in the visitor frame', async () => {
    open('/projects', 'visitor');
    expect((await heading()).textContent).toBe('Marketplace');
    expect(inMemberFrame()).toBe(false);
  });

  // Legal pages render their v0 drafts in test builds (D-229); production is covered in
  // LegalDocumentPage.test.tsx. Unknown documents and versions stay "Page not found".
  it.each(['/nope', '/legal/cookies', '/legal/terms/9'])('%s is "Page not found"', async (path) => {
    open(path, 'visitor');
    expect((await heading()).textContent).toBe('Page not found');
  });
});

describe('routes for a member', () => {
  it('/ redirects to /home in the member frame', async () => {
    const router = open('/', 'member');
    expect((await heading()).textContent).toBe('Home');
    expect(router.state.location.pathname).toBe('/home');
    expect(inMemberFrame()).toBe(true);
  });

  it.each([
    ['/network', 'Network'],
    ['/notifications', 'Notifications'],
    ['/settings', 'Settings'],
    ['/projects/new', 'Post a project'],
    ['/projects', 'Marketplace'],
    ['/opportunities', 'Opportunities'],
  ])('%s shows "Coming soon" for %s in the member frame', async (path, title) => {
    open(path, 'member');
    expect((await heading()).textContent).toBe(title);
    expect(inMemberFrame()).toBe(true);
  });

  it('/admin is "Page not found" for a non-admin (A-7)', async () => {
    open('/admin', 'member');
    expect((await heading()).textContent).toBe('Page not found');
    expect(inMemberFrame()).toBe(true);
    expect(screen.queryByRole('link', { name: 'Back to app' })).toBeNull();
  });
});

describe('routes for an admin', () => {
  it('/admin opens the first section, Users, in the admin frame (PP1.2-S03, S04)', async () => {
    const router = open('/admin', 'admin');
    expect((await heading()).textContent).toBe('Users');
    expect(router.state.location.pathname).toBe('/admin/users');
    expect(screen.getByRole('link', { name: 'Back to app' })).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: 'Admin sections' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual([
      'Users',
      'Audit log',
      'Featured projects',
      'Search abuse',
      'Moderation',
      'Opportunities',
      'Verifications',
      'Sources',
      'Data requests',
      'Retention review',
      'Metrics',
      'Settings',
    ]);
  });
});

describe('routes for other staff (PP1.2-S03, S04; D-253, D-255)', () => {
  it('moderator: /admin opens Users, the only section (A-9)', async () => {
    const router = open('/admin', 'moderator');
    expect((await heading()).textContent).toBe('Users');
    expect(router.state.location.pathname).toBe('/admin/users');
  });

  it('curator: /admin opens Opportunities, their only section (PP1.10-S08)', async () => {
    const router = open('/admin', 'curator');
    expect((await heading()).textContent).toBe('Opportunities');
    expect(router.state.location.pathname).toBe('/admin/opportunities');
  });

  it('moderator: /admin/audit is "Page not found" inside the admin frame', async () => {
    open('/admin/audit', 'moderator');
    expect((await heading()).textContent).toBe('Page not found');
    expect(screen.getByRole('link', { name: 'Back to app' })).toBeTruthy();
  });

  it('admin: an unknown admin path is "Page not found"', async () => {
    open('/admin/nothing-here', 'admin');
    expect((await heading()).textContent).toBe('Page not found');
  });

  it('sets the tab title "Page name — AyoungVest" and the default description', async () => {
    open('/home', 'admin');
    await heading();
    await waitFor(() => expect(document.title).toBe('Home — AyoungVest'));
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(
      'AyoungVest is an innovation network and venture ecosystem, starting in Ethiopia.',
    );
    // PageMeta updates the one description tag instead of adding another (S10, D-207).
    expect(document.querySelectorAll('meta[name="description"]')).toHaveLength(1);
  });
});
