import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../test/render-app';

import { AppealPage } from './pages/AppealPage';

// The appeal page by emailed link (PP1.11-S10a; TRS-05; D-511): the decision and reason, the
// reviewed version read-only, the appeal, the confirmation; refusals and used links said plainly.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const CONTEXT = {
  actionId: 'a1',
  action: 'remove_content',
  reasonCode: 'scam_fraud',
  createdAt: '2026-11-20T10:00:00.000Z',
  until: null,
  appealableUntil: '2026-12-20T10:00:00.000Z',
  eligible: true,
  refusal: null,
  snapshot: { title: null, text: 'Grant for founders, pay the fee to apply', links: [] },
};
const PATH = '/appeal?token=abcdefghijklmnopqrstuvwxyz';

function api(context: Response, send: () => Response = () => json(201, { data: { id: 'ap1' } })) {
  const bodies: unknown[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const path = new URL(String(input), 'http://x').pathname.replace(/^\/api\/v1/, '');
    if (path === '/auth/session') return json(200, { data: { user: null, csrfToken: null } });
    if (init?.method === 'POST') {
      bodies.push(JSON.parse(String(init.body)));
      return send();
    }
    return context.clone();
  });
  return bodies;
}

describe('the appeal page', () => {
  it('shows the decision and the reviewed version, sends the appeal, then confirms', async () => {
    const bodies = api(json(200, { data: CONTEXT }));
    renderApp(<AppealPage />, { path: PATH });
    expect(await screen.findByText('Moderators removed your content')).toBeTruthy();
    expect(screen.getByText('Scam or fraud')).toBeTruthy();
    expect(screen.getByText('Grant for founders, pay the fee to apply')).toBeTruthy();
    const send = screen.getByRole('button', { name: 'Send appeal' });
    expect(send).toHaveProperty('disabled', true); // at least 10 characters
    fireEvent.change(screen.getByLabelText('Why should we look at this again?'), {
      target: { value: 'The grant is real; the fee is a refundable deposit.' },
    });
    fireEvent.click(send);
    expect(
      await screen.findByText(
        'Thanks — we’ll review your appeal within 7 days and let you know by email.',
      ),
    ).toBeTruthy();
    expect(bodies).toEqual([
      {
        token: 'abcdefghijklmnopqrstuvwxyz',
        message: 'The grant is real; the fee is a refundable deposit.',
      },
    ]);
  });

  it('says plainly when it was already appealed, or the link was used', async () => {
    api(json(200, { data: { ...CONTEXT, eligible: false, refusal: 'ALREADY_APPEALED' } }));
    renderApp(<AppealPage />, { path: PATH });
    expect(
      await screen.findByText(
        'You’ve already appealed this decision. We’ll let you know the outcome.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send appeal' })).toBeNull();
    cleanup();
    vi.restoreAllMocks();

    api(json(422, { error: { code: 'TOKEN_INVALID', message: 'x', requestId: 'r', details: {} } }));
    renderApp(<AppealPage />, { path: PATH });
    await waitFor(() =>
      expect(screen.getByText(/This appeal link has expired or was already used/)).toBeTruthy(),
    );
  });
});
