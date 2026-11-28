import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { AccountRestrictedPage } from './AccountRestrictedPage';
import { SignInPage } from './SignInPage';

import { ROUTES } from '@/app/routes';
import { createQueryClient } from '@/shared/api/query-client';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';

// The sign-in page (PP1.1-S10, D-244): each API answer shows its approved message, typed values
// stay, the lockout counts down, and success goes to a same-origin `next` or /home.

const HOME_PAGE = 'Home page';
const PROJECTS_PAGE = 'Projects page';

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
const apiError = (status: number, code: string, details?: object, headers = {}) =>
  json(
    status,
    { error: { code, message: code, requestId: 'r1', ...(details ? { details } : {}) } },
    headers,
  );

/** A fake API: the session starts as a visitor; `signIn` answers POST /auth/sign-in. */
function fakeApi(signIn: () => Response, resend?: () => Response) {
  let signedIn = false;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/auth/session')) {
      return json(200, { data: sessionFor(signedIn ? 'member' : 'visitor') });
    }
    if (url.endsWith('/auth/sign-in')) {
      const res = signIn();
      if (res.ok) signedIn = true;
      return res;
    }
    if (url.endsWith('/auth/verification/resend') && resend) return resend();
    return apiError(404, 'ROUTE_NOT_FOUND');
  });
}

function renderPage(path = '/sign-in') {
  const client = createQueryClient(); // the app's defaults (a 30 s staleTime hid a bug once)
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <I18nextProvider i18n={i18next}>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path={ROUTES.signIn} element={<SignInPage />} />
              <Route path={ROUTES.accountRestricted} element={<AccountRestrictedPage />} />
              <Route path={ROUTES.home} element={<h1>{HOME_PAGE}</h1>} />
              <Route path={ROUTES.projects} element={<h1>{PROJECTS_PAGE}</h1>} />
            </Routes>
          </MemoryRouter>
        </I18nextProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

async function submit(email = 'abebe@example.com', password = 'secret password') {
  fireEvent.input(await screen.findByLabelText('Email'), { target: { value: email } });
  fireEvent.input(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('SignInPage (PP1.1-S10)', () => {
  it('shows the approved text and links', async () => {
    fakeApi(() => json(200, {}));
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Forgot your password?' }).getAttribute('href')).toBe(
      '/forgot-password',
    );
    expect(screen.getByText(/New to AyoungVest\?/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Create account' }).getAttribute('href')).toBe(
      '/sign-up',
    );
  });

  it('empty fields get the approved field messages, without calling sign-in', async () => {
    const api = fakeApi(() => json(200, {}));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter a valid email address.')).toBeTruthy();
    expect(screen.getByText('Enter your password.')).toBeTruthy();
    expect(api.mock.calls.some(([url]) => String(url).endsWith('/auth/sign-in'))).toBe(false);
  });

  it('wrong credentials: the approved message, and the typed email stays', async () => {
    fakeApi(() => apiError(401, 'INVALID_CREDENTIALS'));
    renderPage();
    await submit();
    expect(
      await screen.findByText("That email or password isn't right. Check them and try again."),
    ).toBeTruthy();
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('abebe@example.com');
  });

  it('a lockout counts down from Retry-After, then the button works again', async () => {
    fakeApi(() => apiError(429, 'SIGN_IN_LOCKED', undefined, { 'Retry-After': '2' }));
    renderPage();
    await submit();
    expect(
      await screen.findByText('Too many sign-in attempts. You can try again in 0:02.'),
    ).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Sign in' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await waitFor(() => expect(button.disabled).toBe(false), { timeout: 4000 });
  });

  it('unverified: the approved message and a resend button with a generic answer', async () => {
    fakeApi(
      () => apiError(403, 'EMAIL_NOT_VERIFIED', { canResend: true }),
      () => json(202, { data: { status: 'check_email' } }),
    );
    renderPage();
    await submit();
    expect(await screen.findByText('Please confirm your email address to continue.')).toBeTruthy();
    const resend = screen.getByRole('button', { name: 'Resend verification email' });
    fireEvent.click(resend);
    expect(
      await screen.findByText(
        'If an unverified account exists for this email, we sent a new link.',
      ),
    ).toBeTruthy();
    expect((resend as HTMLButtonElement).disabled).toBe(true); // rests for 60 seconds
  });

  it('suspended or banned: their own page with the reason and appeal link (PP1.11-S10a)', async () => {
    fakeApi(() =>
      apiError(403, 'ACCOUNT_SUSPENDED', {
        suspendedUntil: '2026-03-15T00:00:00.000Z',
        reasonCode: 'scam_fraud',
        appealUrl: 'https://app.example.com/appeal?token=abc123',
      }),
    );
    renderPage();
    await submit();
    expect(
      await screen.findByRole('heading', { name: /^Your account is suspended until .*2026/ }),
    ).toBeTruthy();
    expect(screen.getByText('Reason: Scam or fraud')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Appeal this decision' }).getAttribute('href')).toBe(
      '/appeal?token=abc123',
    );
    cleanup();
    vi.restoreAllMocks();

    fakeApi(() => apiError(403, 'ACCOUNT_BANNED', { reasonCode: 'spam', appealUrl: null }));
    renderPage();
    await submit();
    expect(await screen.findByRole('heading', { name: 'Your account is banned' })).toBeTruthy();
    expect(screen.getByText(/use the link in the email we sent you/)).toBeTruthy();
  });

  it('success goes to a same-origin next, and an unsafe next falls back to /home', async () => {
    fakeApi(() => json(200, { data: { user: sessionFor('member').user } }));
    renderPage('/sign-in?next=%2Fprojects');
    await submit();
    expect(await screen.findByRole('heading', { name: 'Projects page' })).toBeTruthy();
    cleanup();
    vi.restoreAllMocks();

    fakeApi(() => json(200, { data: { user: sessionFor('member').user } }));
    renderPage('/sign-in?next=%2F%2Fevil.com');
    await submit();
    expect(await screen.findByRole('heading', { name: 'Home page' })).toBeTruthy();
  });
});
