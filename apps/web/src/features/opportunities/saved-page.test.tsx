import type { OpportunitySummaryDto, SavedOpportunityDto } from '@ayoungvest/shared';
import { cleanup, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ROUTES } from '../../app/routes';
import { renderApp, setupAppTest } from '../../test/render-app';
import { sessionFor } from '../../test/session';

import { SavedOpportunitiesPage } from './pages/SavedOpportunitiesPage';

// Saved opportunities (PP1.10-S07b; OPP-06; A-8): soonest confirmed deadline first, then rolling
// and unconfirmed, then closed, then those no longer available; the empty state.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const card = (title: string, over: Partial<OpportunitySummaryDto> = {}): OpportunitySummaryDto => ({
  id: `0190a000-0000-7000-8000-${title.length.toString().padStart(12, '0')}`,
  title,
  organizationName: 'Example Foundation',
  type: 'grant',
  eligibleGeography: { state: 'stated', value: ['global'] },
  sectors: ['agritech'],
  stages: ['idea'],
  status: 'open',
  deadline: {
    at: '2027-01-31T20:59:59.000Z',
    timezone: 'Africa/Nairobi',
    dateOnly: true,
    unconfirmed: false,
    label: { kind: 'days_left', days: 60 },
  },
  verification: { verified: true, verifiedAt: '2026-11-25T09:00:00.000Z' },
  underReview: false,
  lastCheckedAt: '2026-11-25T09:00:00.000Z',
  ...over,
});
const saved = (listing: OpportunitySummaryDto): SavedOpportunityDto => ({
  id: listing.id,
  available: true,
  savedAt: '2026-11-30T00:00:00.000Z',
  listing,
});
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function show(rows: SavedOpportunityDto[]) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/auth/session')) return json(200, { data: sessionFor('member') });
    if (url.pathname.endsWith('/me/saved-opportunities')) return json(200, { data: rows });
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
  renderApp(
    <Routes>
      <Route path={ROUTES.savedOpportunities} element={<SavedOpportunitiesPage />} />
    </Routes>,
    { path: ROUTES.savedOpportunities },
  );
}

describe('saved opportunities', () => {
  it('orders by soonest confirmed deadline, then rolling, then closed, then unavailable', async () => {
    const later = card('Later grant', {
      deadline: { ...card('x').deadline, at: '2027-06-01T20:59:59.000Z' },
    });
    const sooner = card('Sooner', {
      deadline: { ...card('x').deadline, at: '2026-12-20T20:59:59.000Z' },
    });
    const rolling = card('Rolling fund', {
      deadline: {
        at: null,
        timezone: null,
        dateOnly: false,
        unconfirmed: false,
        label: { kind: 'rolling' },
      },
    });
    const closed = card('Closed call here', { status: 'closed' });
    show([
      {
        id: '0190a000-0000-7000-8000-00000000ffff',
        available: false,
        savedAt: '2026-12-01T00:00:00Z',
      },
      saved(closed),
      saved(rolling),
      saved(later),
      saved(sooner),
    ]);
    await screen.findByRole('link', { name: 'Sooner' });
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items.map((li) => li.querySelector('h2')?.textContent ?? li.textContent)).toEqual([
      'Sooner',
      'Later grant',
      'Rolling fund',
      'Closed call here',
      'No longer availableRemove from saved',
    ]);
  });

  it('with nothing saved, explains and links to the Hub', async () => {
    show([]);
    expect(await screen.findByText('No saved opportunities yet')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Explore opportunities' }).getAttribute('href')).toBe(
      '/opportunities',
    );
  });
});
