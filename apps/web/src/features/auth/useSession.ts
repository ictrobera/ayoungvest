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

/**
 * `retryOnMount: false`: a failed session check (offline) isn't started again just because
 * another component mounts. Otherwise the restart puts the session back to "pending", the
 * layout shows its skeleton instead of the page, the page mounts again and the loop never ends
 * (PP1.9-S10's Marketplace asks for the session itself). It still refreshes on reconnect.
 */
export function useSession() {
  return useQuery({
    queryKey: keys.session(),
    queryFn: fetchSession,
    staleTime: Infinity,
    retryOnMount: false,
  });
}
