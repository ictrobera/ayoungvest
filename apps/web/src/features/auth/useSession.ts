import { useQuery } from '@tanstack/react-query';

import { keys } from '@/shared/api/keys';

// The session (PM0.3-S06): a visitor stub until P1.1, which replaces only `fetchSession` with
// `GET /auth/session` (same shape). Client checks are UX only; the API enforces access (C-1).

export type SessionUser = {
  id: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  roles: string[];
  status: string;
  locale: string;
  calendar: string;
};

export type Session = { user: SessionUser | null; csrfToken: string | null };

export const VISITOR: Session = { user: null, csrfToken: null };

export async function fetchSession(): Promise<Session> {
  // Dev/test builds only (D-199): MODE is replaced at build time, so a production build contains
  // neither this branch nor the dev-session chunk (checked by tools/ci/check-web-prod-bundle.mjs).
  if (import.meta.env.MODE !== 'production') {
    const { readDevSession } = await import('./dev-session');
    return readDevSession() ?? VISITOR;
  }
  return VISITOR;
}

export function useSession() {
  return useQuery({ queryKey: keys.session(), queryFn: fetchSession, staleTime: Infinity });
}
