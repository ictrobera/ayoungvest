import type { Profile } from '@ayoungvest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { resetOnboardingRedirect } from '@/app/guards/RequireOnboarding';
import { routes } from '@/app/router';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';

// The onboarding wizard and its guard (PP1.3-S09/S10, ACC-07, D-261, D-263): skippable steps, the step in
// the URL, a save per step, Finish completes and opens the profile, one redirect per app load.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  resetOnboardingRedirect();
  vi.restoreAllMocks();
});
// The wizard is a lazy chunk; under full-suite load it can take seconds (see router.test.tsx).
vi.setConfig({ testTimeout: 20_000 });
const SLOW = { timeout: 15_000 };

const ME = '0190a000-0000-7000-8000-000000000001';
const PROFILE: Profile = {
  userId: ME,
  displayName: 'Test Member',
  headline: null,
  bio: null,
  statusLine: null,
  countryCode: null,
  city: null,
  avatarUrl: null,
  tags: { role: [], interest: [], sector: [], lookingFor: [], canHelpWith: [] },
  languages: [],
  skills: [],
  links: [],
  experiences: [],
  educations: [],
  publications: [],
  projects: [],
  visibility: 'members',
  onboardingCompleted: false,
};

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

type Call = { method: string; path: string; body: unknown };

/** A member who hasn't onboarded; completing flips the session. `patch` answers PATCH /me/profile. */
function fakeApi(patch: (body: unknown) => Response = () => json(200, { data: PROFILE })) {
  const calls: Call[] = [];
  let completed = false;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://localhost');
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const path = url.pathname.replace('/api/v1', '');
    if (method !== 'GET') calls.push({ method, path, body });
    if (path === '/auth/session') {
      const session = sessionFor('member');
      return json(200, {
        data: { ...session, user: { ...session.user!, id: ME, onboardingCompleted: completed } },
      });
    }
    if (path === '/me/profile' && method === 'GET') return json(200, { data: PROFILE });
    if (path === `/profiles/${ME}`) return json(200, { data: PROFILE });
    if (path === '/me/profile' && method === 'PATCH') return patch(body);
    if (path === '/me/onboarding/complete') {
      completed = true;
      return json(204);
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
          <RouterProvider router={router} />
        </I18nextProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return router;
}

const button = (name: string) => screen.getByRole('button', { name });
const stepTitle = (name: string) => screen.findByRole('heading', { level: 2, name }, SLOW);

describe('onboarding wizard', () => {
  it('sends a member who has not onboarded to step 1 of 8', async () => {
    fakeApi();
    const router = open('/home');
    await stepTitle('What do you do?');
    expect(router.state.location.pathname).toBe('/onboarding');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Set up your profile');
    expect(screen.getByText('Step 1 of 8')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('Next saves only that step, moves on in the URL, and Back keeps the choice', async () => {
    const calls = fakeApi((body) =>
      json(200, { data: { ...PROFILE, tags: { ...PROFILE.tags, role: ['founder'] } }, body }),
    );
    const router = open('/onboarding');
    await stepTitle('What do you do?');
    fireEvent.click(button('Founder'));
    fireEvent.click(button('Continue'));
    await stepTitle('Where are you based?');
    expect(calls).toEqual([
      { method: 'PATCH', path: '/me/profile', body: { tags: { role: ['founder'] } } },
    ]);
    expect(router.state.location.search).toBe('?step=2');
    expect(screen.getByText('Step 2 of 8')).toBeTruthy();
    // R4-F2: the new step takes focus on its heading, not the top of the page. The heading shows
    // a render before the effect that focuses it runs, so wait for the focus (D-636).
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 2, name: 'Where are you based?' }),
      ),
    );

    fireEvent.click(button('Back'));
    await stepTitle('What do you do?');
    expect(button('Founder').getAttribute('aria-pressed')).toBe('true');
  });

  it('a failed save shows the message and stays on the step with the values', async () => {
    fakeApi(() => json(500, { error: { code: 'INTERNAL_ERROR', message: 'x', requestId: 'r' } }));
    open('/onboarding');
    await stepTitle('What do you do?');
    fireEvent.click(button('Founder'));
    fireEvent.click(button('Continue'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Something went wrong on our side. Please try again.',
    );
    expect(screen.getByText('Step 1 of 8')).toBeTruthy();
    expect(button('Founder').getAttribute('aria-pressed')).toBe('true');
  });

  it('skipping every step and pressing Finish completes onboarding and opens the profile (D-264)', async () => {
    const calls = fakeApi();
    const router = open('/onboarding?step=7');
    await stepTitle('What are you looking for, and how can you help?');
    fireEvent.click(button('Skip for now'));
    await stepTitle('Who can see your profile?');
    expect(screen.getByText('Step 8 of 8')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    fireEvent.click(button('Skip for now'));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/u/${ME}`), SLOW);
    expect(calls).toEqual([{ method: 'POST', path: '/me/onboarding/complete', body: undefined }]);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Test Member' }, SLOW),
    ).toBeTruthy();
  });

  it('an out-of-range ?step= shows the nearest step', async () => {
    fakeApi();
    open('/onboarding?step=99');
    await stepTitle('Who can see your profile?');
    expect(button('Finish setup')).toBeTruthy();
  });

  it('goals save both kinds together', async () => {
    const calls = fakeApi();
    open('/onboarding?step=7');
    await stepTitle('What are you looking for, and how can you help?');
    fireEvent.click(button('Co-founder'));
    fireEvent.click(button('Mentoring'));
    fireEvent.click(button('Continue'));
    await stepTitle('Who can see your profile?');
    expect(calls[0]?.body).toEqual({
      tags: { lookingFor: ['co_founder'], canHelpWith: ['mentoring'] },
    });
  });

  it('visibility: Members only is preselected; Finish records the choice, then completes (D-263)', async () => {
    const calls = fakeApi();
    const router = open('/onboarding?step=8');
    await stepTitle('Who can see your profile?');
    const members = screen.getByRole('radio', { name: 'Members only' });
    expect(members.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'Public' }).getAttribute('aria-checked')).toBe(
      'false',
    );
    expect(screen.getByRole('radiogroup', { name: 'Profile visibility' })).toBeTruthy();
    fireEvent.click(button('Finish setup'));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/u/${ME}`), SLOW);
    expect(calls).toEqual([
      {
        method: 'PATCH',
        path: '/me/profile',
        body: { visibility: 'members', confirmVisibility: true },
      },
      { method: 'POST', path: '/me/onboarding/complete', body: undefined },
    ]);
  });

  it('choosing Public sends public', async () => {
    const calls = fakeApi();
    open('/onboarding?step=8');
    await stepTitle('Who can see your profile?');
    fireEvent.click(screen.getByRole('radio', { name: 'Public' }));
    fireEvent.click(button('Finish setup'));
    await waitFor(() => expect(calls).toHaveLength(2), SLOW);
    expect(calls[0]?.body).toEqual({ visibility: 'public', confirmVisibility: true });
  });
});

describe('redirect until done (A-8)', () => {
  it('redirects once per app load, then lets the member go anywhere', async () => {
    fakeApi();
    const router = open('/settings');
    await stepTitle('What do you do?');
    expect(router.state.location.pathname).toBe('/onboarding');
    void router.navigate('/settings');
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' }, SLOW)).toBeTruthy();
  });

  it('a member who has onboarded is never redirected', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      json(200, { data: sessionFor('member') }),
    );
    const router = open('/home');
    expect(await screen.findByRole('heading', { level: 1, name: 'Home' }, SLOW)).toBeTruthy();
    expect(router.state.location.pathname).toBe('/home');
  });
});
