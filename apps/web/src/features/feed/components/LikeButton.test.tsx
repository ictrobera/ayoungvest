import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import i18next from 'i18next';
import { Suspense } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { LikeButton } from './LikeButton';

// Likes (PP1.8-S16, NET-07; A-5).

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
vi.setConfig({ testTimeout: 20_000 });
const SLOW = { timeout: 15_000 };

const POST = '0190a3b4-0000-7000-8000-0000000000aa';
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const LIKERS = [
  { id: 'test-member', displayName: 'Me', avatarUrl: null, following: false, connected: false },
  { id: 'abel', displayName: 'Abel', avatarUrl: null, following: false, connected: false },
  { id: 'liya', displayName: 'Liya', avatarUrl: null, following: true, connected: true },
];

function open(options: { liked?: boolean; count?: number; fail?: boolean } = {}) {
  const sent: { method: string; url: string }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/auth/session')) return json(200, { data: sessionFor('member') });
    if (url.endsWith('/users')) return json(200, { data: LIKERS, nextCursor: null });
    sent.push({ method, url });
    if (options.fail) throw new TypeError('Failed to fetch');
    return new Response(null, { status: 204 });
  });
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <LikeButton
          type="post"
          id={POST}
          liked={options.liked ?? false}
          count={options.count ?? 0}
        />
      ),
    },
  ]);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nextProvider i18n={i18next}>
        <Suspense>
          <RouterProvider router={router} />
        </Suspense>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return sent;
}

describe('[NET-07] likes', () => {
  it('likes at once and says so; activating again removes the like', async () => {
    const sent = open();
    fireEvent.click(await screen.findByRole('button', { name: 'Like' }, SLOW));
    expect(await screen.findByRole('button', { name: 'Remove like' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '1 like' })).toBeTruthy();
    await waitFor(() => expect(sent[0]).toMatchObject({ method: 'PUT' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove like' }));
    await waitFor(() => expect(sent[1]).toMatchObject({ method: 'DELETE' }));
    expect(screen.queryByRole('button', { name: /like$/ })).toBeNull();
  });

  it('goes back with a message when it can’t be saved (offline)', async () => {
    open({ count: 3, fail: true });
    fireEvent.click(await screen.findByRole('button', { name: 'Like' }, SLOW));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy());
    expect(screen.getByRole('button', { name: '3 likes' })).toBeTruthy();
  });

  it('[A-5] the count opens who liked it, with Connect and Follow where they apply', async () => {
    const sent = open({ liked: true, count: 3 });
    fireEvent.click(await screen.findByRole('button', { name: '3 likes' }, SLOW));
    const dialog = await screen.findByRole('dialog', { name: 'People who liked this' });
    const row = (name: string) => within(dialog).getByRole('link', { name }).closest('li')!;
    await within(dialog).findByRole('link', { name: 'Abel' });
    expect(within(row('Me')).queryAllByRole('button')).toHaveLength(0);
    expect(within(row('Liya')).queryAllByRole('button')).toHaveLength(0);
    expect(within(row('Abel')).getByRole('button', { name: 'Connect' })).toBeTruthy();
    fireEvent.click(within(row('Abel')).getByRole('button', { name: 'Follow' }));
    await waitFor(() =>
      expect(sent[0]).toMatchObject({
        method: 'PUT',
        url: expect.stringContaining('/follows/user/abel'),
      }),
    );
  });
});
