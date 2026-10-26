import type { Session, SessionUser } from './useSession';

// __AV_DEV_ONLY__ (PM0.3-S06, A-3/D-199): a fake member or admin for dev and test builds, from
// VITE_DEV_SESSION or, at runtime, localStorage['av:dev-session'] (one test build serves every E2E
// case). Loaded only behind a build-time MODE check; must never appear in a production bundle.

export const DEV_SESSION_KEY = 'av:dev-session';
type DevRole = 'visitor' | 'member' | 'admin';

const isDevRole = (value: unknown): value is DevRole =>
  value === 'visitor' || value === 'member' || value === 'admin';

function storedRole(): string | null {
  try {
    return window.localStorage.getItem(DEV_SESSION_KEY);
  } catch {
    return null;
  }
}

const fakeUser = (role: 'member' | 'admin'): SessionUser => ({
  id: `dev-${role}`,
  email: `${role}@example.com`,
  displayName: role === 'admin' ? 'Dev Admin' : 'Dev Member',
  emailVerified: true,
  roles: role === 'admin' ? ['admin'] : [],
  status: 'active',
  locale: 'en',
  calendar: 'gregorian',
});

/** The fake session for the configured role, or null when none is set. */
export function readDevSession(): Session | null {
  const role = storedRole() ?? import.meta.env.VITE_DEV_SESSION;
  if (!isDevRole(role)) return null;
  return role === 'visitor'
    ? { user: null, csrfToken: null }
    : { user: fakeUser(role), csrfToken: null };
}
