import type { ModerationCaseDetailDto } from '@ayoungvest/shared';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../test/render-app';

import { ActionForm } from './components/ActionForm';

// The action form (PP1.11-S08c; TRS-04; D-475, D-476, D-503): the fields each action needs, the
// reason preselected with the most reported one, presets for a suspension, abusive reports on a
// dismissal, and the reason for not following a suspension suggestion.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const DAY = 86_400_000;
const LISTING = { queue: 'curation', targetType: 'opportunity', owner: null } as const;
const report = (id: string, reason: string) => ({
  id,
  reason,
  details: null,
  status: 'pending',
  createdAt: new Date().toISOString(),
});
const CASE = {
  id: 'c1',
  targetType: 'post',
  targetId: 'p1',
  queue: 'moderation',
  status: 'open',
  urgent: false,
  overdue: false,
  reviewDueAt: null,
  reportCount: 3,
  openedAt: new Date().toISOString(),
  resolvedAt: null,
  owner: { id: 'u1', displayName: 'Abel', role: 'member', status: 'active' },
  snapshot: null,
  reports: [report('r1', 'spam'), report('r2', 'scam_fraud'), report('r3', 'scam_fraud')],
  snapshots: [],
  revisionsHref: null,
  actions: [],
  history: [],
  warnings: 0,
  suggestSuspension: false,
} as unknown as ModerationCaseDetailDto;

function api() {
  const bodies: Record<string, unknown>[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const path = new URL(String(input), 'http://x').pathname.replace(/^\/api\/v1/, '');
    if (path === '/auth/session') {
      return json(200, { data: { user: { id: 'me', roles: ['moderator'] }, csrfToken: 'c' } });
    }
    if (init?.method === 'POST')
      bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
    return json(201, { data: { actionIds: ['a1'] } });
  });
  return bodies;
}
const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
const reason = (text: string) =>
  fireEvent.change(screen.getByLabelText('Reason for the record'), { target: { value: text } });

describe('the action form', () => {
  it('hides with “also warn”, the reason preselected with the most reported one', async () => {
    const bodies = api();
    renderApp(<ActionForm item={CASE} />);
    choose('Hide it');
    expect(screen.getByRole('radio', { name: 'Scam or fraud' })).toHaveProperty(
      'ariaChecked',
      'true',
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Also warn the owner' }));
    const button = screen.getByRole('button', { name: 'Hide the item' });
    expect(button).toHaveProperty('disabled', true); // the record's reason first
    reason('Asks for a fee before the grant');
    fireEvent.click(button);
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({
      action: 'hide_content',
      reasonCode: 'scam_fraud',
      alsoWarn: true,
      until: null,
      abusiveReportIds: [],
    });
  });

  it('suspends for a preset number of days', async () => {
    const bodies = api();
    renderApp(<ActionForm item={CASE} />);
    choose('Suspend the owner');
    fireEvent.click(screen.getByRole('button', { name: '30 days' }));
    reason('Third scam this month');
    fireEvent.click(screen.getByRole('button', { name: 'Suspend the owner' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    const until = new Date(bodies[0]!.until as string).getTime();
    expect(Math.abs(until - (Date.now() + 30 * DAY))).toBeLessThan(60_000);
  });

  it('dismisses with single reports marked abusive', async () => {
    const bodies = api();
    renderApp(<ActionForm item={CASE} />);
    choose('Dismiss — no violation');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Report 1: Spam' }));
    reason('Ordinary progress post');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss the reports' }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toMatchObject({
      action: 'dismiss',
      reasonCode: null,
      abusiveReportIds: ['r1'],
    });
  });

  it('at the warning threshold, asks why not suspend', async () => {
    api();
    renderApp(<ActionForm item={{ ...CASE, warnings: 3, suggestSuspension: true }} />);
    choose('Warn the owner');
    expect(
      screen.getByText('The owner has 3 warnings that count. A suspension is suggested.'),
    ).toBeTruthy();
    reason('Another spam link');
    const button = screen.getByRole('button', { name: 'Warn the owner' });
    expect(button).toHaveProperty('disabled', true);
    fireEvent.change(screen.getByLabelText('Why not suspend? (required)'), {
      target: { value: 'First time in this category' },
    });
    expect(button).toHaveProperty('disabled', false);
  });

  it('curators only dismiss, hide or restore a listing', () => {
    api();
    renderApp(<ActionForm item={{ ...CASE, ...LISTING }} />);
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual([
      'dismiss',
      'hide_content',
      'restore_content',
    ]);
  });
});
