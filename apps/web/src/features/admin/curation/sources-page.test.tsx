import type { OpportunitySourceDto } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ROUTES } from '../../../app/routes';
import { renderApp, setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { SourcesPage } from './pages/SourcesPage';

// The Sources page (PP1.10-S09a; C-6, LEG-05; D-422 A-9): every source with what its terms allow;
// editing one; marking a permitted source "not permitted" asks first.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const source: OpportunitySourceDto = {
  id: '0190a000-0000-7000-8000-0000000000aa',
  name: 'Example Foundation',
  domains: ['example.org', 'apply.example.org'],
  permittedUse: 'link_and_summary',
  termsUrl: 'https://example.org/terms',
  termsNote: 'Linking allowed.',
  termsCheckedAt: '2026-11-25',
  listingCount: 3,
  createdAt: '2026-11-20T09:00:00.000Z',
  updatedAt: '2026-11-25T09:00:00.000Z',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function show() {
  const patches: unknown[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/auth/session')) return json(200, { data: sessionFor('admin') });
    if (init?.method === 'PATCH') {
      patches.push(JSON.parse(String(init.body)));
      return json(200, { data: { ...source, permittedUse: 'not_permitted' } });
    }
    if (url.pathname.endsWith('/curation/sources')) return json(200, { data: [source] });
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
  renderApp(
    <Routes>
      <Route path={ROUTES.adminSources} element={<SourcesPage />} />
    </Routes>,
    { path: ROUTES.adminSources },
  );
  return patches;
}

describe('the Sources page', () => {
  it('lists each source with its domains, what its terms allow, when read and its listings', async () => {
    show();
    const row = (await screen.findByText('Example Foundation')).closest('li')!;
    expect(within(row).getByText('example.org, apply.example.org')).toBeTruthy();
    expect(within(row).getByText('Linking and a short summary')).toBeTruthy();
    expect(within(row).getByText(/Terms read on Nov 25, 2026/)).toBeTruthy();
    expect(within(row).getByText('3 listings')).toBeTruthy();
  });

  it('marking a permitted source "not permitted" asks first, then saves', async () => {
    const patches = show();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Example Foundation' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit source' });
    expect((within(dialog).getByLabelText('Name') as HTMLInputElement).value).toBe(
      'Example Foundation',
    );
    fireEvent.change(within(dialog).getByLabelText('What the terms allow'), {
      target: { value: 'not_permitted' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save source' }));
    expect(await within(dialog).findByText(/This source has 3 listings/)).toBeTruthy();
    expect(patches).toEqual([]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mark as not permitted' }));
    await waitFor(() =>
      expect(patches).toEqual([
        expect.objectContaining({
          permittedUse: 'not_permitted',
          domains: ['example.org', 'apply.example.org'],
        }),
      ]),
    );
  });
});
