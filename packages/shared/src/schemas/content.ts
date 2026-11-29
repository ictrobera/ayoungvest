import { z } from 'zod';

import { limits } from '../constants/limits.js';
import { checkLink } from '../content/links.js';
import { isValidCode } from '../vocab/index.js';

import type { ModerationNoticeDto } from './moderation.js';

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

const category = z
  .string()
  .refine((value) => isValidCode('postCategories', value), 'VOCAB_INVALID');
const links = z.array(link).max(c.linksPerPost, limit('links', c.linksPerPost));
const mediaIds = z.array(id).max(c.imagesPerItem, limit('images', c.imagesPerItem));

export const createPostSchema = z
  .object({
    body: body(c.postMax),
    category,
    links: links.default([]),
    mediaIds: mediaIds.default([]),
  })
  .strict();
export type CreatePostInput = z.input<typeof createPostSchema>;
/** After checking: links and images default to none. */
export type CreatePostData = z.output<typeof createPostSchema>;

/**
 * Editing a post: only the fields sent change (no defaults, so leaving out links or images keeps
 * them); every version is kept for moderation.
 */
export const editPostSchema = z
  .object({
    body: body(c.postMax).optional(),
    category: category.optional(),
    links: links.optional(),
    mediaIds: mediaIds.optional(),
  })
  .strict();

export const projectUpdateSchema = z
  .object({ body: body(c.updateMax), mediaIds: mediaIds.default([]) })
  .strict();
/** Editing an update: only the fields sent change. */
export const editProjectUpdateSchema = z
  .object({ body: body(c.updateMax).optional(), mediaIds: mediaIds.optional() })
  .strict();

/** A comment, or a reply (one level: a reply to a reply is stored under the same top comment). */
export const commentSchema = z
  .object({ body: body(c.commentMax), parentId: id.optional() })
  .strict();
export const COMMENT_TARGETS = ['post', 'project_update'] as const;
export type CommentTargetType = (typeof COMMENT_TARGETS)[number];
/** `POST /comments` (PP1.8-S07): the comment and what it is on. */
export const createCommentSchema = commentSchema
  .extend({ targetType: z.enum(COMMENT_TARGETS), targetId: id })
  .strict();
export const editCommentSchema = z.object({ body: body(c.commentMax) }).strict();

// What viewers get. Media come as 10-minute links; mentions the reader may not see are plain text.

export type ContentAuthorDto = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  /** The account was deleted: shown as "Former member", without a link (PP1.12-S02c2, D-529). */
  former?: boolean;
};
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
  /** Only on the owner's own hidden or removed item; a removed one has no body, media or links. */
  moderation: ModerationNoticeDto | null;
};

export type PostDto = ContentBase & { category: string; links: ContentLinkDto[] };

export type ProjectUpdateDto = ContentBase & {
  project: { id: string; title: string };
  /** The author's role on the team now; null once they have left ("former team member", A-3). */
  authorRole: string | null;
  /** Folded behind "Show update" for a teammate in a block with the author (D-353). */
  collapsed: boolean;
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
  /** Deleted and removed comments stay as placeholders (body empty), so replies keep their place. */
  state:
    | 'visible'
    | 'deleted'
    | 'removed_by_post_author'
    | 'removed_by_project_team'
    /** A hidden or removed comment with replies, for readers other than its author (D-460). */
    | 'removed_by_moderators';
  /** Only on the author's own hidden or removed comment (D-459). */
  moderation: ModerationNoticeDto | null;
  /** The first replies (oldest first) of a top comment; the rest via its replies list. */
  replies?: CommentDto[];
};

/** One item of the home feed (PP1.8-S09): a post or a project update. */
export type FeedItemDto =
  { kind: 'post'; post: PostDto } | { kind: 'update'; update: ProjectUpdateDto };

/** One item of a member's activity (PP1.8-S10): a post, an update or a comment with its link. */
export type ActivityItemDto = FeedItemDto | { kind: 'comment'; comment: CommentDto; href: string };

/** Someone who liked an item, with the viewer's follow and connection to them (PP1.8-S16). */
export type LikerDto = ContentAuthorDto & { following: boolean; connected: boolean };

/** Picks for an empty feed (PP1.8-S11); `fallback` marks "Active on AyoungVest" ones. */
export type FeedPicksDto = {
  hide: boolean;
  members: (ContentAuthorDto & { fallback: boolean })[];
  /** Pinned by the AyoungVest team (PP1.8-S12). */
  featured: { id: string; title: string; summary: string }[];
  projects: { id: string; title: string; summary: string; fallback: boolean }[];
  opportunities: { id: string; title: string }[];
};

/** A pin in the admin "Featured projects" list (PP1.8-S12). */
export type FeaturedProjectDto = {
  projectId: string;
  title: string;
  pinnedAt: string;
  reviewAt: string;
  /** False once the project stops qualifying (it is then left out of the picks). */
  eligible: boolean;
};

/** Mentions turned into plain text when saving, so the author can be told why. */
export type MentionsDowngradedDto = {
  overItemCap: number;
  overDailyCap: number;
  notAllowed: number;
};
