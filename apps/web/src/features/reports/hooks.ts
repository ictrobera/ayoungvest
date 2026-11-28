import { useInfiniteQuery } from '@tanstack/react-query';

import { listMyReports } from './api';

import { keys } from '@/shared/api/keys';

/** My reports, newest first, a page at a time (S07a). */
export function useMyReports() {
  return useInfiniteQuery({
    queryKey: keys.myReports(),
    queryFn: ({ pageParam }) => listMyReports(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}
