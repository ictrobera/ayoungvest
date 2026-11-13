import type {
  ContentAuthorDto,
  CreatePostInput,
  MentionsDowngradedDto,
  PostDto,
} from '@ayoungvest/shared';

import { apiFetch, uploadFile } from '@/shared/api/client';

// Post calls (PP1.8-S13). Type-only imports from the shared package (D-200).

export type CreatedPost = PostDto & { mentionsDowngraded: MentionsDowngradedDto };
export type UploadedImage = { mediaId: string; previewUrl: string };

export function createPost(input: CreatePostInput): Promise<CreatedPost> {
  return apiFetch<CreatedPost>('/posts', { method: 'POST', body: input });
}

/** An image for a post being written; attached when the post is published. */
export function uploadPostImage(file: File, onProgress: (fraction: number) => void) {
  return uploadFile<UploadedImage>('/posts/media', file, onProgress);
}

/** Up to 8 members to mention: connections first, names starting with `q`. */
export function searchMentions(q: string): Promise<ContentAuthorDto[]> {
  return apiFetch<ContentAuthorDto[]>(`/users/mention-search?q=${encodeURIComponent(q)}`);
}

/** Changes the text and category; links and images stay as they are. */
export function editPost(id: string, input: { body: string; category: string }) {
  return apiFetch<CreatedPost>(`/posts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
  });
}

export function deletePost(id: string): Promise<void> {
  return apiFetch<void>(`/posts/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
