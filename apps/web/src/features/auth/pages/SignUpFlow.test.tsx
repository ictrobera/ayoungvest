import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { StrictMode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { CheckEmailPage } from './CheckEmailPage';
import { SignUpPage } from './SignUpPage';
import { VerifyEmailPage } from './VerifyEmailPage';

import { ROUTES } from '@/app/routes';
import { createQueryClient } from '@/shared/api/query-client';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';

// Sign-up, check-email and verify pages (PP1.1-S11, D-245).

const ONBOARDING = 'Onboarding page';
const TOKEN = 'a'.repeat(43);

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const DOCS = [
  { type: 'terms', version: '0', url: '/legal/terms' },
  { type: 'privacy', version: '0', url: '/legal/privacy' },
  { type: 'code_of_conduct', version: '0', url: '/legal/conduct' },
];

function fakeApi(handlers: Record<string, () => Response>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/auth/session')) return json(200, { data: sessionFor('visitor') });
    if (url.includes('/legal/current')) return json(200, { data: DOCS });
    for (const [path, reply] of Object.entries(handlers)) if (url.endsWith(path)) return reply();
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
}

function renderAt(path: string, state?: unknown) {
  render(
    <StrictMode>
      <QueryClientProvider client={createQueryClient()}>
        <ThemeProvider>
          <I18nextProvider i18n={i18next}>
            <MemoryRouter initialEntries={[{ pathname: path.split('?')[0]!, state }]}>
              <Routes>
                <Route path={ROUTES.signUp} element={<SignUpPage />} />
                <Route path={ROUTES.checkEmail} element={<CheckEmailPage />} />
                <Route path={ROUTES.verifyEmail} element={<VerifyEmailPage />} />
                <Route path={ROUTES.onboarding} element={<h1>{ONBOARDING}</h1>} />
              </Routes>
            </MemoryRouter>
          </I18nextProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}

describe('VerifyEmailPage (PP1.1-S11)', () => {
  it('verifies once even under StrictMode, removes the token from the URL, opens onboarding', async () => {
    window.history.replaceState(null, '', `/verify-email?token=${TOKEN}`);
    const api = fakeApi({
      '/auth/verify-email': () =>
        json(200, { data: { verified: true, user: sessionFor('member').user } }),
    });
    renderAt('/verify-email');
    // Lazy pages under full-suite load can take over a second (as in router.test.tsx).
    expect(
      await screen.findByRole('heading', { name: ONBOARDING }, { timeout: 5000 }),
    ).toBeTruthy();
    const calls = api.mock.calls.filter(([url]) => String(url).endsWith('/auth/verify-email'));
    expect(calls).toHaveLength(1);
    expect(window.location.search).toBe('');
  });

  it('an expired link shows the approved message and a resend form', async () => {
    window.history.replaceState(null, '', `/verify-email?token=${TOKEN}`);
    fakeApi({
      '/auth/verify-email': () =>
        json(410, { error: { code: 'TOKEN_EXPIRED', message: 'x', requestId: 'r' } }),
    });
    renderAt('/verify-email');
    expect(
      await screen.findByRole('heading', {
        name: 'This link has expired. You can ask for a new one from the sign-in page.',
      }),
    ).toBeTruthy();
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Resend verification email' })).toBeTruthy();
  });
});

describe('CheckEmailPage (PP1.1-S11)', () => {
  it('shows the same approved text whatever the account, with the email from navigation state', async () => {
    fakeApi({});
    renderAt('/check-email', { email: 'abebe@example.com' });
    expect(
      await screen.findByText('We sent an email to abebe@example.com. Open it to continue.'),
    ).toBeTruthy();
    cleanup();
    renderAt('/check-email');
    expect(await screen.findByText('We sent you an email. Open it to continue.')).toBeTruthy();
  });
});

describe('SignUpPage (PP1.1-S11)', () => {
  it('documents changed during sign-up: the boxes clear and the approved message shows', async () => {
    fakeApi({
      '/auth/sign-up': () =>
        json(422, {
          error: {
            code: 'LEGAL_ACCEPTANCE_REQUIRED',
            message: 'x',
            requestId: 'r',
            details: { current: DOCS },
          },
        }),
    });
    renderAt('/sign-up');
    await screen.findByRole('checkbox', { name: /Terms of Service/ });
    fireEvent.input(screen.getByLabelText('Name'), { target: { value: 'Abebe' } });
    fireEvent.input(screen.getByLabelText('Email'), { target: { value: 'abebe@example.com' } });
    fireEvent.input(screen.getByLabelText('Password'), { target: { value: 'long enough pass' } });
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
    await waitFor(() =>
      expect(
        screen.getAllByRole('checkbox').every((b) => b.getAttribute('data-state') === 'checked'),
      ).toBe(true),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(
      await screen.findByText(
        'Our legal documents were updated. Please review and accept them again.',
      ),
    ).toBeTruthy();
    const states = screen.getAllByRole('checkbox').map((b) => b.getAttribute('data-state'));
    expect(states).toEqual(['unchecked', 'unchecked', 'unchecked', 'checked']); // hosting stays
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('abebe@example.com');
  });
});
