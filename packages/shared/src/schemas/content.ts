import { z } from 'zod';

import { limits } from '../constants/limits.js';
import { checkLink } from '../content/links.js';
import { isValidCode } from '../vocab/index.js';

// Posts, project updates and comments (PP1.8-S01, NET-05, NET-07, NET-14, PRJ-08; D-339 A-2,
// D-340). Bodies are plain text with mention tokens `@[name](id)`; the server keeps or downgrades
// each mention. Links are checked with the shared link checker. All content is members-only.

const c = limits.content;
const limit = (name: string, max: number) => `limit:${name}:${max}`;
/** At least one character after trimming (A-2), at most `max`. */
const body = (max: number) => z.string().trim().min(1, 'REQUIRED').max(max, 'TOO_LONG');
const id = z.string().uuid('ID_INVALID');
const link = z
  .string()
  .trim()
  .max(c.linkUrlMax, 'TOO_LONG')
  .refine((value) => checkLink(value) !== null, 'URL_INVALID');

export const createPostSchema = z
  .object({
    body: body(c.postMax),
    category: z.string().refine((value) => isValidCode('postCategories', value), 'VOCAB_INVALID'),
    links: z.array(link).max(c.linksPerPost, limit('links', c.linksPerPost)).default([]),
    mediaIds: z.array(id).max(c.imagesPerItem, limit('images', c.imagesPerItem)).default([]),
  })
  .strict();
export type CreatePostInput = z.input<typeof createPostSchema>;
/** After checking: links and images default to none. */
export type CreatePostData = z.output<typeof createPostSchema>;

/** Editing a post: any of the fields; the previous version is kept for moderation. */
export const editPostSchema = createPostSchema.partial().strict();

export const projectUpdateSchema = z
  .object({
    body: body(c.updateMax),
    mediaIds: z.array(id).max(c.imagesPerItem, limit('images', c.imagesPerItem)).default([]),
  })
  .strict();

/** A comment, or a reply (one level: a reply to a reply is stored under the same top comment). */
export const commentSchema = z
  .object({ body: body(c.commentMax), parentId: id.optional() })
  .strict();
export const editCommentSchema = z.object({ body: body(c.commentMax) }).strict();

// What viewers get. Media come as 10-minute links; mentions the reader may not see are plain text.

export type ContentAuthorDto = { id: string; displayName: string; avatarUrl: string | null };
export type ContentMediaDto = { id: string; url: string; width: number; height: number };
export type ContentLinkDto = { url: string; host: string };

type ContentBase = {
  id: string;
  author: ContentAuthorDto;
  body: string;
  media: ContentMediaDto[];
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  createdAt: string;
  /** Set when edited: shown as "Edited". */
  editedAt: string | null;
};

export type PostDto = ContentBase & { category: string; links: ContentLinkDto[] };

export type ProjectUpdateDto = ContentBase & {
  project: { id: string; title: string };
  /** The author's role on the team now; null once they have left ("former team member", A-3). */
  authorRole: string | null;
};

export type CommentDto = {
  id: string;
  author: ContentAuthorDto;
  body: string;
  parentId: string | null;
  replyCount: number;
  likeCount: number;
  likedByMe: boolean;
  createdAt: string;
  editedAt: string | null;
  /** Hidden behind "Show comment" for a reader who blocked the author (teammates, P1.7). */
  collapsed: boolean;
};

/** Mentions turned into plain text when saving, so the author can be told why. */
export type MentionsDowngradedDto = {
  overItemCap: number;
  overDailyCap: number;
  notAllowed: number;
};
