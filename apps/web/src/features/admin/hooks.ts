import { useInfiniteQuery } from '@tanstack/react-query';

import { listAuditEvents, type AuditFilters } from './api';

import { keys } from '@/shared/api/keys';

// Admin console queries (PP1.2-S03).

export function useAuditEvents(filters: AuditFilters) {
  const normalized = Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) as Record<
    string,
    string
  >;
  return useInfiniteQuery({
    queryKey: keys.admin.audit(normalized),
    queryFn: ({ pageParam }) => listAuditEvents(normalized, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}
