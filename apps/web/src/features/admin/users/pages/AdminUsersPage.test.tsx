import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ROUTES } from '../../../../app/routes';
import { renderApp, setupAppTest } from '../../../../test/render-app';
import { sessionFor, type TestRole } from '../../../../test/session';

import { AdminUserDetailPage } from './AdminUserDetailPage';
import { AdminUsersPage } from './AdminUsersPage';

// Users search and detail (PP1.2-S04, ADM-01): read-only for everyone; moderators see no emails
// (D-252) and no audit link (they can't open the log); copy waits for approval.

beforeAll(setupAppTest);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const user = (overrides: Record<string, unknown> = {}) => ({
  id: 'u-1',
  email: 'tigist@example.com',
  displayName: 'Tigist Bekele',
  roles: ['member', 'curator'],
  status: 'active',
  emailVerified: true,
  createdAt: '2026-11-01T08:00:00.000Z',
  ...overrides,
});

function fakeApi(as: TestRole, users = [user()]) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/auth/session')) return json(200, { data: sessionFor(as) });
    if (url.includes('/admin/users/u-1')) {
      return json(200, {
        data: {
          ...user(as === 'admin' ? {} : { email: null }),
          lastActiveAt: null,
          counts: { auditActionsOnUser: 2, auditActionsByUser: 0 },
        },
      });
    }
    if (url.includes('/admin/users')) return json(200, { data: users, nextCursor: null });
    return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: 'x', requestId: 'r' } });
  });
}
const userCalls = (api: ReturnType<typeof fakeApi>) =>
  api.mock.calls.map(([input]) => String(input)).filter((u) => u.includes('/admin/users'));

describe('AdminUsersPage', () => {
  it('lists users with name, email, roles, status and email state', async () => {
    fakeApi('admin');
    renderApp(<AdminUsersPage />, { path: '/admin/users' });
    const link = await screen.findByRole('link', { name: /Tigist Bekele/ });
    expect(link.getAttribute('href')).toBe('/admin/users/u-1');
    for (const text of ['tigist@example.com', 'Member', 'Curator', 'Active', 'Email confirmed']) {
      expect(within(link).getByText(text)).toBeTruthy();
    }
    expect(screen.getByText('Search by name, email address or account ID.')).toBeTruthy();
  });

  it('moderators get the name-only hint and no emails (D-252)', async () => {
    fakeApi('moderator', [user({ email: null })]);
    renderApp(<AdminUsersPage />, { path: '/admin/users' });
    const link = await screen.findByRole('link', { name: /Tigist Bekele/ });
    expect(within(link).queryByText('tigist@example.com')).toBeNull();
    expect(screen.getByText('Search by name or account ID.')).toBeTruthy();
  });

  it('searches 300 ms after typing and filters by role and status', async () => {
    const api = fakeApi('admin');
    renderApp(<AdminUsersPage />, { path: '/admin/users' });
    await screen.findByRole('link', { name: /Tigist/ });
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: ' tig ' } });
    expect(userCalls(api).some((u) => u.includes('q='))).toBe(false); // not yet
    await waitFor(() => expect(userCalls(api).at(-1)).toContain('q=tig'), { timeout: 2000 });
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'curator' } });
    await waitFor(() => expect(userCalls(api).at(-1)).toContain('role=curator'));
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'suspended' } });
    await waitFor(() => expect(userCalls(api).at(-1)).toContain('status=suspended'));
    expect(userCalls(api).at(-1)).toContain('q=tig');
  });

  it('opening a result right after typing stays on the detail (pending search cancelled)', async () => {
    fakeApi('admin');
    renderApp(
      <Routes>
        <Route path={ROUTES.adminUsers} element={<AdminUsersPage />} />
        <Route path={ROUTES.adminUser} element={<AdminUserDetailPage />} />
      </Routes>,
      { path: '/admin/users' },
    );
    const link = await screen.findByRole('link', { name: /Tigist Bekele/ });
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'tig' } });
    fireEvent.click(link);
    expect(await screen.findByRole('link', { name: 'Back to users' })).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 500)); // past the 300 ms search delay
    expect(screen.getByRole('link', { name: 'Back to users' })).toBeTruthy();
    expect(screen.queryByLabelText('Search')).toBeNull();
  });

  it('says when no users match', async () => {
    fakeApi('admin', []);
    renderApp(<AdminUsersPage />, { path: '/admin/users' });
    expect(await screen.findByText('No users match')).toBeTruthy();
  });
});

describe('AdminUserDetailPage', () => {
  // A route, so useParams sees the id.
  const detail = (as: TestRole) => {
    fakeApi(as);
    renderApp(
      <Routes>
        <Route path={ROUTES.adminUser} element={<AdminUserDetailPage />} />
      </Routes>,
      { path: '/admin/users/u-1' },
    );
  };

  it('shows the basics, counts and, for admins, the link to the audit entries', async () => {
    detail('admin');
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Tigist Bekele');
    expect(screen.getByText('tigist@example.com')).toBeTruthy();
    expect(screen.getByText('Never')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    const link = await screen.findByRole('link', { name: 'View entries about this user' });
    expect(link.getAttribute('href')).toBe('/admin/audit?targetType=user&targetId=u-1');
    expect(screen.getByRole('link', { name: 'Back to users' })).toBeTruthy();
  });

  it('moderators see no email and no audit link', async () => {
    detail('moderator');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText('tigist@example.com')).toBeNull();
    expect(screen.queryByRole('link', { name: 'View entries about this user' })).toBeNull();
  });
});
