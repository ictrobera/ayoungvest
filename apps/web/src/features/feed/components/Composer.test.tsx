import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { Suspense } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { setupAppTest } from '../../../test/render-app';
import { sessionFor } from '../../../test/session';

import { Composer } from './Composer';

// The post composer (PP1.8-S13, NET-05, NET-07, NET-14, UI-05, ACC-03).

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
vi.setConfig({ testTimeout: 20_000 });
const SLOW = { timeout: 15_000 };

const LIYA = { id: '0190a3b4-0000-7000-8000-000000000001', displayName: 'Liya Tesfaye' };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const none = { overItemCap: 0, overDailyCap: 0, notAllowed: 0 };

function open(options: { verified?: boolean; downgraded?: typeof none } = {}) {
  const sent: Record<string, unknown>[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith('/auth/session')) {
      const session = sessionFor('member');
      return json(200, {
        data: { ...session, user: { ...session.user!, emailVerified: options.verified ?? true } },
      });
    }
    if (url.includes('/users/mention-search')) return json(200, { data: [LIYA] });
    if (init?.method === 'POST' && url.endsWith('/posts')) {
      sent.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return json(201, { data: { id: 'p', mentionsDowngraded: options.downgraded ?? none } });
    }
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
  const router = createMemoryRouter([{ path: '/', element: <Composer /> }]);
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

const text = () => screen.getByRole('combobox', { name: 'Your post' }) as HTMLTextAreaElement;
const type = (value: string) =>
  fireEvent.change(text(), { target: { value, selectionStart: value.length } });

describe('[NET-05] composer', () => {
  it('needs text and a category; keeps what was typed; then posts and clears', async () => {
    const sent = open();
    await screen.findByRole('combobox', { name: 'Your post' }, SLOW);
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    expect(await screen.findByText('Fill in this field.')).toBeTruthy();
    expect(screen.getByText('Choose an option from the list.')).toBeTruthy();
    type('Our first field test went well.');
    expect(screen.getByText('31 of 3,000 characters')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'progress' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      body: 'Our first field test went well.',
      category: 'progress',
      links: [],
      mediaIds: [],
    });
    await waitFor(() => expect(text().value).toBe(''));
  });

  it('[NET-07] @ suggests people; the pick is sent as a mention token', async () => {
    const sent = open({ downgraded: { ...none, overDailyCap: 1 } });
    await screen.findByRole('combobox', { name: 'Your post' }, SLOW);
    type('Thanks @Li');
    const option = await screen.findByRole('option', { name: 'Liya Tesfaye' });
    fireEvent.mouseDown(option);
    expect(text().value).toBe('Thanks @Liya Tesfaye ');
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'progress' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.body).toBe(`Thanks @[Liya Tesfaye](${LIYA.id})`);
    expect(
      await screen.findByText('1 mention wasn’t linked because you reached today’s limit.'),
    ).toBeTruthy();
  });

  it('[NET-14] each link shows the domain readers will see, or what is wrong', async () => {
    open();
    await screen.findByRole('combobox', { name: 'Your post' }, SLOW);
    fireEvent.click(screen.getByRole('button', { name: 'Add link' }));
    fireEvent.change(screen.getByLabelText('Link 1'), {
      target: { value: 'https://xn--80ak6aa92e.com/pay' },
    });
    expect(
      screen.getByText('Readers see this link as аррӏе.com (xn--80ak6aa92e.com).'),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Link 1'), { target: { value: 'javascript:alert(1)' } });
    fireEvent.change(text(), { target: { value: 'Read this' } });
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'resource' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    expect(
      await screen.findByText('Enter a web address that starts with http:// or https://.'),
    ).toBeTruthy();
  });

  it('[ACC-03] an unverified member sees the verify prompt instead of "Post"', async () => {
    open({ verified: false });
    await screen.findByRole('combobox', { name: 'Your post' }, SLOW);
    expect(await screen.findByText('Verify your email to continue.', {}, SLOW)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Post' })).toBeNull();
  });
});
