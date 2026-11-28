import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../test/render-app';

import { CurationReportsPage } from './pages/CurationReportsPage';
import { ModerationQueuePage } from './pages/ModerationQueuePage';

// The moderation queues (PP1.11-S08a; TRS-03, OPP-07; D-499): urgent and overdue badges, the
// reasons, the owner and when it is due; the Admin tab only for admins; curators' Reports tab.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const DUE = new Date(Date.now() + 5.5 * 3_600_000).toISOString(); // "in 5 hours", with margin
const CASE = {
  id: 'c1',
  targetType: 'post',
  targetId: 'p1',
  queue: 'moderation',
  status: 'open',
  urgent: true,
  overdue: false,
  reviewDueAt: DUE,
  reportCount: 2,
  openedAt: new Date().toISOString(),
  resolvedAt: null,
  owner: { id: 'u1', displayName: 'Abel', role: 'member', status: 'suspended' },
  snapshot: { title: null, text: 'Send 500 birr to get the grant' },
  reports: [
    { id: 'r1', reason: 'scam_fraud', details: null, status: 'pending', createdAt: '' },
    { id: 'r2', reason: 'scam_fraud', details: null, status: 'pending', createdAt: '' },
  ],
};

function api(roles: string[]) {
  const paths: string[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(String(input), 'http://x');
    const path = url.pathname.replace(/^\/api\/v1/, '');
    if (path === '/auth/session') {
      return json(200, {
        data: {
          user: { id: 'me', email: 'me@example.com', emailVerified: true, roles },
          csrfToken: 'c',
        },
      });
    }
    paths.push(path + url.search);
    return json(200, { data: [CASE], nextCursor: null });
  });
  return paths;
}

describe('the moderation queue', () => {
  it('shows each case with its badges, reasons, owner and review target', async () => {
    const paths = api(['member', 'moderator']);
    renderApp(<ModerationQueuePage />);
    expect(await screen.findByText('Send 500 birr to get the grant')).toBeTruthy();
    expect(screen.getByText('Urgent')).toBeTruthy();
    expect(screen.getByText('2 reports')).toBeTruthy();
    expect(screen.getByText('Scam or fraud')).toBeTruthy();
    expect(screen.getByText(/By Abel \(Member\) · Suspended/)).toBeTruthy();
    expect(screen.getByText(/Review due in 5 hours/)).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Admin' })).toBeNull(); // moderators: no Admin queue
    expect(paths[0]).toBe('/moderation/cases?queue=moderation&status=open');
  });

  it('admins also see the Admin queue', async () => {
    api(['member', 'admin']);
    renderApp(<ModerationQueuePage />);
    expect(await screen.findByRole('tab', { name: 'Admin' })).toBeTruthy();
  });
});

describe('the curators’ Reports tab', () => {
  it('lists the curation queue next to the listings', async () => {
    const paths = api(['member', 'curator']);
    renderApp(<CurationReportsPage />);
    expect(await screen.findByRole('link', { name: 'Listings' })).toBeTruthy();
    await waitFor(() => expect(paths).toContain('/moderation/cases?queue=curation&status=open'));
  });
});
