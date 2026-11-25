import type { VerificationRowDto } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ROUTES } from '../../../app/routes';
import { renderApp, setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { VerificationsPage } from './pages/VerificationsPage';

// Verifications and spot checks (PP1.10-S09c; OPP-01, TRS-06): each verification with who, how and
// the note; filter by curator; a spot check passes or fails with an optional note.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const row = (over: Partial<VerificationRowDto> = {}): VerificationRowDto => ({
  id: '0190a000-0000-7000-8000-0000000000v1',
  opportunity: { id: '0190a000-0000-7000-8000-000000000001', title: 'Green Seed Grant' },
  curator: { id: '0190a000-0000-7000-8000-0000000000c1', displayName: 'Hana' },
  method: 'official_source_page',
  note: 'All fields checked on the call page.',
  createdAt: '2026-11-25T09:00:00.000Z',
  spotCheck: null,
  ...over,
});
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function show(rows: VerificationRowDto[]) {
  const calls: { path: string; query: string; body: unknown }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/auth/session')) return json(200, { data: sessionFor('admin') });
    calls.push({
      path: url.pathname,
      query: url.search,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (url.pathname.endsWith('/spot-check')) return new Response(null, { status: 204 });
    return json(200, { data: rows, nextCursor: null });
  });
  renderApp(
    <Routes>
      <Route path={ROUTES.adminVerifications} element={<VerificationsPage />} />
    </Routes>,
    { path: ROUTES.adminVerifications },
  );
  return calls;
}

describe('the Verifications page', () => {
  it('shows each verification with who, when, how, the note and any spot check', async () => {
    show([row({ spotCheck: { result: 'fail', at: '2026-11-26T09:00:00.000Z' } })]);
    const item = (await screen.findByRole('link', { name: 'Green Seed Grant' })).closest('li')!;
    expect(within(item).getByText('Hana on Nov 25, 2026: Official source page')).toBeTruthy();
    expect(within(item).getByText('All fields checked on the call page.')).toBeTruthy();
    expect(within(item).getByText('Spot check failed on Nov 26, 2026')).toBeTruthy();
  });

  it('filters by curator through the API', async () => {
    const calls = show([row()]);
    // The curator choices come from the loaded list.
    await screen.findByRole('link', { name: 'Green Seed Grant' });
    fireEvent.change(screen.getByLabelText('Curator'), {
      target: { value: '0190a000-0000-7000-8000-0000000000c1' },
    });
    await waitFor(() =>
      expect(calls.at(-1)?.query).toBe('?curatorId=0190a000-0000-7000-8000-0000000000c1'),
    );
  });

  it('records a spot check with its result and note', async () => {
    const calls = show([row()]);
    fireEvent.click(await screen.findByRole('button', { name: 'Spot-check' }));
    await screen.findByRole('dialog', { name: 'Spot-check this verification' });
    fireEvent.change(screen.getByLabelText('Note (optional)'), {
      target: { value: 'Benefits differ from the call page.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Doesn’t check out' }));
    await waitFor(() =>
      expect(calls).toContainEqual({
        path: '/api/v1/admin/opportunity-verifications/0190a000-0000-7000-8000-0000000000v1/spot-check',
        query: '',
        body: { result: 'fail', note: 'Benefits differ from the call page.' },
      }),
    );
  });
});
