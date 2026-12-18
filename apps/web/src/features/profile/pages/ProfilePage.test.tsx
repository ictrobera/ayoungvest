import type { Profile, ProfileProjectDto } from '@ayoungvest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor, type TestRole } from '../../../test/session';
import { resolveProfileParam } from '../resolve-param';

import { routes } from '@/app/router';
import { formatMonth } from '@/shared/lib/format';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';

// The profile page (PP1.3-S11, PRF-01/02/06, D-264): what each viewer sees, noindex, the link
// copy, months in the chosen calendar, and the /profile redirect.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.head.querySelectorAll('meta[name="robots"]').forEach((tag) => tag.remove());
});
vi.setConfig({ testTimeout: 20_000 });
const SLOW = { timeout: 15_000 };

const ID = '0190a000-0000-7000-8000-0000000000aa';
const ME = '0190a000-0000-7000-8000-0000000000bb';
const PROFILE: Profile = {
  userId: ID,
  displayName: 'Hanna Girma',
  headline: 'Builds irrigation sensors',
  bio: 'Engineer from Hawassa.',
  statusLine: null,
  countryCode: 'ET',
  city: 'Hawassa',
  avatarUrl: null,
  tags: { role: ['founder'], interest: [], sector: ['agritech'], lookingFor: [], canHelpWith: [] },
  languages: [{ code: 'am', proficiency: 'native' }],
  skills: ['Embedded systems'],
  links: [{ label: 'Website', url: 'https://example.com' }],
  experiences: [
    {
      id: 'x1',
      title: 'Lead engineer',
      organization: 'Sensa',
      countryCode: null,
      startDate: '2024-03',
      endDate: null,
      isCurrent: true,
      description: null,
    },
  ],
  educations: [],
  publications: [],
  projects: [],
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const notFound = () =>
  json(404, { error: { code: 'PROFILE_NOT_FOUND', message: 'x', requestId: 'r' } });

const projects: { items: ProfileProjectDto[]; sent: unknown[] } = { items: [], sent: [] };

function open(path: string, as: TestRole, answer: () => Response, calendar = 'gregorian') {
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith('/auth/session')) {
      const session = sessionFor(as);
      const user = session.user && { ...session.user, id: ME, calendar };
      return json(200, { data: { ...session, user } });
    }
    // Profile projects and the hide switch (PP1.7-S11).
    if (url.endsWith('/projects')) return json(200, { data: projects.items });
    if (url.includes('/profile-visibility')) {
      projects.sent.push(JSON.parse(String(init?.body)) as unknown);
      return new Response(null, { status: 204 });
    }
    if (url.includes('/profiles/')) return answer();
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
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
  return { router, fetch };
}

const noindex = () => document.head.querySelector('meta[name="robots"]')?.getAttribute('content');
const heading = (name: string) => screen.findByRole('heading', { level: 1, name }, SLOW);

describe('profile page', () => {
  it('a visitor sees a public profile with every part, and it may be indexed', async () => {
    open(`/u/${ID}`, 'visitor', () => json(200, { data: PROFILE }));
    await heading('Hanna Girma');
    expect(screen.getByText('Builds irrigation sensors')).toBeTruthy();
    expect(screen.getByText('Hawassa, Ethiopia')).toBeTruthy();
    expect(screen.getByText('Engineer from Hawassa.')).toBeTruthy();
    expect(screen.getByText('Founder')).toBeTruthy();
    expect(screen.getByText('Agriculture and food')).toBeTruthy();
    expect(screen.getByText('Amharic (Native)')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Website' }).getAttribute('rel')).toContain('nofollow');
    expect(screen.getByText('Mar 2024 – Present')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Projects' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Activity' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy profile link' })).toBeNull();
    expect(screen.queryByRole('link', { name: /Edit profile/ })).toBeNull();
    await waitFor(() => expect(document.title).toBe('Hanna Girma — AyoungVest'));
    expect(noindex()).toBeUndefined();
  });

  it.each([
    ['members-only or unknown', `/u/${ID}`],
    ['not an ID', '/u/someone'],
  ])(
    'a visitor opening a %s profile gets the sign-in prompt, no data, noindex',
    async (_, path) => {
      open(path, 'visitor', notFound);
      await heading('Sign in to see this profile');
      expect(screen.queryByText('Hanna Girma')).toBeNull();
      const link = within(screen.getByRole('main')).getByRole('link', { name: 'Sign in' });
      expect(link.getAttribute('href')).toBe(`/sign-in?next=${encodeURIComponent(path)}`);
      expect(noindex()).toBe('noindex');
    },
  );

  it('a member opening a hidden or unknown profile gets "Page not found"', async () => {
    open(`/u/${ID}`, 'member', notFound);
    await heading('Page not found');
    expect(noindex()).toBe('noindex');
  });

  it('months follow the chosen calendar (A-10)', async () => {
    open(`/u/${ID}`, 'member', () => json(200, { data: PROFILE }), 'ethiopian');
    await heading('Hanna Girma');
    expect(screen.getByText('Megabit 2016 E.C. – Present')).toBeTruthy();
  });

  it('the owner gets Edit profile and copies their profile link', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    open(`/u/${ME}`, 'member', () => json(200, { data: { ...PROFILE, userId: ME } }));
    await heading('Hanna Girma');
    expect(screen.getByRole('link', { name: 'Edit profile' }).getAttribute('href')).toBe(
      '/profile/edit',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Copy profile link' }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/u/${ME}`),
    );
  });

  it('without clipboard access, the link is shown in a field instead', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    open(`/u/${ME}`, 'member', () => json(200, { data: { ...PROFILE, userId: ME } }));
    await heading('Hanna Girma');
    fireEvent.click(screen.getByRole('button', { name: 'Copy profile link' }));
    const field = await screen.findByRole('textbox', { name: 'Your profile link' });
    expect((field as HTMLInputElement).value).toBe(`${window.location.origin}/u/${ME}`);
  });

  it('[PRF-03, D-i] projects: role, contribution and Archived; only the member sees Hidden and the switch', async () => {
    const PID = '0190a000-0000-7000-8000-0000000000cc';
    projects.items = [
      {
        project: { id: PID, title: 'Soil sensors', summary: 'Sensors.' },
        permission: 'editor',
        roleTitle: 'Hardware lead',
        contribution: 'Field tests',
        archived: true,
      },
    ];
    open(`/u/${ID}`, 'member', () => json(200, { data: PROFILE }));
    expect(await screen.findByText('Field tests', {}, { timeout: 15_000 })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Soil sensors' })).toBeTruthy();
    expect(screen.queryByRole('switch', { name: 'Show on my profile' })).toBeNull();
    cleanup();
    projects.items = [{ ...projects.items[0]!, hiddenOnProfile: true }];
    projects.sent = [];
    open(`/u/${ME}`, 'member', () => json(200, { data: { ...PROFILE, userId: ME } }));
    expect(
      await screen.findByText('Hidden from your profile', {}, { timeout: 15_000 }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'Show on my profile' }));
    await waitFor(() => expect(projects.sent).toEqual([{ hiddenOnProfile: false }]));
    projects.items = [];
  });

  it("[UX-F3, D-643] your own empty Projects offers a labelled Post a project; others' do not", async () => {
    projects.items = [];
    open(`/u/${ME}`, 'member', () => json(200, { data: { ...PROFILE, userId: ME } }));
    const own = await screen.findByText('Projects you create or join appear here.', {}, SLOW);
    const link = within(own.parentElement!).getByRole('link', { name: 'Post a project' });
    expect(link.getAttribute('href')).toBe('/projects/new');
    cleanup();
    open(`/u/${ID}`, 'member', () => json(200, { data: PROFILE }));
    const other = await screen.findByText('No projects to show yet.', {}, SLOW);
    expect(within(other.parentElement!).queryByRole('link')).toBeNull();
  });

  it('/profile opens your own profile', async () => {
    const { router } = open('/profile', 'member', () =>
      json(200, { data: { ...PROFILE, userId: ME } }),
    );
    await waitFor(() => expect(router.state.location.pathname).toBe(`/u/${ME}`), SLOW);
    expect(within(await heading('Hanna Girma')).getByText('Hanna Girma')).toBeTruthy();
  });
});

describe('profile addresses and months', () => {
  it('takes user IDs only, for now (A-3)', () => {
    expect(resolveProfileParam(ID.toUpperCase())).toBe(ID);
    expect(resolveProfileParam('someone')).toBeNull();
    expect(resolveProfileParam(undefined)).toBeNull();
  });

  it('formats YYYY-MM as month and year in either calendar', () => {
    const t = (key: string, values?: Record<string, unknown>) =>
      key === 'common:dates.ethiopianMonthYear'
        ? `${String(values?.month)} ${String(values?.year)} ${String(values?.era)}`
        : key.split('.').pop()!;
    expect(formatMonth('2024-03', { locale: 'en', t })).toBe('Mar 2024');
    expect(formatMonth('2024-03', { locale: 'en', calendar: 'ethiopian', t })).toBe('7 2016 era');
    expect(formatMonth('nope', { locale: 'en', t })).toBe('');
  });
});
