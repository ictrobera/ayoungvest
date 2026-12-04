import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../../test/render-app';
import { sessionFor } from '../../../../test/session';

import { AuditLogPage } from './AuditLogPage';

import { errorReporting } from '@/features/error-reporting/error-reporting';

// The audit log viewer (PP1.2-S03, TRS-06; D-251 A-4); Verify chain and the dead-letter warning
// (PP1.2-S04, D-253, D-254); Send a test error (PP1.14-S00b, D-592; from the browser too, PP1.14-S09,
// D-602).

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const event = (seq: number, overrides: Record<string, unknown> = {}) => ({
  seq: String(seq),
  createdAt: '2026-11-05T08:00:00.000Z',
  actor: { id: 'u-admin', displayName: 'Almaz Admin' },
  actorRole: 'admin',
  action: 'user.roles.set',
  target: { type: 'user', id: `u-${seq}`, label: 'Tigist Bekele' },
  reason: 'runs the opportunity desk',
  metadata: { before: ['member'], after: ['member', 'curator'] },
  ...overrides,
});

function fakeApi({
  events = [event(2), event(1)],
  dead = 0,
  verify = { valid: true, checkedCount: 2 } as Record<string, unknown>,
  testError = json(200, { data: { reported: true } }),
} = {}) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/auth/session')) return json(200, { data: sessionFor('admin') });
    if (url.endsWith('/admin/system/test-error')) return testError.clone();
    if (url.includes('/admin/audit-events/verify')) return json(200, { data: verify });
    if (url.includes('/admin/audit-events')) return json(200, { data: events, nextCursor: null });
    if (url.endsWith('/admin/system/status'))
      return json(200, { data: { deadLetteredEvents: dead } });
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
}

const rows = async () => (await screen.findAllByRole('row')).slice(1); // without the header

describe('AuditLogPage', () => {
  it('shows who, what, target, why and details for each entry', async () => {
    fakeApi();
    renderApp(<AuditLogPage />, { path: '/admin/audit' });
    const [first] = await rows();
    const cells = within(first!).getAllByRole('cell');
    expect(cells[0]!.textContent).toContain('#2');
    expect(cells[1]!.textContent).toBe('Almaz AdminAdmin');
    expect(cells[2]!.textContent).toBe('Roles changeduser.roles.set');
    expect(cells[3]!.textContent).toBe('UserTigist Bekele');
    expect(cells[4]!.textContent).toBe('runs the opportunity desk');
    expect(within(cells[5]!).getByText('Show details')).toBeTruthy();
  });

  it('shows "System", "Deleted user", unknown action codes and a missing reason', async () => {
    fakeApi({
      events: [
        event(3, { actor: null, actorRole: 'system', reason: null, metadata: {} }),
        event(2, { actor: { id: 'u-gone', displayName: null } }),
        event(1, {
          action: 'opportunity.item.publish',
          target: { type: 'user', id: 'u-9', label: null },
        }),
      ],
    });
    renderApp(<AuditLogPage />, { path: '/admin/audit' });
    const [system, deleted, unknown] = await rows();
    expect(within(system!).getAllByRole('cell')[1]!.textContent).toBe('System');
    expect(within(system!).getByText('No reason given')).toBeTruthy();
    expect(within(system!).getByText('None')).toBeTruthy();
    expect(within(deleted!).getAllByRole('cell')[1]!.textContent).toBe('Deleted userAdmin');
    expect(within(unknown!).getAllByRole('cell')[2]!.textContent).toBe(
      'opportunity.item.publishopportunity.item.publish',
    );
    expect(within(unknown!).getAllByRole('cell')[3]!.textContent).toBe('UserDeleted user · u-9');
  });

  it('sends the filters from the URL and applies new ones', async () => {
    const api = fakeApi();
    renderApp(<AuditLogPage />, { path: '/admin/audit?targetId=u-7' });
    await rows();
    const listCalls = () =>
      api.mock.calls
        .map(([input]) => String(input))
        .filter((u) => u.includes('/admin/audit-events') && !u.includes('/verify'));
    expect(listCalls().at(-1)).toContain('targetId=u-7');
    expect((screen.getByLabelText('Target ID') as HTMLInputElement).value).toBe('u-7');
    fireEvent.change(screen.getByLabelText('Action'), { target: { value: 'user.roles.set' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() => expect(listCalls().at(-1)).toContain('action=user.roles.set'));
    expect(listCalls().at(-1)).toContain('targetId=u-7');
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(listCalls().at(-1)).toMatch(/\/admin\/audit-events$/));
  });

  it('says when nothing matches', async () => {
    fakeApi({ events: [] });
    renderApp(<AuditLogPage />, { path: '/admin/audit' });
    expect(await screen.findByText('No audit entries match these filters.')).toBeTruthy();
  });

  it('verifies the chain on demand: valid', async () => {
    fakeApi();
    renderApp(<AuditLogPage />, { path: '/admin/audit' });
    fireEvent.click(await screen.findByRole('button', { name: 'Verify chain' }));
    expect(await screen.findByText('Chain valid: 2 entries checked.')).toBeTruthy();
  });

  it('verifies the chain on demand: broken', async () => {
    fakeApi({ verify: { valid: false, firstBrokenSeq: '5', checkedCount: 4 } });
    renderApp(<AuditLogPage />, { path: '/admin/audit' });
    fireEvent.click(await screen.findByRole('button', { name: 'Verify chain' }));
    expect(
      await screen.findByText(
        'Chain broken at entry #5. Stop staff changes and follow the audit-log runbook.',
      ),
    ).toBeTruthy();
  });

  it.each([
    [
      json(200, { data: { reported: true } }),
      'Test error sent. It should appear in Sentry within a minute.',
    ],
    [json(200, { data: { reported: false } }), 'Error tracking is off here, so nothing was sent.'],
    [
      json(429, { error: { code: 'RATE_LIMITED', message: 'x', requestId: 'r' } }),
      "The test error couldn't be sent. Please wait a minute and try again.",
    ],
  ])('sends a test error and says what happened (%#)', async (response, text) => {
    const fetch = fakeApi({ testError: response });
    renderApp(<AuditLogPage />, { path: '/admin/audit' });
    fireEvent.click(await screen.findByRole('button', { name: 'Send a test error' }));
    expect(await screen.findByText(text)).toBeTruthy();
    const call = fetch.mock.calls.find(([input]) =>
      String(input).endsWith('/admin/system/test-error'),
    );
    expect((call?.[1] as RequestInit | undefined)?.method).toBe('POST');
  });

  it('also sends a browser test error when web error reporting is on (D-602 Q-7)', async () => {
    const report = vi.spyOn(errorReporting, 'report').mockImplementation(() => {});
    const enabled = errorReporting.enabled;
    Object.assign(errorReporting, { enabled: true });
    try {
      fakeApi();
      renderApp(<AuditLogPage />, { path: '/admin/audit' });
      fireEvent.click(await screen.findByRole('button', { name: 'Send a test error' }));
      expect(
        await screen.findByText(
          'Test errors sent from the server and from this browser. They should appear in Sentry within a minute.',
        ),
      ).toBeTruthy();
      expect(report).toHaveBeenCalledTimes(1);
      expect(report.mock.calls[0]![0]).toEqual(
        new Error('Test error sent by an admin from the browser (D-172 check)'),
      );
      expect(report.mock.calls[0]![1]).toBe('admin-test');
    } finally {
      Object.assign(errorReporting, { enabled });
    }
  });

  it('sends no browser test error when the server’s tracking is off', async () => {
    const report = vi.spyOn(errorReporting, 'report').mockImplementation(() => {});
    fakeApi({ testError: json(200, { data: { reported: false } }) });
    renderApp(<AuditLogPage />, { path: '/admin/audit' });
    fireEvent.click(await screen.findByRole('button', { name: 'Send a test error' }));
    expect(
      await screen.findByText('Error tracking is off here, so nothing was sent.'),
    ).toBeTruthy();
    expect(report).not.toHaveBeenCalled();
  });

  it('warns about dead-lettered events only when there are some (D-253)', async () => {
    fakeApi({ dead: 3 });
    renderApp(<AuditLogPage />, { path: '/admin/audit' });
    expect((await screen.findByRole('alert')).textContent).toContain(
      "3 emails or events couldn't be delivered",
    );
    cleanup();
    vi.restoreAllMocks();
    fakeApi({ dead: 0 });
    renderApp(<AuditLogPage />, { path: '/admin/audit' });
    await rows();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
