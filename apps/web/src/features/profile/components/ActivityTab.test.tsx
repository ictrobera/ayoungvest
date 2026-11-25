import type { ActivityItemDto, CommentDto, PostDto } from '@ayoungvest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { Suspense } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { ActivityTab } from './ActivityTab';

// A profile's Activity tab (PP1.8-S21, PRF-05).

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
vi.setConfig({ testTimeout: 20_000 });
const SLOW = { timeout: 15_000 };

const USER = 'hanna';
const base = {
  likeCount: 0,
  likedByMe: false,
  createdAt: new Date(Date.now() - 3_600_000).toISOString(),
  editedAt: null,
  moderation: null,
};
const POST: PostDto = {
  ...base,
  id: '0190a3b4-0000-7000-8000-0000000000a1',
  author: { id: USER, displayName: 'Hanna Girma', avatarUrl: null },
  body: 'First field test done.',
  category: 'progress',
  links: [],
  media: [],
  commentCount: 0,
};
const COMMENT: CommentDto = {
  ...base,
  id: '0190a3b4-0000-7000-8000-0000000000a2',
  author: { id: USER, displayName: 'Hanna Girma', avatarUrl: null },
  body: 'Great progress.',
  parentId: null,
  replyCount: 0,
  collapsed: false,
  state: 'visible',
};
const OTHER_POST = '0190a3b4-0000-7000-8000-0000000000a3';
const ITEMS: ActivityItemDto[] = [
  { kind: 'comment', comment: COMMENT, href: `/posts/${OTHER_POST}` },
  { kind: 'post', post: POST },
];
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function open(options: { visitor?: boolean; items?: ActivityItemDto[]; own?: boolean } = {}) {
  const asked: string[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    asked.push(url);
    if (url.endsWith('/auth/session')) {
      return json(200, { data: sessionFor(options.visitor ? 'visitor' : 'member') });
    }
    if (url.includes('/activity'))
      return json(200, { data: options.items ?? [], nextCursor: null });
    return json(404, { error: { code: 'NOT_FOUND', message: 'x', requestId: 'r' } });
  });
  const router = createMemoryRouter(
    [{ path: '/u/:param', element: <ActivityTab userId={USER} own={options.own ?? false} /> }],
    { initialEntries: [`/u/${USER}`] },
  );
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
  return asked;
}

describe('[PRF-05] activity tab', () => {
  it('lists posts and comments newest first; a comment links to what it was on', async () => {
    open({ items: ITEMS });
    const link = await screen.findByRole('link', { name: 'Commented on a post' }, SLOW);
    expect(link.getAttribute('href')).toBe(`/posts/${OTHER_POST}`);
    expect(screen.getByText('Great progress.')).toBeTruthy();
    expect(screen.getByText('First field test done.')).toBeTruthy();
  });

  it('empty: the owner’s message and a visitor-of-the-profile message differ', async () => {
    open({ own: true });
    expect(
      await screen.findByText(
        'Your posts, project updates and comments will appear here.',
        {},
        SLOW,
      ),
    ).toBeTruthy();
    cleanup();
    open();
    expect(
      await screen.findByText(
        'Posts, project updates and comments from this member will appear here.',
        {},
        SLOW,
      ),
    ).toBeTruthy();
  });

  it('visitors get a sign-in line, and nothing is asked for', async () => {
    const asked = open({ visitor: true, items: ITEMS });
    expect(
      await screen.findByText('Sign in to see this member’s activity.', {}, SLOW),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(
      `/sign-in?next=%2Fu%2F${USER}`,
    );
    expect(asked.some((u) => u.includes('/activity'))).toBe(false);
  });
});
