import type { CreatePostInput } from '@ayoungvest/shared';
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import {
  createComment,
  createPost,
  deleteComment,
  deleteUpdate,
  deletePost,
  editComment,
  editPost,
  editUpdate,
  getFeed,
  getPicks,
  getPost,
  listActivity,
  listComments,
  listLikers,
  listReplies,
  listUpdates,
  postUpdate,
  removeComment,
  searchMentions,
  type ActivityPage,
  type CommentPage,
  type CommentTarget,
  type FeedPage,
  type LikerPage,
  type LikeTargetType,
  type UpdatePage,
} from './api';

import { keys } from '@/shared/api/keys';

// Post queries (PP1.8-S13).

/** Publishes a post; feeds and activity load it fresh. */
export function useCreatePost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePostInput) => createPost(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.feed.all() }),
  });
}

/** Suggestions for an @mention; nothing is asked until a letter is typed. */
export function useMentionSearch(q: string) {
  return useQuery({
    queryKey: keys.feed.mentions(q),
    queryFn: () => searchMentions(q),
    enabled: q.trim().length > 0,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}

/** Edits or deletes a post; feeds and activity load it fresh. */
export function useChangePost() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.feed.all() });
  return {
    edit: useMutation({
      mutationFn: ({ id, ...input }: { id: string; body: string; category: string }) =>
        editPost(id, input),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => deletePost(id), onSuccess: refresh }),
  };
}

// Comments (PP1.8-S15).

const nextPage = (last: CommentPage) => last.nextCursor ?? undefined;

/** Top comments of a post or an update, oldest first, 20 at a time. */
export function useComments(target: CommentTarget) {
  return useInfiniteQuery({
    queryKey: keys.feed.comments(target.targetType, target.targetId),
    queryFn: ({ pageParam }) => listComments(target, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextPage,
  });
}

/** All replies of a comment, asked for only after "View more replies". */
export function useReplies(id: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: keys.feed.replies(id),
    queryFn: ({ pageParam }) => listReplies(id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextPage,
    enabled,
  });
}

/** Writing, editing, deleting and removing comments; the thread and its replies load fresh. */
export function useCommentActions(target: CommentTarget) {
  const queryClient = useQueryClient();
  const onSuccess = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: keys.feed.comments(target.targetType, target.targetId),
      }),
      queryClient.invalidateQueries({ queryKey: ['feed', 'replies'] }),
    ]);
  return {
    create: useMutation({
      mutationFn: (input: { body: string; parentId?: string }) =>
        createComment({ ...target, ...input }),
      onSuccess,
    }),
    edit: useMutation({
      mutationFn: ({ id, body }: { id: string; body: string }) => editComment(id, body),
      onSuccess,
    }),
    remove: useMutation({
      mutationFn: ({ id, as }: { id: string; as: 'author' | 'moderator' }) =>
        as === 'author' ? deleteComment(id) : removeComment(id),
      onSuccess,
    }),
  };
}

// Likes (PP1.8-S16).

/** Who liked it, 20 at a time; asked for only while the list is open. */
export function useLikers(type: LikeTargetType, id: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: keys.feed.likers(type, id),
    queryFn: ({ pageParam }) => listLikers(type, id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: LikerPage) => last.nextCursor ?? undefined,
    enabled,
  });
}

// The home feed and one post (PP1.8-S17).

/** The home feed, 20 at a time, loaded again when the member comes back to the tab. */
export function useFeed() {
  return useInfiniteQuery({
    queryKey: keys.feed.home(),
    queryFn: ({ pageParam }) => getFeed(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: FeedPage) => last.nextCursor ?? undefined,
    refetchOnWindowFocus: true,
  });
}

/** One post; a 404 is an answer (members-only, or gone), not worth retrying. */
export function usePost(id: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.feed.post(id),
    queryFn: () => getPost(id),
    retry: false,
    enabled,
  });
}

/** Picks for a new member (PP1.8-S18), built fresh by the server each time. */
export function usePicks() {
  return useQuery({ queryKey: keys.feed.picks(), queryFn: getPicks });
}

// Project updates (PP1.8-S20).

/** A project's progress log, newest first. */
export function useUpdates(projectId: string) {
  return useInfiniteQuery({
    queryKey: keys.feed.updates(projectId),
    queryFn: ({ pageParam }) => listUpdates(projectId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: UpdatePage) => last.nextCursor ?? undefined,
  });
}

/** Posting, editing and deleting or removing updates; the log and the feed load fresh. */
export function useUpdateActions(projectId: string) {
  const queryClient = useQueryClient();
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: keys.feed.all() });
  return {
    post: useMutation({
      mutationFn: (input: { body: string; mediaIds: string[] }) => postUpdate(projectId, input),
      onSuccess,
    }),
    edit: useMutation({
      mutationFn: ({ id, body }: { id: string; body: string }) => editUpdate(projectId, id, body),
      onSuccess,
    }),
    remove: useMutation({ mutationFn: (id: string) => deleteUpdate(projectId, id), onSuccess }),
  };
}

/** A member's activity (PP1.8-S21), for signed-in readers. */
export function useActivity(userId: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: keys.feed.activity(userId),
    queryFn: ({ pageParam }) => listActivity(userId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: ActivityPage) => last.nextCursor ?? undefined,
    enabled,
  });
}
