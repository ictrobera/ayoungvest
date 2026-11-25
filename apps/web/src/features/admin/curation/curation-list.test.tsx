import type { CurationOpportunityDto } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ROUTES } from '../../../app/routes';
import { renderApp, setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { CurationListPage } from './pages/CurationListPage';

// The curation list (PP1.10-S08a; OPP-01, OPP-02): every listing with its state, verification,
// hidden and review badges and when it was last checked; filters go to the API.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const row = (over: Partial<CurationOpportunityDto> = {}): CurationOpportunityDto => ({
  id: '0190a000-0000-7000-8000-000000000001',
  title: 'Green Seed Grant',
  organizationName: 'Example Foundation',
  type: 'grant',
  sourceId: null,
  sourceUrl: 'https://example.org/calls/green-seed',
  applicationUrl: null,
  eligibleGeography: ['east_africa'],
  sectors: ['agritech'],
  stages: ['idea'],
  rolling: false,
  deadline: '2027-01-31',
  deadlineTimezone: 'Africa/Nairobi',
  publicationDate: null,
  description: null,
  eligibility: null,
  benefits: null,
  requirements: null,
  unconfirmedFields: [],
  status: 'open',
  verificationStatus: 'unverified',
  verifiedAt: null,
  reviewState: 'under_review',
  hidden: true,
  deadlineAt: '2027-01-31T20:59:59.000Z',
  lastCheckedAt: '2026-11-25T09:00:00.000Z',
  closedAt: null,
  createdAt: '2026-11-20T09:00:00.000Z',
  updatedAt: '2026-11-25T09:00:00.000Z',
  ...over,
});
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function show(rows: CurationOpportunityDto[]) {
  const queries: URLSearchParams[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/auth/session')) return json(200, { data: sessionFor('admin') });
    if (url.pathname.endsWith('/curation/opportunities')) {
      queries.push(url.searchParams);
      return json(200, { data: rows, nextCursor: null });
    }
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
  renderApp(
    <Routes>
      <Route path={ROUTES.adminOpportunities} element={<CurationListPage />} />
    </Routes>,
    { path: ROUTES.adminOpportunities },
  );
  return queries;
}

describe('the curation list', () => {
  it('shows each listing with its state, verification, hidden, review and last checked', async () => {
    show([row()]);
    const link = await screen.findByRole('link', { name: /Green Seed Grant/ });
    expect(link.getAttribute('href')).toBe(
      '/admin/opportunities/0190a000-0000-7000-8000-000000000001',
    );
    for (const text of [
      'Open',
      'Not verified',
      'Hidden',
      'Under review',
      'Last checked: Nov 25, 2026',
    ]) {
      expect(within(link).getByText(text)).toBeTruthy();
    }
    expect(screen.getByRole('link', { name: 'New listing' }).getAttribute('href')).toBe(
      '/admin/opportunities/new',
    );
  });

  it('sends the state, verification and toggles to the API', async () => {
    const queries = show([]);
    await screen.findByText('No listings here');
    fireEvent.change(screen.getByLabelText('State'), { target: { value: 'draft' } });
    fireEvent.change(screen.getByLabelText('Verification'), { target: { value: 'verified' } });
    fireEvent.click(screen.getByRole('button', { name: 'Not checked for 30 days' }));
    fireEvent.click(screen.getByRole('button', { name: 'Under review' }));
    await waitFor(() => {
      const last = queries.at(-1)!;
      expect([
        last.get('status'),
        last.get('verification'),
        last.get('stale'),
        last.get('reviewState'),
      ]).toEqual(['draft', 'verified', 'true', 'under_review']);
    });
  });
});
