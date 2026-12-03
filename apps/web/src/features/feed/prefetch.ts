import { getFeed, getPicks, type FeedPage } from './api';

import { keys } from '@/shared/api/keys';
import { queryClient } from '@/shared/api/query-client';

/**
 * Starts the home feed's requests during navigation, while the router loads the page's chunk
 * (PP1.14-S05b, PERF-01, D-598). The same keys and first page as `useFeed` and `usePicks`, so the
 * page finds them fresh (30 s) and doesn't ask again. Never awaited: a failure is the page's to show.
 */
export function prefetchHomeFeed(): void {
  void queryClient.prefetchInfiniteQuery({
    queryKey: keys.feed.home(),
    queryFn: ({ pageParam }) => getFeed(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: FeedPage) => last.nextCursor ?? undefined,
  });
  void queryClient.prefetchQuery({ queryKey: keys.feed.picks(), queryFn: getPicks });
}
