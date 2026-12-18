import type { FeedItemDto, PostDto, ProjectUpdateDto } from '@ayoungvest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { routes } from '@/app/router';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';

// The home feed and the post page (PP1.8-S17, NET-05, NET-06, PERF-01).

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
vi.setConfig({ testTimeout: 30_000 });
const SLOW = { timeout: 20_000 };

const base = {
  media: [],
  likeCount: 0,
  commentCount: 2,
  likedByMe: false,
  createdAt: new Date(Date.now() - 3_600_000).toISOString(),
  editedAt: null,
  moderation: null,
};
const POST: PostDto = {
  ...base,
  id: '0190a3b4-0000-7000-8000-0000000000a1',
  author: { id: 'hanna', displayName: 'Hanna Girma', avatarUrl: null },
  body: 'First field test done.',
  category: 'progress',
  links: [],
};
const UPDATE: ProjectUpdateDto = {
  ...base,
  id: '0190a3b4-0000-7000-8000-0000000000a2',
  author: { id: 'abel', displayName: 'Abel', avatarUrl: null },
  body: 'Week 3: pilot farms signed.',
  project: { id: '0190a3b4-0000-7000-8000-0000000000b1', title: 'Soil sensors' },
  authorRole: null,
  collapsed: false,
};
const FOLDED: ProjectUpdateDto = {
  ...UPDATE,
  id: '0190a3b4-0000-7000-8000-0000000000a3',
  body: 'Folded text',
  collapsed: true,
};
const OLDER: PostDto = { ...POST, id: '0190a3b4-0000-7000-8000-0000000000a4', body: 'Older post' };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const missing = () => json(404, { error: { code: 'NOT_FOUND', message: 'x', requestId: 'r' } });

function open(
  path: string,
  options: { visitor?: boolean; feed?: FeedItemDto[][]; post?: Response } = {},
) {
  const asked: string[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    asked.push(url);
    if (url.endsWith('/auth/session')) {
      return json(200, { data: sessionFor(options.visitor ? 'visitor' : 'member') });
    }
    if (url.includes('/feed?cursor=2')) {
      return json(200, { data: options.feed?.[1] ?? [], nextCursor: null });
    }
    if (url.endsWith('/feed')) {
      const pages = options.feed ?? [[]];
      return json(200, { data: pages[0], nextCursor: pages.length > 1 ? '2' : null });
    }
    if (url.includes('/comments?')) return json(200, { data: [], nextCursor: null });
    if (url.includes('/posts/')) return options.post ?? json(200, { data: POST });
    return missing();
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ThemeProvider>
        <I18nextProvider i18n={i18next}>
          <RouterProvider router={router} />
        </I18nextProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return asked;
}

describe('[NET-06] /home', () => {
  it('shows posts and updates newest first, a folded update, and more on "Show more"', async () => {
    open('/home', {
      feed: [
        [
          { kind: 'post', post: POST },
          { kind: 'update', update: UPDATE },
          { kind: 'update', update: FOLDED },
        ],
        [{ kind: 'post', post: OLDER }],
      ],
    });
    expect(await screen.findByText('First field test done.', {}, SLOW)).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Your post' })).toBeTruthy();
    expect(screen.getByText('Week 3: pilot farms signed.')).toBeTruthy();
    expect(screen.getAllByText('Project update')).toHaveLength(1);
    expect(screen.getByText('Former team member')).toBeTruthy();
    expect(screen.queryByText('Folded text')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show update' }));
    expect(screen.getByText('Folded text')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Older post')).toBeTruthy();
  });

  it('an empty feed says what will appear there', async () => {
    open('/home');
    expect(await screen.findByText('Your feed is quiet for now', {}, SLOW)).toBeTruthy();
    expect(
      screen.getByText('Follow people and projects to see their posts and updates here.'),
    ).toBeTruthy();
  });

  it('[NET-07] comments open on demand under each item', async () => {
    const asked = open('/home', { feed: [[{ kind: 'post', post: POST }]] });
    fireEvent.click(await screen.findByRole('button', { name: '2 comments' }, SLOW));
    await waitFor(() => expect(asked.some((u) => u.includes('/comments?'))).toBe(true));
    expect(await screen.findByText('No comments yet')).toBeTruthy();
  });
});

describe('[NET-05] /posts/:id', () => {
  it('a member sees the post with its comments open', async () => {
    open(`/posts/${POST.id}`);
    expect(await screen.findByText('First field test done.', {}, SLOW)).toBeTruthy();
    expect(await screen.findByText('No comments yet')).toBeTruthy();
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
  });

  it('a visitor gets the sign-in prompt, returning here, without asking for the post', async () => {
    const asked = open(`/posts/${POST.id}`, { visitor: true });
    expect(
      await screen.findByRole('heading', { name: 'Sign in to see this post' }, SLOW),
    ).toBeTruthy();
    const link = within(screen.getByRole('main')).getByRole('link', { name: 'Sign in' });
    expect(link.getAttribute('href')).toBe(`/sign-in?next=%2Fposts%2F${POST.id}`);
    expect(asked.some((u) => u.includes('/posts/'))).toBe(false);
  });

  it('a member gets "Page not found" for a post they can’t see', async () => {
    open(`/posts/${POST.id}`, { post: missing() });
    expect(await screen.findByRole('heading', { level: 1, name: /not found/i }, SLOW)).toBeTruthy();
  });
});
