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

describe('the Hub', () => {
  it('shows each listing with its organization, type and deadline label, linking to it', async () => {
    show('/opportunities', () => json(200, page([listing()])));
    const card = (await screen.findByRole('heading', { name: 'Green Seed Grant' })).closest('li')!;
    expect(within(card).getByRole('link', { name: 'Green Seed Grant' }).getAttribute('href')).toBe(
      '/opportunities/0190a000-0000-7000-8000-000000000001',
    );
    expect(within(card).getByText('Example Foundation · Grant')).toBeTruthy();
    expect(within(card).getByText('12 days left')).toBeTruthy();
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
    expect(await screen.findByText(text)).toBeTruthy();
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
