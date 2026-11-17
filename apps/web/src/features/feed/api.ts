import type {
  ActivityItemDto,
  CommentDto,
  CommentTargetType,
  ContentAuthorDto,
  CreatePostInput,
  FeedItemDto,
  FeedPicksDto,
  LikerDto,
  MentionsDowngradedDto,
  PostDto,
  ProjectUpdateDto,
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

// Comments (PP1.8-S15).

export type CommentTarget = { targetType: CommentTargetType; targetId: string };
export type CommentPage = { data: CommentDto[]; nextCursor: string | null };
export type SavedComment = CommentDto & { mentionsDowngraded: MentionsDowngradedDto };
const cursorParam = (cursor?: string) => (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '');

/** Top comments, oldest first, each with its first replies. */
export function listComments({ targetType, targetId }: CommentTarget, cursor?: string) {
  return apiFetch<CommentPage>(
    `/comments?targetType=${targetType}&targetId=${encodeURIComponent(targetId)}${cursorParam(cursor)}`,
  );
}

export function listReplies(id: string, cursor?: string) {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return apiFetch<CommentPage>(`/comments/${encodeURIComponent(id)}/replies${query}`);
}

export function createComment(input: CommentTarget & { body: string; parentId?: string }) {
  return apiFetch<SavedComment>('/comments', { method: 'POST', body: input });
}

export function editComment(id: string, body: string) {
  return apiFetch<SavedComment>(`/comments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { body },
  });
}

export function deleteComment(id: string): Promise<void> {
  return apiFetch<void>(`/comments/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** By the post's author, or a project owner or admin on an update. */
export function removeComment(id: string): Promise<void> {
  return apiFetch<void>(`/comments/${encodeURIComponent(id)}/remove`, { method: 'POST' });
}

// Likes (PP1.8-S16).

export type LikeTargetType = 'post' | 'project_update' | 'comment';
export type LikerPage = { data: LikerDto[]; nextCursor: string | null };
const likePath = (type: LikeTargetType, id: string) => `/likes/${type}/${encodeURIComponent(id)}`;

/** Likes, or with `liked: false` removes the like; both can be repeated. */
export function setLike(type: LikeTargetType, id: string, liked: boolean): Promise<void> {
  return apiFetch<void>(likePath(type, id), { method: liked ? 'PUT' : 'DELETE' });
}

/** Who liked it, newest first, with the viewer's follow and connection to each. */
export function listLikers(type: LikeTargetType, id: string, cursor?: string) {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return apiFetch<LikerPage>(`${likePath(type, id)}/users${query}`);
}

// The home feed and one post (PP1.8-S17).

export type FeedPage = { data: FeedItemDto[]; nextCursor: string | null };

export function getFeed(cursor?: string): Promise<FeedPage> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return apiFetch<FeedPage>(`/feed${query}`);
}

export function getPost(id: string): Promise<PostDto> {
  return apiFetch<PostDto>(`/posts/${encodeURIComponent(id)}`);
}

/** Suggestions for a new member's feed (PP1.8-S18); `hide` once they follow 5 or more. */
export function getPicks(): Promise<FeedPicksDto> {
  return apiFetch<FeedPicksDto>('/feed/picks');
}

// Project updates (PP1.8-S20).

export type UpdatePage = { data: ProjectUpdateDto[]; nextCursor: string | null };
export type SavedUpdate = ProjectUpdateDto & { mentionsDowngraded: MentionsDowngradedDto };
const updatesPath = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/updates`;

/** The progress log, newest first, 20 at a time. */
export function listUpdates(projectId: string, cursor?: string) {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return apiFetch<UpdatePage>(`${updatesPath(projectId)}${query}`);
}

export function postUpdate(projectId: string, input: { body: string; mediaIds: string[] }) {
  return apiFetch<SavedUpdate>(updatesPath(projectId), { method: 'POST', body: input });
}

export function editUpdate(projectId: string, id: string, body: string) {
  return apiFetch<SavedUpdate>(`${updatesPath(projectId)}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: { body },
  });
}

/** The author deletes their own; an owner or admin removes someone else's (the author is told). */
export function deleteUpdate(projectId: string, id: string): Promise<void> {
  return apiFetch<void>(`${updatesPath(projectId)}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// Profile activity (PP1.8-S21).

export type ActivityPage = { data: ActivityItemDto[]; nextCursor: string | null };

/** A member's posts, updates and comments that the reader may see, newest first. */
export function listActivity(userId: string, cursor?: string) {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return apiFetch<ActivityPage>(`/users/${encodeURIComponent(userId)}/activity${query}`);
}
