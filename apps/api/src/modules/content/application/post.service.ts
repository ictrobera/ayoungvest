import { checkLink, type CreatePostData, type MentionsDowngradedDto } from '@ayoungvest/shared';

import type {
  EventPublisher,
  Storage,
  Tx,
  TransactionRunner,
} from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { ConflictError, NotFoundError, ValidationError } from '../../../shared/domain/errors.js';
import {
  canDeletePost,
  canEditPost,
  canViewPost,
  removedForAuthor,
  type Reader,
} from '../domain/content.policy.js';

import { resolveMentions, type MentionDeps } from './mentions.js';
import type {
  ImageProcessor,
  ModerationNotices,
  PostChanges,
  PostMediaRepository,
  PostRecord,
  PostRepository,
  RevisionStore,
} from './ports.js';

// Posts (PP1.8-S03, NET-05, NET-07, NET-14, TRS-02; D-339, D-345). Verified members upload images
// first (unattached until a post uses them), then publish a post with a category, links and
// mentions. Only members see posts, never across a block; everything else (deleted, hidden,
// missing, or a visitor) is the same "not found". Authors edit, keeping the earlier version for
// moderators and showing "Edited", and delete (the purge comes with P1.12).

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    PostCreated: { postId: string; authorId: string };
    PostUpdated: { postId: string; authorId: string };
    PostDeleted: { postId: string; authorId: string };
    MentionCreated: {
      sourceType: 'post' | 'comment' | 'project_update';
      sourceId: string;
      authorId: string;
      mentionedUserId: string;
    };
  }
}

export type PostRead = { post: PostRecord };
export type PostWrite = { post: PostRecord; mentionsDowngraded: MentionsDowngradedDto };

const reader = (actor: Actor): Reader =>
  actor.userId && actor.status === 'active' ? { userId: actor.userId } : null;

export class PostService {
  constructor(
    private readonly deps: {
      posts: PostRepository;
      media: PostMediaRepository;
      revisions: RevisionStore;
      mentions: Omit<MentionDeps, 'perItem' | 'perDay'>;
      limits: { mentionsPerItem: number; mentionsPerDay: number };
      images: ImageProcessor;
      notices: ModerationNotices;
      storage: Storage;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      newId: () => string;
    },
  ) {}

  /** An image for a post not yet published: re-encoded, stored privately, attached later. */
  async uploadImage(actor: Actor, input: Buffer) {
    const { images, storage, media, clock, newId } = this.deps;
    const image = await images.processImage(input);
    const id = newId();
    const storageKey = `posts/${id}.webp`;
    await storage.put({
      bucket: 'private',
      key: storageKey,
      body: image.body,
      contentType: 'image/webp',
    });
    await media.addUnattached({
      id,
      uploaderId: actor.userId!,
      storageKey,
      width: image.width,
      height: image.height,
      at: clock.now(),
    });
    return { mediaId: id, previewUrl: await storage.getSignedUrl(storageKey, 600) };
  }

  private mentionDeps(): MentionDeps {
    return {
      ...this.deps.mentions,
      perItem: this.deps.limits.mentionsPerItem,
      perDay: this.deps.limits.mentionsPerDay,
    };
  }

  /** Only the author's own images that no post uses yet. */
  private async checkMedia(
    t: Tx,
    authorId: string,
    ids: readonly string[],
    keep: readonly string[] = [],
  ) {
    const fresh = ids.filter((id) => !keep.includes(id));
    const usable = await this.deps.media.unattachedOf(t, authorId, fresh);
    if (usable.length !== fresh.length || new Set(ids).size !== ids.length) {
      throw new ValidationError({ mediaIds: ['INVALID'] });
    }
  }

  async create(actor: Actor, input: CreatePostData): Promise<PostWrite> {
    const { posts, revisions, tx, events, clock, newId } = this.deps;
    const authorId = actor.userId!;
    const id = newId();
    const at = clock.now();
    const links = input.links.map((url) => checkLink(url)!.url);
    let downgraded: MentionsDowngradedDto = { overItemCap: 0, overDailyCap: 0, notAllowed: 0 };
    await tx.run(async (t) => {
      await this.checkMedia(t, authorId, input.mediaIds);
      const mentions = await resolveMentions(this.mentionDeps(), t, {
        authorId,
        text: input.body,
        at,
      });
      downgraded = mentions.downgraded;
      await posts.create(
        t,
        {
          id,
          authorId,
          body: mentions.body,
          category: input.category,
          links,
          mediaIds: input.mediaIds,
          at,
        },
        newId,
      );
      await revisions.add(
        t,
        {
          targetType: 'post',
          targetId: id,
          body: mentions.body,
          meta: { links, mediaIds: input.mediaIds },
          at,
        },
        newId,
      );
      await this.recordMentions(t, authorId, id, mentions.added, at);
      await events.publish(t, { type: 'PostCreated', payload: { postId: id, authorId } });
    });
    return { post: (await posts.find(id))!, mentionsDowngraded: downgraded };
  }

  private async recordMentions(
    t: Tx,
    authorId: string,
    postId: string,
    userIds: string[],
    at: Date,
  ) {
    if (userIds.length === 0) return;
    await this.deps.mentions.mentions.record(
      t,
      { sourceType: 'post', sourceId: postId, authorId, userIds, at },
      this.deps.newId,
    );
    for (const mentionedUserId of userIds) {
      await this.deps.events.publish(t, {
        type: 'MentionCreated',
        payload: { sourceType: 'post', sourceId: postId, authorId, mentionedUserId },
      });
    }
  }

  /** Visitors, blocked pairs, deleted or hidden posts and unknown ids: one "not found". */
  async get(actor: Actor, id: string): Promise<PostRead> {
    const post = await this.deps.posts.find(id);
    const who = reader(actor);
    const blocked =
      !!post && !!who && (await this.deps.mentions.blockedIdsFor(who.userId)).has(post.authorId);
    if (!post || !canViewPost(who, facts(post), blocked)) throw new NotFoundError('POST_NOT_FOUND');
    if (post.moderation === 'visible') return { post };
    // Only the author gets here (D-459): with the reason and action of the latest hide or remove.
    const notice = (await this.deps.notices.latest('post', [post.id])).get(post.id) ?? null;
    return { post: { ...post, notice } };
  }

  async edit(actor: Actor, id: string, changes: PostChanges): Promise<PostWrite> {
    const { posts, revisions, tx, events, clock, newId } = this.deps;
    const authorId = actor.userId!;
    const at = clock.now();
    let downgraded: MentionsDowngradedDto = { overItemCap: 0, overDailyCap: 0, notAllowed: 0 };
    await tx.run(async (t) => {
      const post = await posts.lockAndRead(t, id);
      if (post && removedForAuthor(reader(actor), facts(post))) {
        throw new ConflictError('REMOVED_BY_MODERATORS');
      }
      if (!post || !canEditPost(reader(actor), facts(post)))
        throw new NotFoundError('POST_NOT_FOUND');
      const next: PostChanges = { ...changes };
      if (changes.mediaIds)
        await this.checkMedia(
          t,
          authorId,
          changes.mediaIds,
          post.media.map((m) => m.id),
        );
      if (changes.links) next.links = changes.links.map((url) => checkLink(url)!.url);
      let added: string[] = [];
      if (changes.body !== undefined) {
        const already = await this.deps.mentions.mentions.mentionedIn(t, 'post', id);
        const mentions = await resolveMentions(this.mentionDeps(), t, {
          authorId,
          text: changes.body,
          at,
          already,
        });
        next.body = mentions.body;
        added = mentions.added;
        downgraded = mentions.downgraded;
      }
      await posts.update(t, id, next, at, newId);
      // Every version is kept for moderators, the first one from `create` (D-339).
      await revisions.add(
        t,
        {
          targetType: 'post',
          targetId: id,
          body: next.body ?? post.body,
          meta: {
            links: next.links ?? post.links,
            mediaIds: next.mediaIds ?? post.media.map((m) => m.id),
          },
          at,
        },
        newId,
      );
      await this.recordMentions(t, authorId, id, added, at);
      await events.publish(t, { type: 'PostUpdated', payload: { postId: id, authorId } });
    });
    return { post: (await posts.find(id))!, mentionsDowngraded: downgraded };
  }

  async remove(actor: Actor, id: string): Promise<void> {
    const { posts, tx, events, clock } = this.deps;
    await tx.run(async (t) => {
      const post = await posts.lockAndRead(t, id);
      if (!post || !canDeletePost(reader(actor), facts(post)))
        throw new NotFoundError('POST_NOT_FOUND');
      await posts.markDeleted(t, id, clock.now());
      await events.publish(t, {
        type: 'PostDeleted',
        payload: { postId: id, authorId: post.authorId },
      });
    });
  }
}

const facts = (post: PostRecord) => ({
  authorId: post.authorId,
  deleted: post.deletedAt !== null,
  moderation: post.moderation,
});
