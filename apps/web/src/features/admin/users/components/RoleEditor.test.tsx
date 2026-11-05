import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { renderApp, setupAppTest } from '../../../../test/render-app';
import { sessionFor } from '../../../../test/session';

import { RoleEditor } from './RoleEditor';

// The role editor (PP1.2-S05, ADM-01, TRS-06, SEC-03).

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const err = (status: number, code: string) =>
  json(status, { error: { code, message: code, requestId: 'r' } });

const target = {
  id: 'u-1',
  email: 'tigist@example.com',
  displayName: 'Tigist Bekele',
  roles: ['member'] as ('member' | 'curator' | 'moderator' | 'admin')[],
  status: 'active' as const,
  emailVerified: true,
  createdAt: '2026-11-01T08:00:00.000Z',
  lastActiveAt: null,
  counts: { auditActionsOnUser: 0, auditActionsByUser: 0 },
};

/** Answers the role change with `answer` (or 200 with the sent roles). */
function fakeApi(answer?: () => Response) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.endsWith('/auth/session')) return json(200, { data: sessionFor('admin') });
    if (url.endsWith('/admin/users/u-1/roles')) {
      if (answer) return answer();
      const body = JSON.parse(String(init?.body)) as { roles: string[] };
      return json(200, { data: { id: 'u-1', roles: body.roles } });
    }
    return err(404, 'ROUTE_NOT_FOUND');
  });
}
const putBodies = (api: ReturnType<typeof fakeApi>) =>
  api.mock.calls
    .filter(([input]) => String(input).endsWith('/roles'))
    .map(([, init]) => JSON.parse(String(init?.body)) as unknown);

const render = (isSelf = false, roles = target.roles) =>
  renderApp(<RoleEditor user={{ ...target, roles }} isSelf={isSelf} />, {
    path: '/admin/users/u-1',
  });
const reason = () => screen.getByLabelText('Reason');
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save roles' }));

describe('RoleEditor', () => {
  it('shows member always on and disabled, and the current staff roles', () => {
    fakeApi();
    render(false, ['member', 'moderator']);
    const member = screen.getByRole('checkbox', { name: 'Member' });
    expect(member.getAttribute('aria-checked')).toBe('true');
    expect(member.hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('checkbox', { name: 'Moderator' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(screen.getByRole('checkbox', { name: 'Curator' }).getAttribute('aria-checked')).toBe(
      'false',
    );
  });

  it('needs a reason of 5 to 500 characters and counts it', async () => {
    const api = fakeApi();
    render();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Curator' }));
    fireEvent.change(reason(), { target: { value: 'abcd' } });
    expect(screen.getByText('4/500')).toBeTruthy();
    save();
    expect(await screen.findByText('Give a reason of at least 5 characters.')).toBeTruthy();
    expect(putBodies(api)).toEqual([]);
  });

  it('saves the roles with member and the reason', async () => {
    const api = fakeApi();
    render();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Curator' }));
    fireEvent.change(reason(), { target: { value: 'runs the opportunity desk' } });
    save();
    expect(await screen.findByText('Roles saved.')).toBeTruthy();
    expect(putBodies(api)).toEqual([
      { roles: ['member', 'curator'], reason: 'runs the opportunity desk' },
    ]);
    expect((reason() as HTMLTextAreaElement).value).toBe('');
  });

  it('asks for the password when the API needs a recent re-authentication', async () => {
    fakeApi(() => err(403, 'REAUTH_REQUIRED'));
    render();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Curator' }));
    fireEvent.change(reason(), { target: { value: 'runs the opportunity desk' } });
    save();
    expect(await screen.findByRole('dialog', { name: "Confirm it's you" })).toBeTruthy();
  });

  it.each([
    ['LAST_ADMIN', 'There must always be at least one admin. Make someone else an admin first.'],
    [
      'USER_NOT_ELIGIBLE',
      'Staff roles can only be given to active accounts with a confirmed email.',
    ],
  ])('shows %s and keeps the typed values', async (code, message) => {
    fakeApi(() => err(409, code));
    render(false, ['member', 'admin']);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Admin' }));
    fireEvent.change(reason(), { target: { value: 'stepping down now' } });
    save();
    expect(await screen.findByText(message)).toBeTruthy();
    expect((reason() as HTMLTextAreaElement).value).toBe('stepping down now');
    expect(screen.getByRole('checkbox', { name: 'Admin' }).getAttribute('aria-checked')).toBe(
      'false',
    );
  });

  it('warns admins who remove their own admin role', async () => {
    fakeApi();
    render(true, ['member', 'admin']);
    expect(screen.queryByText(/lose access to the admin console/)).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Admin' }));
    await waitFor(() => expect(screen.getByText(/lose access to the admin console/)).toBeTruthy());
  });
});
