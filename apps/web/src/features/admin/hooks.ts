import type { SetRolesRequest } from '@ayoungvest/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  getSystemStatus,
  getUser,
  listAuditEvents,
  searchUsers,
  sendTestError,
  setUserRoles,
  verifyAuditChain,
  type AuditFilters,
  type UserFilters,
} from './api';

import { keys } from '@/shared/api/keys';

// Admin console queries (PP1.2-S03).

/** Only the non-empty filters, so equal searches share one cache entry. */
const present = (filters: Record<string, string | undefined>) =>
  Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) as Record<string, string>;

export function useAuditEvents(filters: AuditFilters) {
  const normalized = present(filters);
  return useInfiniteQuery({
    queryKey: keys.admin.audit(normalized),
    queryFn: ({ pageParam }) => listAuditEvents(normalized, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

/** Runs on demand: re-checks the whole chain on the server. */
export function useVerifyAuditChain() {
  return useMutation({ mutationFn: verifyAuditChain });
}

/** Admins only; `enabled: false` for other staff (the overdue notice, PP1.13-S04b). */
export function useSystemStatus({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: keys.admin.systemStatus(), queryFn: getSystemStatus, enabled });
}

/** Sends one test error to error tracking (PP1.14-S00b); the D-172 check on production. */
export function useSendTestError() {
  return useMutation({ mutationFn: sendTestError });
}

export function useAdminUsers(filters: UserFilters) {
  const normalized = present(filters);
  return useInfiniteQuery({
    queryKey: keys.admin.users(normalized),
    queryFn: ({ pageParam }) => searchUsers(normalized, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useAdminUser(id: string) {
  return useQuery({ queryKey: keys.admin.user(id), queryFn: () => getUser(id) });
}

/** Saves the roles; then the admin lists, the user and (for a self-change) the session reload. */
export function useSetUserRoles(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SetRolesRequest) => setUserRoles(id, body),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.admin.all() });
      await queryClient.invalidateQueries({ queryKey: keys.session() });
    },
  });
}
