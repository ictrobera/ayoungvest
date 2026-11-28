import type { ProjectDto, ProjectUpdateDto } from '@ayoungvest/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { Suspense } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { ProgressLog } from './ProgressLog';
import { UpdateCard } from './UpdateCard';

// The progress log and the update menu (PP1.8-S20, PRJ-08; D-339 A-3, D-349, D-374).

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
vi.setConfig({ testTimeout: 20_000 });
const SLOW = { timeout: 15_000 };

const PROJECT = {
  id: '0190a3b4-0000-7000-8000-0000000000c1',
  title: 'Soil sensors',
  status: 'published',
  myPermission: 'owner',
} as ProjectDto;
const update = (over: Partial<ProjectUpdateDto> = {}): ProjectUpdateDto => ({
  id: '0190a3b4-0000-7000-8000-0000000000d1',
  author: { id: 'abel', displayName: 'Abel', avatarUrl: null },
  body: 'Week 3: pilot farms signed.',
  media: [],
  likeCount: 0,
  commentCount: 0,
  likedByMe: false,
  createdAt: new Date(Date.now() - 3_600_000).toISOString(),
  editedAt: null,
  moderation: null,
  project: { id: PROJECT.id, title: PROJECT.title },
  authorRole: 'editor',
  collapsed: false,
  ...over,
});
const AS_MEMBER = { ...PROJECT, myPermission: 'member' } as ProjectDto;
const ARCHIVED = { ...PROJECT, status: 'archived' } as ProjectDto;
const MINE = update({ author: { id: 'test-member', displayName: 'Me', avatarUrl: null } });
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const none = { overItemCap: 0, overDailyCap: 0, notAllowed: 0 };

function open(element: React.ReactNode, updates: ProjectUpdateDto[] = []) {
  const sent: { method: string; url: string; body?: unknown }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.endsWith('/auth/session')) return json(200, { data: sessionFor('member') });
    if (method === 'GET' && url.includes('/updates')) {
      return json(200, { data: updates, nextCursor: null });
    }
    sent.push({ method, url, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
    if (method === 'DELETE') return new Response(null, { status: 204 });
    return json(method === 'POST' ? 201 : 200, { data: { ...update(), mentionsDowngraded: none } });
  });
  const router = createMemoryRouter([{ path: '/', element }]);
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
const menu = async () =>
  fireEvent.pointerDown(await screen.findByRole('button', { name: 'Update options' }, SLOW), {
    button: 0,
    ctrlKey: false,
  });

describe('[PRJ-08] progress log', () => {
  it('the team posts an update; an empty log says what will appear', async () => {
    const sent = open(<ProgressLog project={PROJECT} />);
    expect(await screen.findByText('No updates yet', {}, SLOW)).toBeTruthy();
    expect(
      screen.getByText('Share progress, lessons and next steps. Followers see them in their feed.'),
    ).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'New update' }), {
      target: { value: 'Week 1: first prototype.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Post update' }));
    await waitFor(() => expect(sent[0]).toMatchObject({ method: 'POST' }));
    expect(sent[0]!.body).toEqual({ body: 'Week 1: first prototype.', mediaIds: [] });
  });

  it('members read the log without the update box; archived logs are read-only', async () => {
    open(<ProgressLog project={AS_MEMBER} />, [update()]);
    expect(await screen.findByText('Week 3: pilot farms signed.', {}, SLOW)).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'New update' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Update options' })).toBeNull();
    cleanup();
    open(<ProgressLog project={ARCHIVED} />, [update()]);
    expect(await screen.findByText('Week 3: pilot farms signed.', {}, SLOW)).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'New update' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Update options' })).toBeNull();
  });

  it('an owner edits or removes someone else’s update (the author is told)', async () => {
    const sent = open(<ProgressLog project={PROJECT} />, [update()]);
    await menu();
    expect(await screen.findByRole('menuitem', { name: 'Edit' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).toBeNull();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove update' }));
    expect(
      await screen.findByText(
        'It will disappear from the log and from feeds, and its author will be told.',
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove update' }));
    await waitFor(() => expect(sent[0]).toMatchObject({ method: 'DELETE' }));
    expect(sent[0]!.url).toContain(`/projects/${PROJECT.id}/updates/`);
  });

  it('in the feed, an editor edits and deletes their own update', async () => {
    const sent = open(<UpdateCard update={MINE} />);
    await menu();
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const box = screen.getByRole('combobox', { name: 'New update' });
    fireEvent.change(box, { target: { value: 'Week 3: four pilot farms signed.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(sent[0]).toMatchObject({ method: 'PATCH' }));
    expect(sent[0]!.body).toEqual({ body: 'Week 3: four pilot farms signed.' });
    await menu();
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete update' }));
    await waitFor(() => expect(sent[1]).toMatchObject({ method: 'DELETE' }));
  });
});
