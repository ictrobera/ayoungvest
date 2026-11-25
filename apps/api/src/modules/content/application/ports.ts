import type { ReportReason } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import type { Moderation, ProjectView, TeamPermission } from '../domain/content.policy.js';

// Ports of the content module (PP1.8-S03): posts with their images, links and mentions;
// project updates (S05).

export type MentionSourceType = 'post' | 'comment' | 'project_update';

export type PostRecord = {
  id: string;
  authorId: string;
  body: string;
  category: string;
  moderation: Moderation;
  likeCount: number;
  commentCount: number;
  createdAt: Date;
  editedAt: Date | null;
  deletedAt: Date | null;
  links: string[];
  media: { id: string; storageKey: string; width: number; height: number }[];
  /** Set by the services on the owner's own hidden or removed post (S02b). */
  notice?: NoticeFacts | null;
};

export type AuthorRecord = { id: string; displayName: string; avatarKey: string | null };

export type NewPost = {
  id: string;
  authorId: string;
  body: string;
  category: string;
  links: string[];
  mediaIds: string[];
  at: Date;
};

export type PostChanges = {
  body?: string | undefined;
  category?: string | undefined;
  links?: string[] | undefined;
  mediaIds?: string[] | undefined;
};

export interface PostRepository {
  create(tx: Tx, post: NewPost, newId: () => string): Promise<void>;
  find(id: string): Promise<PostRecord | null>;
  /** Takes the post's row lock, then reads it. */
  lockAndRead(tx: Tx, id: string): Promise<PostRecord | null>;
  update(tx: Tx, id: string, changes: PostChanges, at: Date, newId: () => string): Promise<void>;
  markDeleted(tx: Tx, id: string, at: Date): Promise<void>;
  /** Whether the member liked these items. */
  likedBy(userId: string, targetIds: readonly string[]): Promise<Set<string>>;
  authors(ids: readonly string[]): Promise<Map<string, AuthorRecord>>;
}

/** Images uploaded before the post is published (PP1.8-S03). */
export interface PostMediaRepository {
  addUnattached(media: {
    id: string;
    uploaderId: string;
    storageKey: string;
    width: number;
    height: number;
    at: Date;
  }): Promise<void>;
  /** The ids among `ids` that this member uploaded and that aren't attached to anything yet. */
  unattachedOf(tx: Tx, uploaderId: string, ids: readonly string[]): Promise<string[]>;
}

/** Mentions: who may be mentioned, and how many the author has used today. */
export interface MentionStore {
  /** Active members among `ids` (not deleted, not suspended). */
  activeMembers(ids: readonly string[]): Promise<Set<string>>;
  countSince(tx: Tx, authorId: string, since: Date): Promise<number>;
  record(
    tx: Tx,
    mentions: {
      sourceType: MentionSourceType;
      sourceId: string;
      authorId: string;
      userIds: string[];
      at: Date;
    },
    newId: () => string,
  ): Promise<void>;
  /** The people already mentioned in this item (edits notify only new ones). */
  mentionedIn(tx: Tx, sourceType: MentionSourceType, sourceId: string): Promise<Set<string>>;
}

/** Earlier versions, kept for moderators (D-339). */
export interface RevisionStore {
  add(
    tx: Tx,
    revision: {
      targetType: 'post' | 'project_update' | 'comment';
      targetId: string;
      body: string;
      meta: Record<string, unknown>;
      at: Date;
    },
    newId: () => string,
  ): Promise<void>;
}

/** Re-encodes an uploaded image (the project image processor, PP1.6). */
export interface ImageProcessor {
  processImage(input: Buffer): Promise<{ body: Buffer; width: number; height: number }>;
}

// --- Project updates (PP1.8-S05) ---

export type UpdateRecord = {
  id: string;
  projectId: string;
  projectTitle: string;
  authorId: string;
  /** The author's role on the team now; null once they have left (A-3). */
  authorRole: TeamPermission;
  body: string;
  moderation: Moderation;
  likeCount: number;
  commentCount: number;
  createdAt: Date;
  editedAt: Date | null;
  deletedAt: Date | null;
  removedAt: Date | null;
  media: { id: string; storageKey: string; width: number; height: number }[];
  /** Set by the services on a hidden or removed update its reader may see (S02b). */
  notice?: NoticeFacts | null;
};

export type UpdateChanges = { body?: string | undefined; mediaIds?: string[] | undefined };

export interface UpdateRepository {
  create(
    tx: Tx,
    update: {
      id: string;
      projectId: string;
      authorId: string;
      body: string;
      mediaIds: string[];
      at: Date;
    },
  ): Promise<void>;
  find(id: string): Promise<UpdateRecord | null>;
  lockAndRead(tx: Tx, id: string): Promise<UpdateRecord | null>;
  list(
    projectId: string,
    page: { after: { at: Date; id: string } | null; limit: number },
    moderatedFor?: { readerId: string; all: boolean } | null,
  ): Promise<UpdateRecord[]>;
  update(tx: Tx, id: string, changes: UpdateChanges, at: Date): Promise<void>;
  markDeleted(tx: Tx, id: string, at: Date): Promise<void>;
  /** Removed by the project team (tidy rights). */
  markRemoved(tx: Tx, id: string, at: Date): Promise<void>;
}

/** What the projects module says about a project and the reader (passed in, not imported). */
export interface ProjectAccess {
  /** The reader's view; throws the project's own "not found" or "private" answer. */
  view(
    reader: import('../../../shared/domain/actor.js').Actor,
    projectId: string,
  ): Promise<{
    view: ProjectView;
    status: 'draft' | 'published' | 'archived';
  }>;
  permission(userId: string, projectId: string): Promise<TeamPermission>;
}

// --- Comments (PP1.8-S07) ---

export type CommentRecord = {
  id: string;
  authorId: string;
  targetType: 'post' | 'project_update';
  targetId: string;
  parentId: string | null;
  body: string;
  moderationStatus: Moderation;
  replyCount: number;
  likeCount: number;
  createdAt: Date;
  editedAt: Date | null;
  deletedAt: Date | null;
  removedBy: 'post_author' | 'project_team' | null;
  removedAt: Date | null;
};

type CommentPage = { after: { at: Date; id: string } | null; limit: number };

export interface CommentRepository {
  create(
    tx: Tx,
    comment: {
      id: string;
      authorId: string;
      targetType: 'post' | 'project_update';
      targetId: string;
      parentId: string | null;
      body: string;
      at: Date;
    },
  ): Promise<void>;
  find(id: string): Promise<CommentRecord | null>;
  lockAndRead(tx: Tx, id: string): Promise<CommentRecord | null>;
  listTop(
    targetType: 'post' | 'project_update',
    targetId: string,
    page: CommentPage,
  ): Promise<CommentRecord[]>;
  listReplies(parentId: string, page: CommentPage): Promise<CommentRecord[]>;
  edit(tx: Tx, id: string, body: string, at: Date): Promise<void>;
  markGone(
    tx: Tx,
    comment: CommentRecord,
    change: { deletedAt: Date } | { removedBy: 'post_author' | 'project_team'; removedAt: Date },
  ): Promise<void>;
}

/**
 * The post or update a comment is on, as the reader sees it; throws "not found" when the reader
 * may not see it. `team` is the project's team for updates (empty for posts).
 */
export type CommentTargetInfo = {
  authorId: string;
  projectId: string | null;
  team: ReadonlyMap<string, TeamPermission>;
};
export interface CommentTargets {
  resolve(
    reader: import('../../../shared/domain/actor.js').Actor,
    type: 'post' | 'project_update',
    id: string,
  ): Promise<CommentTargetInfo>;
}

/**
 * The reason and action behind an owner's notice on their hidden or removed item (PP1.11-S02b,
 * D-456): the latest hide or remove. The moderation module provides it (wired in index.ts).
 */
export type NoticeFacts = { reasonCode: ReportReason | null; actionId: string };
export interface ModerationNotices {
  latest(
    targetType: 'post' | 'project_update' | 'comment',
    ids: readonly string[],
  ): Promise<Map<string, NoticeFacts>>;
}
