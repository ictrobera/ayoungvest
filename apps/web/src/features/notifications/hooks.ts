import type { NotificationsPage } from '@ayoungvest/shared';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { useEffect } from 'react';

import { getUnreadCount, listNotifications, markRead, markSeen, readAll, undoReadAll } from './api';

import { useSession } from '@/features/auth/useSession';
import { keys } from '@/shared/api/keys';

// Notification queries (PP1.4-S03, COM-02, D-c, A-5). The bell checks every 60 s while the tab
// is visible (TanStack pauses intervals in background tabs) and on focus. After a change, other
// tabs of this browser are told at once; other devices catch up on their next check.

const POLL_MS = 60_000;
const CHANNEL = 'av-notifications';

let channel: BroadcastChannel | null | undefined;
const getChannel = () => {
  if (channel === undefined) {
    channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
  }
  return channel;
};

/** Refreshes this tab and tells the others. */
function changed(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: keys.notifications.all() });
  getChannel()?.postMessage('changed');
}

/** The bell badge; signed-in members only. Also listens for changes from other tabs. */
export function useUnreadCount() {
  const queryClient = useQueryClient();
  const signedIn = !!useSession().data?.user;
  useEffect(() => {
    const tabs = getChannel();
    if (!tabs) return;
    const refresh = () =>
      void queryClient.invalidateQueries({ queryKey: keys.notifications.all() });
    tabs.addEventListener('message', refresh);
    return () => tabs.removeEventListener('message', refresh);
  }, [queryClient]);
  return useQuery({
    queryKey: keys.notifications.count(),
    queryFn: getUnreadCount,
    enabled: signedIn,
    refetchInterval: POLL_MS,
    refetchOnWindowFocus: true,
    select: (data) => data.count,
  });
}

export function useNotifications(unreadOnly: boolean) {
  return useInfiniteQuery({
    queryKey: keys.notifications.list(unreadOnly),
    queryFn: ({ pageParam }) => listNotifications(unreadOnly, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

/** Opening the list clears the badge; the items stay unread (D-c). */
export function useMarkSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markSeen,
    onSuccess: () => {
      queryClient.setQueryData(keys.notifications.count(), { count: 0 });
      getChannel()?.postMessage('changed');
    },
  });
}

type Pages = InfiniteData<NotificationsPage>;

/** Shows rows as read straight away; the server answer refreshes everything. */
function markReadLocally(queryClient: QueryClient, ids: ReadonlySet<string> | 'all') {
  const readAt = new Date().toISOString();
  queryClient.setQueriesData<Pages>({ queryKey: keys.notifications.all() }, (data) =>
    data?.pages
      ? {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            data: page.data.map((n) =>
              !n.readAt && (ids === 'all' || ids.has(n.id)) ? { ...n, readAt } : n,
            ),
          })),
        }
      : data,
  );
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markRead,
    onMutate: (id) => markReadLocally(queryClient, new Set([id])),
    onSettled: () => changed(queryClient),
  });
}

export function useReadAll() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: readAll,
    onMutate: () => markReadLocally(queryClient, 'all'),
    onSettled: () => changed(queryClient),
  });
}

export function useUndoReadAll() {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: undoReadAll, onSettled: () => changed(queryClient) });
}
