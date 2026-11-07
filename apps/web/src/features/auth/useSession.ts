import type { SessionResponse, SessionUser } from '@ayoungvest/shared';
import { useQuery } from '@tanstack/react-query';

import { apiFetch } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';

// The session (PM0.3-S06; real since PP1.1-S10, D-244): GET /auth/session. Visitors get
// `{ user: null, csrfToken: null }`. Type-only imports keep Zod out of the first load (D-200).
// Client checks are UX only; the API enforces access (C-1).

export type { SessionUser };
export type Session = SessionResponse;

export const VISITOR: Session = { user: null, csrfToken: null };

export function fetchSession(): Promise<Session> {
  return apiFetch<Session>('/auth/session');
}

export function useSession() {
  return useQuery({ queryKey: keys.session(), queryFn: fetchSession, staleTime: Infinity });
}
