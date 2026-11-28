import type { SearchAbuseRowDto } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { SearchAbusePage } from './SearchAbusePage';

// Admin "Search abuse" (PP1.9-S11, D-e, D-i): accounts link to their admin page, visitors show a
// short hash code only, tiers and counts, "Show more" by cursor, and the empty state.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const row = (over: Partial<SearchAbuseRowDto>): SearchAbuseRowDto => ({
  id: 'r1',
  userId: null,
  displayName: null,
  ipHash: null,
  tier: 'searchMember',
  hits: 1,
  windowStart: '2026-11-20T10:00:00.000Z',
  lastHitAt: '2026-11-20T10:42:00.000Z',
  ...over,
});
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

function show(pages: Record<string, { data: SearchAbuseRowDto[]; nextCursor: string | null }>) {
  const cursors: (string | null)[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(String(input), 'http://x');
    if (url.pathname.endsWith('/auth/session')) return json({ data: sessionFor('admin') });
    if (url.pathname.endsWith('/admin/search-abuse')) {
      const cursor = url.searchParams.get('cursor');
      cursors.push(cursor);
      return json(pages[cursor ?? 'first']);
    }
    return new Response('{}', { status: 404 });
  });
  renderApp(<SearchAbusePage />, { path: '/admin/search-abuse' });
  return cursors;
}

describe('Search abuse', () => {
  it('an account links to its admin page; a visitor shows only a short code of the IP hash', async () => {
    show({
      first: {
        data: [
          row({ id: 'a', userId: 'u-hana', displayName: 'Hana Bekele', hits: 3 }),
          row({
            id: 'b',
            ipHash: 'abcdef0123456789abcdef',
            tier: 'searchVisitor',
            hits: 1,
          }),
        ],
        nextCursor: null,
      },
    });
    const account = await screen.findByRole('link', { name: 'Hana Bekele' });
    expect(account.getAttribute('href')).toBe('/admin/users/u-hana');
    expect(screen.getByText('3 times')).toBeTruthy();
    expect(screen.getByText('Member limit')).toBeTruthy();
    expect(screen.getByText('Visitor abcdef01')).toBeTruthy();
    expect(screen.getByText('Visitor limit')).toBeTruthy();
    expect(screen.getByText('1 time')).toBeTruthy();
    expect(screen.queryByText(/abcdef0123456789/)).toBeNull();
  });

  it('"Show more" asks for the next page with the cursor', async () => {
    const cursors = show({
      first: { data: [row({ id: 'a', userId: 'u1', displayName: 'First' })], nextCursor: 'c1' },
      c1: { data: [row({ id: 'b', userId: 'u2', displayName: 'Second' })], nextCursor: null },
    });
    await screen.findByRole('link', { name: 'First' });
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByRole('link', { name: 'Second' })).toBeTruthy();
    expect(cursors).toEqual([null, 'c1']);
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('shows the empty state', async () => {
    show({ first: { data: [], nextCursor: null } });
    expect(await screen.findByText('No one has reached a search limit')).toBeTruthy();
  });
});

describe('actions (PP1.11-S09c, D-509)', () => {
  const HASH = '0123456789abcdef0123456789abcdef';
  function withActions() {
    const posts: { path: string; body: unknown }[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input), 'http://x');
      if (url.pathname.endsWith('/auth/session')) return json({ data: sessionFor('admin') });
      if (init?.method === 'POST') {
        posts.push({ path: url.pathname, body: JSON.parse(String(init.body)) as unknown });
        return json({ data: { until: '2026-12-01T00:00:00.000Z' } });
      }
      if (url.pathname.endsWith('/admin/search-abuse/blocks')) {
        return json({
          data: {
            ipBlocks: [],
            restrictions: [
              {
                userId: 'u-sara',
                displayName: 'Sara Tadesse',
                until: '2026-12-05T00:00:00.000Z',
                reason: 'Mass scraping',
                createdAt: '2026-11-28T00:00:00.000Z',
              },
            ],
          },
        });
      }
      return json({
        data: [
          row({ id: 'v', ipHash: HASH, tier: 'searchVisitor' }),
          row({ id: 'r', userId: 'u-abel', displayName: 'Abel', tier: 'report_abuse' }),
        ],
        nextCursor: null,
      });
    });
    renderApp(<SearchAbusePage />, { path: '/admin/search-abuse' });
    return posts;
  }

  it('lists what is in force, labels report abuse, and blocks a visitor’s IP for 24 hours', async () => {
    const posts = withActions();
    expect(await screen.findByText('Sara Tadesse')).toBeTruthy();
    expect(screen.getByText('Report abuse')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Block IP' }));
    expect(await screen.findByRole('button', { name: '24 hours' })).toHaveProperty(
      'ariaPressed',
      'true',
    );
    fireEvent.change(screen.getByLabelText('Reason for the record'), {
      target: { value: 'Scraping the Marketplace' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Block IP' }).at(-1)!);
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts).toEqual([
      {
        path: '/api/v1/admin/search-abuse/ip-blocks',
        body: { ipHash: HASH, hours: 24, reason: 'Scraping the Marketplace' },
      },
    ]);
  });
});
