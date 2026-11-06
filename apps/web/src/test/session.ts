import type { SessionResponse } from '@ayoungvest/shared';
import { vi } from 'vitest';

// Unit-test sessions (PP1.1-S10): stubs `fetch` so GET /api/v1/auth/session answers as a visitor,
// a member or an admin; any other call gets a 404 envelope. Restore with `mockRestore()` or
// vi.restoreAllMocks(). Test code only (no dev override ships).

export const TEST_MEMBER = {
  id: 'test-member',
  email: 'member@example.com',
  displayName: 'Test Member',
  emailVerified: true,
  roles: ['member'],
  status: 'active',
  locale: 'en',
  calendar: 'gregorian',
  theme: 'system',
  onboardingCompleted: true,
} satisfies NonNullable<SessionResponse['user']>;

export type TestRole = 'visitor' | 'member' | 'curator' | 'moderator' | 'admin';

export function sessionFor(as: TestRole): SessionResponse {
  if (as === 'visitor') return { user: null, csrfToken: null };
  const roles: NonNullable<SessionResponse['user']>['roles'] =
    as === 'member' ? ['member'] : ['member', as];
  return { user: { ...TEST_MEMBER, id: `test-${as}`, roles }, csrfToken: 'test-csrf' };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export function stubSession(as: TestRole) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.endsWith('/auth/session')) return json(200, { data: sessionFor(as) });
    return json(404, {
      error: { code: 'ROUTE_NOT_FOUND', message: 'Not found', requestId: 'test' },
    });
  });
}
