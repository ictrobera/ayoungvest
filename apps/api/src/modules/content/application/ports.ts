import type { Tx } from '../../../shared/application/ports.js';
import type { Moderation } from '../domain/content.policy.js';

// Ports of the content module (PP1.8-S03): posts with their images, links and mentions.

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
      sourceType: 'post' | 'comment';
      sourceId: string;
      authorId: string;
      userIds: string[];
      at: Date;
    },
    newId: () => string,
  ): Promise<void>;
  /** The people already mentioned in this item (edits notify only new ones). */
  mentionedIn(tx: Tx, sourceType: 'post' | 'comment', sourceId: string): Promise<Set<string>>;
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
