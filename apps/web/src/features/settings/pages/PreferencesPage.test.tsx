import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor, type TestRole } from '../../../test/session';

import { routes } from '@/app/router';
import { SessionTheme } from '@/features/auth/SessionTheme';
import { THEME_STORAGE_KEY, ThemeProvider } from '@/shared/theme/ThemeProvider';
import { Toaster } from '@/shared/ui/sonner';

// Preferences and theme sync (PP1.3-S12, L10N-01, UI-04, D-h): each change saves at once, the
// server's theme wins at sign-in, and a failed theme save is put back.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
  document.documentElement.classList.remove('dark');
});
vi.setConfig({ testTimeout: 20_000 });
const SLOW = { timeout: 15_000 };

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Call = { path: string; body: unknown };

/** `saved` is the server's theme; `answer` answers PATCH /me/settings. */
function fakeApi(
  as: TestRole,
  { saved = 'system', answer }: { saved?: string; answer?: (body: never) => Response } = {},
) {
  const calls: Call[] = [];
  const session = sessionFor(as);
  let user = session.user && { ...session.user, theme: saved };
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith('/auth/session')) return json(200, { data: { ...session, user } });
    if (url.endsWith('/me/settings')) {
      const body = JSON.parse(String(init?.body)) as never;
      calls.push({ path: '/me/settings', body });
      if (answer) return answer(body);
      user = { ...user!, ...(body as object) };
      return json(200, { data: user });
    }
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
  return calls;
}

function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ThemeProvider>
        <I18nextProvider i18n={i18next}>
          <SessionTheme />
          <RouterProvider router={router} />
          <Toaster />
        </I18nextProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return router;
}

const page = () => screen.findByRole('heading', { level: 1, name: 'Preferences' }, SLOW);
const radio = (name: string) => screen.getByRole('radio', { name });

describe('preferences page', () => {
  it('is listed in settings and shows language, calendar and theme', async () => {
    fakeApi('member');
    open('/settings');
    fireEvent.click(await screen.findByRole('link', { name: /Preferences/ }, SLOW));
    await page();
    expect(
      within(screen.getByRole('main')).getByRole('combobox', { name: 'Language' }),
    ).toBeTruthy();
    expect(radio('Gregorian').getAttribute('aria-checked')).toBe('true');
    expect(radio('System').getAttribute('aria-checked')).toBe('true');
  });

  it('choosing the Ethiopian calendar saves it and the session follows', async () => {
    const calls = fakeApi('member');
    open('/settings/preferences');
    await page();
    fireEvent.click(radio('Ethiopian'));
    await waitFor(() => expect(radio('Ethiopian').getAttribute('aria-checked')).toBe('true'));
    expect(calls).toEqual([{ path: '/me/settings', body: { calendar: 'ethiopian' } }]);
  });

  it('choosing Dark applies it at once, keeps it on the device and saves it', async () => {
    const calls = fakeApi('member');
    open('/settings/preferences');
    await page();
    fireEvent.click(radio('Dark'));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    await waitFor(() => expect(calls).toEqual([{ path: '/me/settings', body: { theme: 'dark' } }]));
  });

  it('a failed theme save puts the previous theme back and says so', async () => {
    fakeApi('member', {
      answer: () => json(500, { error: { code: 'INTERNAL_ERROR', message: 'x', requestId: 'r' } }),
    });
    open('/settings/preferences');
    await page();
    fireEvent.click(radio('Dark'));
    expect(
      await screen.findByText('Something went wrong on our side. Please try again.', {}, SLOW),
    ).toBeTruthy();
    expect(radio('System').getAttribute('aria-checked')).toBe('true');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});

describe('theme sync (D-h)', () => {
  it("after sign-in the server's theme wins and is stored on the device", async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    fakeApi('member', { saved: 'dark' });
    open('/home');
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(true));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('a visitor choosing a theme keeps it on the device only', async () => {
    const calls = fakeApi('visitor');
    open('/');
    fireEvent.click(await screen.findByRole('button', { name: 'Theme' }, SLOW));
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'Dark' }, SLOW));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(calls).toEqual([]);
  });
});
