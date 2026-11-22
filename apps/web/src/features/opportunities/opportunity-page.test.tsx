import type { OpportunityDto } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ROUTES } from '../../app/routes';
import { renderApp, setupAppTest } from '../../test/render-app';
import { sessionFor, type TestRole } from '../../test/session';

import { OpportunityPage } from './pages/OpportunityPage';

// The listing page (PP1.10-S07a; OPP-01–04, OPP-06; D-422 A-4, A-5): every field as stated,
// unconfirmed or not stated; the source and apply links; "Closed"; Save for members, sign-in for
// visitors; anything not public is "not found".

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ID = '0190a000-0000-7000-8000-000000000001';
const listing = (over: Partial<OpportunityDto> = {}): OpportunityDto => ({
  id: ID,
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
  sourceUrl: 'https://example.org/calls/green-seed',
  applicationUrl: { state: 'stated', value: 'https://apply.example.org/green-seed' },
  description: { state: 'stated', value: 'Seed funding for farmers.' },
  eligibility: { state: 'not_stated', value: null },
  benefits: { state: 'unconfirmed', value: 'USD 10,000' },
  requirements: { state: 'stated', value: 'A short proposal.' },
  publicationDate: { state: 'not_stated', value: null },
  fullTextPermitted: false,
  closedAt: null,
  ...over,
});
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function show(as: TestRole, detail: () => Response) {
  const calls: { method: string; path: string }[] = [];
  const saved = new Set<string>();
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://x');
    calls.push({ method: init?.method ?? 'GET', path: url.pathname });
    if (url.pathname.endsWith('/auth/session')) return json(200, { data: sessionFor(as) });
    if (url.pathname.endsWith('/me/saved-opportunities')) {
      const rows = [...saved].map((id) => ({
        id,
        available: false,
        savedAt: '2026-12-01T00:00:00Z',
      }));
      return json(200, { data: rows });
    }
    if (url.pathname.includes('/me/saved-opportunities/')) {
      if (init?.method === 'PUT') saved.add(ID);
      else saved.delete(ID);
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith(`/opportunities/${ID}`)) return detail();
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
  renderApp(
    <Routes>
      <Route path={`${ROUTES.opportunities}/:id`} element={<OpportunityPage />} />
    </Routes>,
    { path: `/opportunities/${ID}` },
  );
  return calls;
}

describe('the listing page', () => {
  it('shows each field as stated, unconfirmed or not stated, with the labels', async () => {
    show('visitor', () => json(200, { data: listing() }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Green Seed Grant' })).toBeTruthy();
    expect(screen.getByText('Seed funding for farmers.')).toBeTruthy();
    expect(screen.getByText('USD 10,000')).toBeTruthy();
    expect(screen.getByText('Unconfirmed — check the source')).toBeTruthy();
    expect(screen.getAllByText('Not stated by source')).toHaveLength(2); // eligibility, published
    expect(screen.getByText('Verified by curators on Nov 25, 2026')).toBeTruthy();
    expect(screen.getByText('Read the full details on the official source')).toBeTruthy();
  });

  it('links to the source and to apply there, in a new tab with the safe rel rules', async () => {
    show('visitor', () => json(200, { data: listing() }));
    const source = await screen.findByRole('link', { name: 'View source' });
    expect(source.getAttribute('href')).toBe('https://example.org/calls/green-seed');
    expect(source.getAttribute('target')).toBe('_blank');
    expect(source.getAttribute('rel')).toBe('noopener noreferrer nofollow ugc');
    expect(screen.getByRole('link', { name: 'Apply on their site' }).getAttribute('href')).toBe(
      'https://apply.example.org/green-seed',
    );
  });

  it('a closed listing says so and offers no apply link; full text drops the "read more" link', async () => {
    show('visitor', () =>
      json(200, {
        data: listing({
          status: 'closed',
          closedAt: '2026-12-01T00:00:00.000Z',
          fullTextPermitted: true,
        }),
      }),
    );
    expect(await screen.findByText('This opportunity is closed')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Apply on their site' })).toBeNull();
    expect(screen.queryByText('Read the full details on the official source')).toBeNull();
  });

  it('visitors save by signing in first, coming back here', async () => {
    show('visitor', () => json(200, { data: listing() }));
    const save = await screen.findByRole('link', { name: 'Save' });
    expect(save.getAttribute('href')).toBe(
      `/sign-in?next=${encodeURIComponent(`/opportunities/${ID}`)}`,
    );
  });

  it('members save and unsave at once (A-5)', async () => {
    const calls = show('member', () => json(200, { data: listing() }));
    const save = await screen.findByRole('button', { name: 'Save' });
    // Disabled until the member's saved list has loaded.
    await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(save);
    const saved = await screen.findByRole('button', { name: 'Remove from saved' });
    expect(saved.getAttribute('aria-pressed')).toBe('true');
    await waitFor(() =>
      expect(calls).toContainEqual({ method: 'PUT', path: `/api/v1/me/saved-opportunities/${ID}` }),
    );
  });

  it('[A-4] anything not public is "not found"', async () => {
    show('visitor', () =>
      json(404, { error: { code: 'OPPORTUNITY_NOT_FOUND', message: 'x', requestId: 'r' } }),
    );
    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy();
    expect(screen.queryByText('Green Seed Grant')).toBeNull();
  });
});
