import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as api from './api';
import type { Paged } from './api';

import { keys } from '@/shared/api/keys';

// Relationship state and actions (PP1.5-S05). Every action refreshes the network queries and the
// profile (counts, follows); the status refetches on focus, so a change in another tab shows.

export function useConnectionStatus(userId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.network.status(userId),
    queryFn: () => api.getConnectionStatus(userId),
    enabled,
    refetchOnWindowFocus: true,
  });
}

/** A network action; afterwards the relationship and the profile are fetched again. */
export function useNetworkAction<T>(run: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: keys.network.all() });
      await queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
  });
}

/** A paged network list ("Show more"), PP1.5-S07/S08. */
export function usePaged<T>(key: readonly unknown[], load: (cursor?: string) => Promise<Paged<T>>) {
  return useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => load(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}
