import type { CurationOpportunityDto } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ROUTES } from '../../../app/routes';
import { renderApp, setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { CurationEditPage } from './pages/CurationEditPage';

// The listing editor (PP1.10-S08b; OPP-01, OPP-04; D-422): checked before sending; the server's
// problems on their fields; a duplicate source link needs a reason to save anyway.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const saved = { id: '0190a000-0000-7000-8000-000000000009' } as CurationOpportunityDto;
const OPENED = 'Opened';

function show(answer: (body: Record<string, unknown>) => Response) {
  const posts: Record<string, unknown>[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/auth/session')) return json(200, { data: sessionFor('admin') });
    if (url.pathname.endsWith('/curation/sources')) return json(200, { data: [] });
    if (url.pathname.endsWith('/curation/opportunities') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      posts.push(body);
      return answer(body);
    }
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
  renderApp(
    <Routes>
      <Route path={`${ROUTES.adminOpportunities}/new`} element={<CurationEditPage />} />
      <Route path={`${ROUTES.adminOpportunities}/:id`} element={<p>{OPENED}</p>} />
    </Routes>,
    { path: `${ROUTES.adminOpportunities}/new` },
  );
  return posts;
}

async function fillRequired() {
  fireEvent.change(await screen.findByLabelText('Title', {}, SLOW), {
    target: { value: 'Green Seed Grant' },
  });
  fireEvent.change(screen.getByLabelText('Organization'), {
    target: { value: 'Example Foundation' },
  });
  fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'grant' } });
  fireEvent.change(screen.getByLabelText('Link to this opportunity on the source’s website'), {
    target: { value: 'https://example.org/calls/green-seed' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'East Africa' }));
  fireEvent.click(screen.getByRole('button', { name: 'Agriculture and food' }));
  fireEvent.click(screen.getByRole('button', { name: 'Idea' }));
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2027-01-31' } });
}

// The long form fills take several seconds when the whole web suite runs in parallel (D-546).
vi.setConfig({ testTimeout: 15_000 });
/** Waits for the form under load: the default 1 second is too short in the full run (D-546). */
const SLOW = { timeout: 5_000 };

describe('the listing editor', () => {
  it('checks the form first: nothing is sent while required fields are empty', async () => {
    const posts = show(() => json(201, { data: saved }));
    fireEvent.click(await screen.findByRole('button', { name: 'Save draft' }, SLOW));
    expect(await screen.findAllByText('Fill in this field.')).not.toHaveLength(0);
    expect(posts).toEqual([]);
  });

  it('creates a draft with every field, the unconfirmed marks and the source zone', async () => {
    const posts = show(() => json(201, { data: saved }));
    await fillRequired();
    fireEvent.change(screen.getByLabelText('Benefits'), { target: { value: 'USD 10,000' } });
    const marks = screen.getAllByRole('checkbox', { name: 'Unconfirmed' });
    fireEvent.click(marks[marks.length - 3]!); // benefits (then requirements, published on)
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Opened', {}, SLOW)).toBeTruthy();
    expect(posts[0]).toMatchObject({
      fields: {
        title: 'Green Seed Grant',
        type: 'grant',
        eligibleGeography: ['east_africa'],
        sectors: ['agritech'],
        stages: ['idea'],
        deadline: '2027-01-31',
        deadlineTimezone: 'Africa/Addis_Ababa',
        benefits: 'USD 10,000',
        unconfirmedFields: ['benefits'],
      },
    });
  });

  it('a duplicate source link lists the matches and needs a reason to save anyway', async () => {
    const posts = show((body) =>
      body.duplicateOverrideReason
        ? json(201, { data: saved })
        : json(409, {
            error: {
              code: 'DUPLICATE_SOURCE_URL',
              message: 'x',
              requestId: 'r',
              details: { matches: [{ id: 'm1', title: 'Green Seed Grant 2026', status: 'open' }] },
            },
          }),
    );
    await fillRequired();
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    // The form fills many fields first; give a busy machine time.
    expect(
      await screen.findByRole('link', { name: 'Green Seed Grant 2026' }, { timeout: 4000 }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save anyway' }));
    expect(posts).toHaveLength(1); // no reason yet
    fireEvent.change(screen.getByLabelText('Reason to save anyway (at least 5 characters)'), {
      target: { value: 'Second round, new call' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save anyway' }));
    await waitFor(() => expect(posts[1]?.duplicateOverrideReason).toBe('Second round, new call'));
  });

  it("the server's field problems land on their fields", async () => {
    show(() =>
      json(422, {
        error: {
          code: 'VALIDATION_FAILED',
          message: 'x',
          requestId: 'r',
          details: { fieldErrors: { 'fields.sourceId': ['SOURCE_NOT_FOUND'] } },
        },
      }),
    );
    await fillRequired();
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('Choose a registered source.', {}, SLOW)).toBeTruthy();
  });
});
