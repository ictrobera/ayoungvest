import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../test/render-app';

import { AppealsPage } from './pages/AppealsPage';

// Appeals for reviewers (PP1.11-S09a; TRS-05; D-505): the list with the original action, the
// decide view with the record's reason and the case link, and the decision with a reason.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const APPEAL = {
  id: 'ap1',
  userId: 'u1',
  message: 'My post was a real grant, here is the link.',
  status: 'open',
  selfReview: false,
  decidedBy: null,
  overdue: true,
  reviewDueAt: new Date(Date.now() - 3_600_000).toISOString(),
  createdAt: new Date().toISOString(),
  decidedAt: null,
  action: {
    id: 'a1',
    action: 'hide_content',
    actorId: 'm1',
    actorRole: 'moderator',
    targetType: 'post',
    targetId: 'p1',
    reasonCode: 'scam_fraud',
    reason: 'Asks for a fee before the grant',
    caseId: 'c1',
    createdAt: new Date().toISOString(),
  },
};

function api(roles: string[]) {
  const calls: { method: string; path: string; body?: unknown }[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input), 'http://x');
    const path = url.pathname.replace(/^\/api\/v1/, '');
    if (path === '/auth/session') {
      return json(200, { data: { user: { id: 'me', roles }, csrfToken: 'c' } });
    }
    calls.push({
      method: init?.method ?? 'GET',
      path: path + url.search,
      ...(init?.body ? { body: JSON.parse(String(init.body)) as unknown } : {}),
    });
    if (init?.method === 'POST') return json(200, { data: { selfReview: false } });
    return json(200, { data: [APPEAL] });
  });
  return calls;
}

describe('the appeals list', () => {
  it('shows the appeal, decides it with a reason (overturn)', async () => {
    const calls = api(['member', 'moderator']);
    renderApp(<AppealsPage />);
    expect(await screen.findByText('Hidden · Post')).toBeTruthy();
    expect(screen.getByText('Overdue')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Self-reviews' })).toBeNull(); // admins only
    fireEvent.click(screen.getByRole('button', { name: 'Decide' }));
    const dialog = await screen.findByRole('dialog', { name: 'Decide the appeal' });
    expect(dialog.textContent).toContain('Asks for a fee before the grant');
    expect(dialog.textContent).toContain('My post was a real grant');
    fireEvent.click(screen.getByRole('radio', { name: 'Overturn' }));
    const button = screen.getByRole('button', { name: 'Overturn the decision' });
    expect(button).toHaveProperty('disabled', true); // a reason first
    fireEvent.change(screen.getByLabelText('Reason for the record'), {
      target: { value: 'The grant is real; the fee was refundable.' },
    });
    fireEvent.click(button);
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
    expect(calls.find((c) => c.method === 'POST')).toEqual({
      method: 'POST',
      path: '/moderation/appeals/ap1/decide',
      body: { decision: 'overturned', reason: 'The grant is real; the fee was refundable.' },
    });
    expect(calls[0]!.path).toBe('/moderation/appeals?status=open');
  });

  it('admins also have the Self-reviews tab', async () => {
    api(['member', 'admin']);
    renderApp(<AppealsPage />);
    expect(await screen.findByRole('link', { name: 'Self-reviews' })).toBeTruthy();
  });
});
