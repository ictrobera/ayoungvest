import type { CreatePostInput } from '@ayoungvest/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { createPost, deletePost, editPost, searchMentions } from './api';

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
