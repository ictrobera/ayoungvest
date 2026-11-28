import type { AdminUserDetail } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../test/render-app';

import { UserModerationPanel } from './components/UserModerationPanel';

// The Moderation panel on the admin user page (PP1.11-S09b; D-507): state, actions and cases;
// direct actions only for those the hierarchy allows; the search restriction for admins.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const person = (roles: string[]) =>
  ({
    id: 'u1',
    email: null,
    displayName: 'Abel',
    roles,
    status: 'active',
    emailVerified: true,
    createdAt: new Date().toISOString(),
    lastActiveAt: null,
    counts: { auditActionsOnUser: 0, auditActionsByUser: 0 },
  }) as AdminUserDetail;
const MEMBER = person(['member']);
const MODERATOR = person(['member', 'moderator']);
const OVERVIEW = {
  status: 'active',
  suspendedUntil: null,
  searchRestrictedUntil: null,
  actions: [
    {
      id: 'a1',
      action: 'warn_user',
      actorRole: 'moderator',
      reason: 'Spam again',
      reasonCode: 'spam',
      reasonCategory: 'spam_scams',
      suggestionOverrideReason: null,
      reversed: false,
      createdAt: new Date().toISOString(),
      targetType: 'post',
      caseId: 'c1',
    },
  ],
  cases: [
    {
      id: 'c1',
      targetType: 'post',
      queue: 'moderation',
      status: 'resolved',
      reportCount: 2,
      openedAt: new Date().toISOString(),
      resolvedAt: new Date().toISOString(),
    },
  ],
};

function api(roles: string[]) {
  const bodies: Record<string, unknown>[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const path = new URL(String(input), 'http://x').pathname.replace(/^\/api\/v1/, '');
    if (path === '/auth/session') {
      return json(200, { data: { user: { id: 'me', roles }, csrfToken: 'c' } });
    }
    if (init?.method === 'POST') {
      bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return json(201, { data: { actionIds: ['a2'] } });
    }
    return json(200, { data: OVERVIEW });
  });
  return bodies;
}

describe('the Moderation panel', () => {
  it('shows the actions and cases; a moderator may warn or suspend a member', async () => {
    const bodies = api(['member', 'moderator']);
    renderApp(<UserModerationPanel user={MEMBER} />);
    expect(await screen.findByText('Warned')).toBeTruthy();
    expect(screen.getByText(/Closed · 2 reports/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Restrict search' })).toBeNull(); // admins only
    fireEvent.click(screen.getByRole('button', { name: 'Act on this account' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Suspend' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Spam' }));
    fireEvent.click(screen.getByRole('button', { name: '3 days' }));
    fireEvent.change(screen.getByLabelText('Reason for the record'), {
      target: { value: 'Third spam this month' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Suspend Abel' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({ action: 'suspend_user', reasonCode: 'spam' });
  });

  it('a moderator gets no actions on another moderator; an admin restricts search', async () => {
    api(['member', 'moderator']);
    renderApp(<UserModerationPanel user={MODERATOR} />);
    await screen.findByText('Warned');
    expect(screen.queryByRole('button', { name: 'Act on this account' })).toBeNull();
    cleanup();
    api(['member', 'admin']);
    renderApp(<UserModerationPanel user={MODERATOR} />);
    expect(await screen.findByRole('button', { name: 'Act on this account' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restrict search' })).toBeTruthy();
  });
});
