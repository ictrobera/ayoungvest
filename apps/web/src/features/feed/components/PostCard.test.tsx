import { FORMER_MEMBER_TOKEN, formatMention, type PostDto } from '@ayoungvest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { Suspense } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { PostCard } from './PostCard';

// The post card and its edit and delete dialogs (PP1.8-S14, NET-05, NET-07, NET-14).

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
vi.setConfig({ testTimeout: 20_000 });
const SLOW = { timeout: 15_000 };

const LIYA = '0190a3b4-0000-7000-8000-000000000001';
const ABEBE = '0190a3b4-0000-7000-8000-000000000002';
const POST: PostDto = {
  id: '0190a3b4-0000-7000-8000-0000000000aa',
  author: { id: 'test-member', displayName: 'Hanna Girma', avatarUrl: null },
  body: `Field test with ${formatMention('Liya Tesfaye', LIYA)} and ${formatMention('አበበ ከበደ', ABEBE)}.`,
  category: 'progress',
  links: [
    { url: 'https://example.org/report', host: 'example.org' },
    { url: 'https://xn--80ak6aa92e.com/', host: 'аррӏе.com' },
  ],
  media: [
    { id: 'm1', url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', width: 800, height: 600 },
    { id: 'm2', url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', width: 800, height: 600 },
  ],
  likeCount: 0,
  commentCount: 0,
  likedByMe: false,
  createdAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
  editedAt: new Date().toISOString(),
  moderation: null,
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function open(post: PostDto = POST) {
  const sent: { method: string; url: string; body?: unknown }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith('/auth/session')) return json(200, { data: sessionFor('member') });
    if (url.includes('/posts/')) {
      sent.push({
        method: init?.method ?? 'GET',
        url,
        ...(init?.body ? { body: JSON.parse(String(init.body)) as unknown } : {}),
      });
      return init?.method === 'DELETE'
        ? new Response(null, { status: 204 })
        : json(200, { data: post });
    }
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
  const router = createMemoryRouter([{ path: '/', element: <PostCard post={post} /> }]);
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

describe('[NET-05] post card', () => {
  it('shows the author, time, "Edited", category, mentions as profile links and images', async () => {
    open();
    expect(await screen.findByRole('link', { name: 'Hanna Girma' }, SLOW)).toBeTruthy();
    expect(screen.getByText('2 hours ago')).toBeTruthy();
    expect(screen.getByText('Edited')).toBeTruthy();
    expect(screen.getByText('Progress update')).toBeTruthy();
    expect(screen.getByRole('link', { name: '@Liya Tesfaye' }).getAttribute('href')).toContain(
      LIYA,
    );
    expect(screen.getByRole('link', { name: '@አበበ ከበደ' }).getAttribute('href')).toContain(ABEBE);
    const image = screen.getByRole('img', { name: 'Image 2 of 2' });
    expect(image.getAttribute('loading')).toBe('lazy');
    expect(image.getAttribute('width')).toBe('800');
  });

  it('shows a deleted author and mention as "Former member" without links (PP1.12-S02c2)', async () => {
    open({
      ...POST,
      author: { id: 'gone-1', displayName: '', avatarUrl: null, former: true },
      body: `Thanks ${FORMER_MEMBER_TOKEN} and ${formatMention('Liya Tesfaye', LIYA)}`,
    });
    expect(await screen.findByText('Former member', {}, SLOW)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Former member' })).toBeNull();
    expect(screen.getByText('@Former member')).toBeTruthy();
    expect(screen.queryByRole('link', { name: '@Former member' })).toBeNull();
    expect(screen.getByRole('link', { name: '@Liya Tesfaye' })).toBeTruthy();
  });

  it('[NET-14] links name their domain, open safely, and look-alike domains are flagged', async () => {
    open();
    const link = await screen.findByRole('link', { name: /example\.org/ }, SLOW);
    expect(link.getAttribute('rel')).toBe('noopener noreferrer nofollow ugc');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(
      screen.getByText('This address uses letters from another alphabet: xn--80ak6aa92e.com'),
    ).toBeTruthy();
    expect(screen.getAllByText(/letters from another alphabet/)).toHaveLength(1);
  });

  it('the author edits the text (mentions kept) and the category', async () => {
    const sent = open();
    fireEvent.pointerDown(await screen.findByRole('button', { name: 'Post options' }, SLOW), {
      button: 0,
      ctrlKey: false,
    });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const box = (await screen.findByRole('combobox', { name: 'Your post' })) as HTMLTextAreaElement;
    expect(box.value).toBe('Field test with @Liya Tesfaye and @አበበ ከበደ.');
    fireEvent.change(box, { target: { value: `${box.value} Next: pilot.` } });
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'milestone' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      method: 'PATCH',
      body: {
        body: `Field test with ${formatMention('Liya Tesfaye', LIYA)} and ${formatMention('አበበ ከበደ', ABEBE)}. Next: pilot.`,
        category: 'milestone',
      },
    });
  });

  it('the author deletes after a confirmation; others get no menu', async () => {
    const sent = open();
    fireEvent.pointerDown(await screen.findByRole('button', { name: 'Post options' }, SLOW), {
      button: 0,
      ctrlKey: false,
    });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    expect(await screen.findByText('Delete this post?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete post' }));
    await waitFor(() => expect(sent[0]).toMatchObject({ method: 'DELETE' }));
    cleanup();
    open({ ...POST, author: { ...POST.author, id: 'someone-else' } });
    await screen.findByRole('link', { name: 'Hanna Girma' }, SLOW);
    expect(screen.queryByRole('button', { name: 'Post options' })).toBeNull();
  });
});

describe('the owner’s moderation notice (PP1.11-S10b, D-513)', () => {
  it('a hidden post shows the notice, the reason and the appeal link', async () => {
    open({
      ...POST,
      moderation: { state: 'hidden', reasonCode: 'scam_fraud', actionId: 'act-1' },
    });
    expect(await screen.findByText('Hidden by moderators — only you can see this.')).toBeTruthy();
    expect(screen.getByText('Reason: Scam or fraud.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Appeal' }).getAttribute('href')).toBe(
      '/appeals/act-1',
    );
  });
});
