import type { ConnectionStatusDto } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../test/render-app';

import { NetworkSummary } from './components/NetworkSummary';
import { ProfileNetworkActions } from './components/ProfileNetworkActions';
import { RequestCard } from './components/RequestCard';

// Profile network actions (PP1.5-S05, NET-01–04, ACC-03): the button for each relationship
// state, the connect dialog with the daily limit in local time, follow, and the verify prompt.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const HANA = { userId: 'hana', name: 'Hana' };
const SUMMARY = { userId: 'hana', own: false };
const INCOMING = 'incoming' as const;
const OUTGOING = 'outgoing' as const;
const EXPIRED = 'expired' as const;
type Call = { method: string; path: string; body?: unknown };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function show(
  status: Partial<ConnectionStatusDto>,
  { verified = true, answer }: { verified?: boolean; answer?: (call: Call) => Response } = {},
) {
  const calls: Call[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const path = new URL(String(input), 'http://x').pathname.replace(/^\/api\/v1/, '');
    const method = init?.method ?? 'GET';
    if (path === '/auth/session') {
      return json(200, {
        data: {
          user: { id: 'me', email: 'me@example.com', emailVerified: verified },
          csrfToken: 'c',
        },
      });
    }
    if (path.startsWith('/me/connection-status/')) {
      return json(200, {
        data: { status: 'none', requestId: null, following: false, followsYou: false, ...status },
      });
    }
    const call = {
      method,
      path,
      ...(init?.body ? { body: JSON.parse(String(init.body)) as unknown } : {}),
    };
    calls.push(call);
    return answer?.(call) ?? new Response(null, { status: 204 });
  });
  renderApp(<ProfileNetworkActions {...HANA} />);
  return calls;
}

describe('the connect button', () => {
  it('Connect opens the note dialog and sends the request', async () => {
    const calls = show({}, { answer: () => json(201, { data: { id: 'r1', status: 'pending' } }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Connect' }));
    fireEvent.change(screen.getByLabelText('Add a note (optional)'), {
      target: { value: 'Hi Hana' },
    });
    expect(screen.getByText('7 of 300 characters')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }));
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'POST',
        path: '/connections/requests',
        body: { addresseeId: 'hana', note: 'Hi Hana' },
      }),
    );
  });

  it('the daily limit says when more requests are possible', async () => {
    show(
      {},
      {
        answer: () =>
          json(429, {
            error: {
              code: 'CONNECTION_DAILY_LIMIT',
              message: 'x',
              requestId: 'r',
              details: { retryAt: '2026-11-09T08:30:00.000Z' },
            },
          }),
      },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Connect' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText(/You can send more after .*2026/)).toBeTruthy();
  });

  it('when they asked first: Accept and Decline', async () => {
    const calls = show({ status: 'pending_incoming', requestId: 'r9' });
    fireEvent.click(await screen.findByRole('button', { name: 'Accept' }));
    await waitFor(() =>
      expect(calls).toContainEqual({ method: 'POST', path: '/connections/requests/r9/accept' }),
    );
    expect(screen.getByRole('button', { name: 'Decline' })).toBeTruthy();
  });

  it('Pending and Connected show their states', async () => {
    show({ status: 'pending_outgoing', requestId: 'r1' });
    expect(await screen.findByRole('button', { name: /Pending/ })).toBeTruthy();
    cleanup();
    show({ status: 'connected', following: true });
    expect(await screen.findByRole('button', { name: /Connected/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Unfollow Hana' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });
});

describe('verify first (ACC-03)', () => {
  it('an unconfirmed email shows the prompt instead of the buttons', async () => {
    show({}, { verified: false });
    expect(await screen.findByText('Verify your email to continue.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Connect' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Resend verification email' })).toBeTruthy();
  });
});

describe('counts and mutual connections (S06)', () => {
  it('shows counts and "Dawit and 2 other mutual connections"', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://x').pathname.replace(/^\/api\/v1/, '');
      if (path === '/auth/session') {
        return json(200, {
          data: { user: { id: 'me', email: 'me@example.com', emailVerified: true } },
        });
      }
      if (path.endsWith('/network-counts'))
        return json(200, { data: { connections: 1, followers: 12 } });
      return json(200, {
        data: { total: 3, members: [{ id: 'd', displayName: 'Dawit', avatarUrl: null }] },
      });
    });
    renderApp(<NetworkSummary {...SUMMARY} />);
    expect(await screen.findByText('1 connection · 12 followers')).toBeTruthy();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Dawit and 2 other mutual connections' }),
    );
    expect((await screen.findByRole('link', { name: /Dawit/ })).getAttribute('href')).toBe('/u/d');
  });
});

describe('request cards (S07)', () => {
  const request = {
    id: 'r1',
    member: { id: 'hana', displayName: 'Hana', avatarUrl: null },
    note: 'We met at the meetup.',
    status: 'pending' as const,
    createdAt: '2026-11-01T00:00:00.000Z',
    expiresAt: '2026-12-01T00:00:00.000Z',
  };

  it('received: the note, Accept and Decline; sent and expired: Send again', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json(200, { data: null }));
    renderApp(<RequestCard request={request} direction={INCOMING} />);
    expect(screen.getByText('We met at the meetup.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Decline' })).toBeTruthy();
    cleanup();
    renderApp(<RequestCard request={{ ...request, status: EXPIRED }} direction={OUTGOING} />);
    expect(screen.getByText('Expired')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send again' })).toBeTruthy();
    cleanup();
    renderApp(<RequestCard request={request} direction={OUTGOING} />);
    expect(screen.getByText(/Pending · expires/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Withdraw request' })).toBeTruthy();
  });
});
