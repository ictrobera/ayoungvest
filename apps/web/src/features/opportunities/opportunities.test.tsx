import type { DeadlineLabelDto, OpportunitySummaryDto } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ROUTES } from '../../app/routes';
import { renderApp, setupAppTest } from '../../test/render-app';
import { sessionFor } from '../../test/session';

import { OpportunitiesPage } from './pages/OpportunitiesPage';

// The Opportunity Hub (PP1.10-S06a; OPP-03, OPP-05): cards with the deadline label, the toggles
// and the deadline window in the URL and the API call, filter chips, the empty states.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const listing = (over: Partial<OpportunitySummaryDto> = {}): OpportunitySummaryDto => ({
  id: '0190a000-0000-7000-8000-000000000001',
  title: 'Green Seed Grant',
  organizationName: 'Example Foundation',
  type: 'grant',
  eligibleGeography: { state: 'stated', value: ['east_africa'] },
  sectors: ['agritech'],
  stages: ['idea'],
  status: 'open',
  deadline: {
    at: '2027-01-31T20:59:59.000Z',
    timezone: 'Africa/Nairobi',
    dateOnly: true,
    unconfirmed: false,
    label: { kind: 'days_left', days: 12 },
  },
  verification: { verified: true, verifiedAt: '2026-11-25T09:00:00.000Z' },
  underReview: false,
  lastCheckedAt: '2026-11-25T09:00:00.000Z',
  ...over,
});
const page = (data: OpportunitySummaryDto[]) => ({ data: { data, total: data.length, page: 1 } });
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function Where() {
  return <output data-testid="url">{useLocation().search}</output>;
}

function show(path: string, answer: (q: URLSearchParams) => Response = () => json(200, page([]))) {
  const queries: URLSearchParams[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/opportunities')) {
      queries.push(url.searchParams);
      return answer(url.searchParams);
    }
    if (url.pathname.endsWith('/auth/session')) return json(200, { data: sessionFor('visitor') });
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
  renderApp(
    <Routes>
      <Route
        path={ROUTES.opportunities}
        element={
          <>
            <OpportunitiesPage />
            <Where />
          </>
        }
      />
    </Routes>,
    { path },
  );
  return queries;
}

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const cardOf = async () =>
  (await screen.findByRole('heading', { name: 'Green Seed Grant' })).closest('li')!;

describe('the labels on a card (S06b, D-422)', () => {
  it('verified: who checked it and when; who can apply; last checked', async () => {
    show('/opportunities', () => json(200, page([listing()])));
    const card = await cardOf();
    expect(within(card).getByText('Verified by curators on Nov 25, 2026')).toBeTruthy();
    expect(within(card).getByText('East Africa')).toBeTruthy();
    expect(within(card).getByText('Last checked: Nov 25, 2026')).toBeTruthy();
  });

  it('unverified, unconfirmed geography, closed and under review', async () => {
    const closed = listing({
      verification: { verified: false, verifiedAt: null },
      eligibleGeography: { state: 'unconfirmed', value: ['ET'] },
      status: 'closed',
      underReview: true,
    });
    show('/opportunities', () => json(200, page([closed])));
    const card = await cardOf();
    expect(
      within(card).getByText('Not yet verified — check the official source before applying.'),
    ).toBeTruthy();
    expect(within(card).getByText('Ethiopia')).toBeTruthy();
    expect(within(card).getByText('Unconfirmed — check the source')).toBeTruthy();
    expect(within(card).getByText('Under review')).toBeTruthy();
    expect(within(card).getByText('Closed')).toBeTruthy();
  });

  it("the deadline in the source's zone (end of day), and the reader's time when it differs", async () => {
    const other = zone === 'America/New_York' ? 'Asia/Tokyo' : 'America/New_York';
    show('/opportunities', () =>
      json(200, page([listing({ deadline: { ...listing().deadline, timezone: other } })])),
    );
    const card = await cardOf();
    expect(within(card).getByText(/^Deadline: .+ \(end of day, .+\)$/)).toBeTruthy();
    expect(within(card).getByText(/^Your time: /)).toBeTruthy();
  });

  it("no 'your time' line when the reader is in the source's zone", async () => {
    const same = { ...listing().deadline, timezone: zone, dateOnly: false };
    show('/opportunities', () => json(200, page([listing({ deadline: same })])));
    const card = await cardOf();
    expect(within(card).getByText(/^Deadline: .+, \d{2}:\d{2} /)).toBeTruthy();
    expect(within(card).queryByText(/^Your time: /)).toBeNull();
  });
});

describe('the Hub', () => {
  it('shows each listing with its organization, type and deadline label, linking to it', async () => {
    show('/opportunities', () => json(200, page([listing()])));
    const card = (await screen.findByRole('heading', { name: 'Green Seed Grant' })).closest('li')!;
    expect(within(card).getByRole('link', { name: 'Green Seed Grant' }).getAttribute('href')).toBe(
      '/opportunities/0190a000-0000-7000-8000-000000000001',
    );
    expect(within(card).getByText('Example Foundation · Grant')).toBeTruthy();
    expect(within(card).getByText('· 12 days left')).toBeTruthy();
    expect(screen.getByText('1 opportunity')).toBeTruthy();
  });

  it.each([
    [{ kind: 'rolling' }, 'Rolling deadline'],
    [{ kind: 'closed' }, 'Closed'],
    [{ kind: 'deadline_unconfirmed' }, 'Deadline unconfirmed'],
    [{ kind: 'closes_in_hours', hours: 5, today: true }, 'Closes today'],
    [{ kind: 'closes_in_hours', hours: 20, today: false }, 'Closes in 20 hours'],
    [{ kind: 'days_left', days: 1 }, '1 day left'],
  ] as [DeadlineLabelDto, string][])('labels %o as "%s"', async (label, text) => {
    show('/opportunities', () =>
      json(200, page([listing({ deadline: { ...listing().deadline, label } })])),
    );
    // After the deadline itself ("Deadline: … · 1 day left"), or alone when rolling.
    expect(
      await screen.findByText((content) => content === text || content === `· ${text}`),
    ).toBeTruthy();
  });

  it('sends the time zone, and the toggles and deadline window as API filters, kept in the URL', async () => {
    const queries = show('/opportunities');
    await screen.findByText('No open opportunities right now');
    expect(queries.at(-1)?.get('tz')).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    fireEvent.click(screen.getByRole('button', { name: 'Verified only' }));
    fireEvent.click(screen.getByRole('button', { name: 'Include closed' }));
    fireEvent.change(screen.getByLabelText('Closes within'), { target: { value: '30' } });
    await waitFor(() =>
      expect(screen.getByTestId('url').textContent).toBe(
        '?verifiedOnly=true&includeClosed=true&within=30',
      ),
    );
    await waitFor(() => {
      const last = queries.at(-1)!;
      expect([
        last.get('verifiedOnly'),
        last.get('status'),
        last.get('deadlineWithinDays'),
      ]).toEqual(['true', 'all', '30']);
    });
    expect(screen.getByRole('button', { name: /Closes within 30 days/ })).toBeTruthy();
  });

  it('regions and the country go to the API together as geographies', async () => {
    const queries = show('/opportunities?regions=east_africa&country=ET&sectors=agritech');
    await screen.findByText('No results');
    expect(queries.at(-1)?.get('geographies')).toBe('east_africa,ET');
    expect(queries.at(-1)?.get('sectors')).toBe('agritech');
    expect(screen.getByRole('button', { name: /East Africa/ })).toBeTruthy();
  });

  it('with nothing open and no search, says so; with filters, offers to clear them', async () => {
    show('/opportunities?types=grant');
    await screen.findByText('No results');
    // One on the chips, one in the empty state.
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' }).at(-1)!);
    expect(await screen.findByText('No open opportunities right now')).toBeTruthy();
  });
});

describe('"Include unverified" (S06b, D-422)', () => {
  it('members turn it on; it is saved at once', async () => {
    const saved: unknown[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input), 'http://x');
      if (url.pathname.endsWith('/auth/session')) return json(200, { data: sessionFor('member') });
      if (url.pathname.endsWith('/me/preferences/opportunities')) {
        if (init?.method === 'PUT') {
          saved.push(JSON.parse(String(init.body)));
          return json(200, { data: { includeUnverified: true } });
        }
        return json(200, { data: { includeUnverified: false } });
      }
      return json(200, page([]));
    });
    renderApp(
      <Routes>
        <Route path={ROUTES.opportunities} element={<OpportunitiesPage />} />
      </Routes>,
      { path: '/opportunities' },
    );
    const toggle = await screen.findByRole('switch', {
      name: 'Include unverified opportunities in my suggestions',
    });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    await waitFor(() => expect(saved).toEqual([{ includeUnverified: true }]));
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('true'));
  });

  it('visitors get no toggle', async () => {
    show('/opportunities');
    await screen.findByText('No open opportunities right now');
    expect(screen.queryByRole('switch')).toBeNull();
  });
});
