import type { CommentDto } from '@ayoungvest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { Suspense } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { CommentThread } from './CommentThread';

// Comments under a post or an update (PP1.8-S15, NET-07, TRS-02; D-366).

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
vi.setConfig({ testTimeout: 20_000 });
const SLOW = { timeout: 15_000 };

const POST = '0190a3b4-0000-7000-8000-0000000000aa';
const none = { overItemCap: 0, overDailyCap: 0, notAllowed: 0 };
let n = 0;
const comment = (over: Partial<CommentDto> = {}): CommentDto => ({
  id: `0190a3b4-0000-7000-8000-${String(++n).padStart(12, '0')}`,
  author: { id: 'someone', displayName: 'Abel', avatarUrl: null },
  body: 'Nice work.',
  parentId: null,
  replyCount: 0,
  likeCount: 0,
  likedByMe: false,
  createdAt: new Date(Date.now() - 60_000).toISOString(),
  editedAt: null,
  moderation: null,
  collapsed: false,
  state: 'visible',
  ...over,
});
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function open(list: CommentDto[], options: { canModerate?: boolean; replies?: CommentDto[] } = {}) {
  const sent: { method: string; url: string; body?: Record<string, unknown> }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/auth/session')) return json(200, { data: sessionFor('member') });
    if (method === 'GET' && url.includes('/replies')) {
      return json(200, { data: options.replies ?? [], nextCursor: null });
    }
    if (method === 'GET' && url.includes('/comments?')) {
      return json(200, { data: list, nextCursor: null });
    }
    sent.push({
      method,
      url,
      ...(init?.body ? { body: JSON.parse(String(init.body)) as Record<string, unknown> } : {}),
    });
    if (method === 'DELETE' || url.endsWith('/remove')) return new Response(null, { status: 204 });
    return json(method === 'POST' ? 201 : 200, {
      data: { ...comment(), mentionsDowngraded: none },
    });
  });
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <CommentThread
          target={{ targetType: 'post', targetId: POST }}
          canModerate={options.canModerate ?? false}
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
const openMenu = async (name: string) =>
  fireEvent.pointerDown(await screen.findByRole('button', { name }, SLOW), {
    button: 0,
    ctrlKey: false,
  });

describe('[NET-07] comments', () => {
  it('empty at first; a comment is sent for the post', async () => {
    const sent = open([]);
    expect(await screen.findByText('No comments yet', {}, SLOW)).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Your comment' }), {
      target: { value: 'Great start.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Comment' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      method: 'POST',
      body: { targetType: 'post', targetId: POST, body: 'Great start.' },
    });
  });

  it('first replies, "View N more replies", and a reply under the top comment', async () => {
    const top = comment({ replyCount: 4 });
    top.replies = [1, 2, 3].map((i) => comment({ parentId: top.id, body: `Reply ${i}` }));
    const sent = open([top], {
      replies: [...top.replies, comment({ parentId: top.id, body: 'Reply 4' })],
    });
    expect(await screen.findByText('Reply 3', {}, SLOW)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'View 1 more reply' }));
    expect(await screen.findByText('Reply 4')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Your reply' }), {
      target: { value: 'Thanks' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Reply' }).at(-1)!);
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.body).toMatchObject({ body: 'Thanks', parentId: top.id });
  });

  it('[TRS-02] placeholders keep their place; a blocked member’s comment is folded', async () => {
    open([
      comment({ state: 'deleted', body: '' }),
      comment({ state: 'removed_by_post_author', body: '' }),
      comment({ collapsed: true, body: 'Hidden text' }),
    ]);
    expect(await screen.findByText('This comment was deleted.', {}, SLOW)).toBeTruthy();
    expect(screen.getByText('The post’s author removed this comment.')).toBeTruthy();
    expect(screen.queryByText('Hidden text')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show comment' }));
    expect(screen.getByText('Hidden text')).toBeTruthy();
  });

  it('the author edits and deletes their own comment', async () => {
    const mine = comment({ author: { id: 'test-member', displayName: 'Me', avatarUrl: null } });
    const sent = open([mine]);
    await openMenu('Options for Me’s comment');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit comment' }));
    const box = screen.getByRole('combobox', { name: 'Edit your comment' });
    expect((box as HTMLTextAreaElement).value).toBe('Nice work.');
    fireEvent.change(box, { target: { value: 'Nice work, team.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(sent[0]).toMatchObject({ method: 'PATCH' }));
    expect(sent[0]!.body).toEqual({ body: 'Nice work, team.' });
    await openMenu('Options for Me’s comment');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete comment' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete comment' }));
    await waitFor(() => expect(sent[1]).toMatchObject({ method: 'DELETE' }));
  });

  it('the post’s author removes someone else’s comment; other readers can only report it', async () => {
    const theirs = comment();
    const sent = open([theirs], { canModerate: true });
    await openMenu('Options for Abel’s comment');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove comment' }));
    expect(await screen.findByText('Remove this comment?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove comment' }));
    await waitFor(() => expect(sent[0]!.url).toContain(`/comments/${theirs.id}/remove`));
    cleanup();
    open([comment()]);
    await screen.findByText('Nice work.', {}, SLOW);
    await openMenu('Options for Abel’s comment');
    expect((await screen.findAllByRole('menuitem')).map((item) => item.textContent)).toEqual([
      'Report',
    ]); // PP1.11-S07a
  });
});
