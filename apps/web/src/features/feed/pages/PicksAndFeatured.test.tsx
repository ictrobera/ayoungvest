import type { FeaturedProjectDto, FeedPicksDto } from '@ayoungvest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor, type TestRole } from '../../../test/session';

import { routes } from '@/app/router';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';

// Empty-feed picks, the featured criteria page and the admin "Featured projects" section
// (PP1.8-S18, NET-06, PRJ-14; D-355, D-360).

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
vi.setConfig({ testTimeout: 30_000 });
const SLOW = { timeout: 20_000 };

const P1 = '0190a3b4-0000-7000-8000-0000000000c1';
const P2 = '0190a3b4-0000-7000-8000-0000000000c2';
const PICKS: FeedPicksDto = {
  hide: false,
  members: [
    { id: 'liya', displayName: 'Liya', avatarUrl: null, fallback: false },
    { id: 'abel', displayName: 'Abel', avatarUrl: null, fallback: true },
  ],
  featured: [{ id: P1, title: 'Soil sensors', summary: 'Cheap sensors.' }],
  projects: [{ id: P2, title: 'Mobile savings', summary: 'Group savings.', fallback: false }],
  opportunities: [],
};
const PINS: FeaturedProjectDto[] = [
  {
    projectId: P1,
    title: 'Soil sensors',
    pinnedAt: '2026-11-01T00:00:00.000Z',
    reviewAt: '2026-12-01T00:00:00.000Z',
    eligible: true,
  },
  {
    projectId: P2,
    title: 'Mobile savings',
    pinnedAt: '2026-10-20T00:00:00.000Z',
    reviewAt: '2026-11-19T00:00:00.000Z',
    eligible: false,
  },
];
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const failure = (status: number, code: string, details?: object) =>
  json(status, { error: { code, message: 'x', requestId: 'r', ...(details && { details }) } });

function open(
  path: string,
  options: { as?: TestRole; picks?: FeedPicksDto; pin?: () => Response } = {},
) {
  const sent: { method: string; url: string }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/auth/session'))
      return json(200, { data: sessionFor(options.as ?? 'member') });
    if (url.endsWith('/feed/picks')) return json(200, { data: options.picks ?? PICKS });
    if (url.endsWith('/feed')) return json(200, { data: [], nextCursor: null });
    if (url.endsWith('/admin/featured-projects')) return json(200, { data: PINS });
    if (method !== 'GET') {
      sent.push({ method, url });
      if (method === 'PUT' && url.includes('/admin/featured-projects/') && options.pin) {
        return options.pin();
      }
      return method === 'PUT' && url.includes('/admin/')
        ? json(200, { data: { reviewAt: '2026-12-13T00:00:00.000Z' } })
        : new Response(null, { status: 204 });
    }
    return failure(404, 'NOT_FOUND');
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
  return sent;
}

describe('[NET-06] empty-feed picks', () => {
  it('people, featured projects with the criteria link, and projects; following one is sent', async () => {
    const sent = open('/home');
    const picks = await screen.findByRole('region', { name: 'Find people and projects' }, SLOW);
    expect(within(picks).getByText('People you might follow')).toBeTruthy();
    expect(within(picks).getAllByText('Active on AyoungVest')).toHaveLength(1);
    expect(within(picks).getByText('Featured by the AyoungVest team')).toBeTruthy();
    expect(
      within(picks)
        .getByRole('link', { name: 'How we choose featured projects' })
        .getAttribute('href'),
    ).toBe('/about/featured');
    const row = within(picks).getByRole('link', { name: 'Mobile savings' }).closest('li')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Follow' }));
    await waitFor(() => expect(sent[0]!.url).toContain(`/follows/project/${P2}`));
  });

  it('hidden once the member follows 5 or more', async () => {
    open('/home', {
      picks: { hide: true, members: [], featured: [], projects: [], opportunities: [] },
    });
    expect(await screen.findByText('Your feed is quiet for now', {}, SLOW)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Find people and projects' })).toBeNull();
  });
});

describe('[PRJ-14] featured projects', () => {
  it('the criteria page is open to visitors and says it is not an endorsement', async () => {
    open('/about/featured', { as: 'visitor' });
    expect(
      await screen.findByRole('heading', { name: 'How we choose featured projects' }, SLOW),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Being featured is not an endorsement, verification or investment recommendation by AyoungVest.',
      ),
    ).toBeTruthy();
  });

  it('admins see the pins (one no longer qualifies), pin by link and unpin', async () => {
    const sent = open('/admin/featured', { as: 'admin' });
    expect(await screen.findByRole('heading', { name: 'Featured projects' }, SLOW)).toBeTruthy();
    expect(await screen.findByText('Not shown: no longer qualifies')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Project link or ID'), {
      target: { value: `https://ayoungvest.com/projects/${P2}` },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Pin project' }));
    await waitFor(() => expect(sent[0]).toMatchObject({ method: 'PUT' }));
    expect(sent[0]!.url).toContain(`/admin/featured-projects/${P2}`);
    fireEvent.click(screen.getByRole('button', { name: 'Unpin Soil sensors' }));
    await waitFor(() => expect(sent[1]).toMatchObject({ method: 'DELETE' }));
  });

  it('the server’s reasons are shown in words; text without an ID is caught first', async () => {
    const sent = open('/admin/featured', {
      as: 'admin',
      pin: () => failure(409, 'FEATURED_FULL', { cap: 10 }),
    });
    const field = await screen.findByLabelText('Project link or ID', {}, SLOW);
    fireEvent.change(field, { target: { value: 'soil sensors' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pin project' }));
    expect(await screen.findByText('Paste a project link or its ID.')).toBeTruthy();
    expect(sent).toHaveLength(0);
    fireEvent.change(field, { target: { value: P1 } });
    fireEvent.click(screen.getByRole('button', { name: 'Pin project' }));
    expect(
      await screen.findByText('You can feature up to 10 projects. Unpin one first.'),
    ).toBeTruthy();
  });

  it('members never reach the admin section', async () => {
    open('/admin/featured');
    await waitFor(
      () => expect(screen.queryByRole('heading', { name: 'Featured projects' })).toBeNull(),
      SLOW,
    );
  });
});
