import { getOpportunityPreferences, searchOpportunities, viewerTimeZone } from './api';
import { OPPORTUNITY_PARAMS, toApiParams, type OpportunityState } from './opportunity-filters';

import { fetchSession } from '@/features/auth/useSession';
import { keys } from '@/shared/api/keys';
import { queryClient } from '@/shared/api/query-client';

/**
 * Starts the Hub's requests during navigation, while the router loads the page's chunk
 * (PP1.14-S05b, PERF-01, D-598): the first page of the list for the filters in the URL (the same
 * key as `OpportunitiesPage`), and a member's "Include unverified" preference once the session
 * says who it is. Never awaited; the page's own query options take over when it mounts, so the
 * paging function here is never used.
 */
export function prefetchHub(url: URL): void {
  const state = Object.fromEntries(
    OPPORTUNITY_PARAMS.map((name) => [name, url.searchParams.get(name) ?? '']),
  ) as OpportunityState;
  const timeZone = viewerTimeZone();
  void queryClient.prefetchInfiniteQuery({
    queryKey: keys.opportunities.list({ ...state, tz: timeZone }),
    queryFn: ({ pageParam, signal }) =>
      searchOpportunities(toApiParams(state, pageParam, timeZone), signal),
    initialPageParam: 1,
    getNextPageParam: () => undefined,
  });
  void queryClient
    .fetchQuery({ queryKey: keys.session(), queryFn: fetchSession, staleTime: Infinity })
    .then((session) => {
      if (!session.user) return;
      return queryClient.prefetchQuery({
        queryKey: keys.opportunities.preferences(),
        queryFn: getOpportunityPreferences,
      });
    })
    .catch(() => {}); // the page asks again and shows the error
}
