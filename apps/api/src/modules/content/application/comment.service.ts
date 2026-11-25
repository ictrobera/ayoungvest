import type { CommentTargetType, MentionsDowngradedDto } from '@ayoungvest/shared';

import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { ConflictError, NotFoundError } from '../../../shared/domain/errors.js';
import {
  canDeleteComment,
  canEditComment,
  canRemoveComment,
  collapsedFor,
  moderated,
  removedForAuthor,
  replyParent,
  type CommentTarget,
} from '../domain/content.policy.js';

import { resolveMentions, type MentionDeps } from './mentions.js';
import type {
  CommentRecord,
  ModerationNotices,
  NoticeFacts,
  CommentRepository,
  CommentTargetInfo,
  CommentTargets,
  MentionStore,
  RevisionStore,
} from './ports.js';
import type { Audit } from './revisions.service.js';

// Comments (PP1.8-S07, NET-07, NOT-01, TRS-02; D-339 A-6; D-352). Members comment on posts and
// project updates they may see, with one reply level. Authors edit (every version kept, "Edited")
// and delete their own; a post's author removes comments on the post, a project owner or admin
// those on the project's updates (audited, the author told). Deleted and removed comments stay as
// placeholders. A reader never sees comments from someone in a block with them, except teammates
// on the project, whose comments are folded away instead (P1.7).

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    CommentCreated: {
      commentId: string;
      authorId: string;
      targetType: CommentTargetType;
      targetId: string;
      parentId: string | null;
      /** Told of the comment: the parent's author for a reply (A-6); else the post's author or the project's owner and admins. */
      recipientIds: string[];
    };
    CommentRemoved: {
      commentId: string;
      authorId: string;
      removerId: string;
      targetType: CommentTargetType;
      targetId: string;
    };
  }
}

const PAGE = 20;
const FIRST_REPLIES = 3;
type Page = { after: { at: Date; id: string } | null; limit: number };
export type ShownComment = CommentRecord & {
  collapsed: boolean;
  replies?: ShownComment[];
  /** Another reader's view of a hidden or removed comment with replies (D-460). */
  moderatorPlaceholder?: boolean;
  /** The author's own hidden or removed comment: why and which action (D-459). */
  notice?: NoticeFacts | null;
};

const live = (c: CommentRecord) => !c.deletedAt && !c.removedAt && c.moderationStatus === 'visible';
const facts = (c: CommentRecord) => ({
  authorId: c.authorId,
  deleted: c.deletedAt !== null,
  removed: c.removedAt !== null,
  moderation: c.moderationStatus,
});
const policyTarget = (
  type: CommentTargetType,
  t: CommentTargetInfo,
  userId: string,
): CommentTarget =>
  type === 'post'
    ? { type: 'post', authorId: t.authorId, visible: true }
    : { type: 'project_update', permission: t.team.get(userId) ?? null, visible: true };

export class CommentService {
  constructor(
    private readonly deps: {
      comments: CommentRepository;
      targets: CommentTargets;
      revisions: RevisionStore;
      mentions: { mentions: MentionStore; blockedIdsFor: MentionDeps['blockedIdsFor'] };
      limits: { mentionsPerItem: number; mentionsPerDay: number };
      audit: Audit;
      notices: ModerationNotices;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      newId: () => string;
    },
  ) {}

  private mentionDeps(): MentionDeps {
    const { mentions, limits } = this.deps;
    return { ...mentions, perItem: limits.mentionsPerItem, perDay: limits.mentionsPerDay };
  }

  /**
   * Hides comments across a block; folds them between teammates on the project. A hidden or
   * removed comment: its author sees it with the notice; others see a placeholder when it has
   * replies, else nothing (D-459, D-460).
   */
  private async shape(reader: Actor, target: CommentTargetInfo, rows: CommentRecord[]) {
    const me = reader.userId!;
    const blocked = await this.deps.mentions.blockedIdsFor(me);
    const mine = rows.filter((c) => c.authorId === me && moderated(facts(c))).map((c) => c.id);
    const notices = await this.deps.notices.latest('comment', mine);
    const shown: ShownComment[] = [];
    for (const c of rows) {
      const inBlock = blocked.has(c.authorId);
      const collapsed = collapsedFor(inBlock, target.team.has(me) && target.team.has(c.authorId));
      if (inBlock && !collapsed) continue;
      if (moderated(facts(c)) && c.authorId !== me) {
        if (c.parentId === null && c.replyCount > 0) {
          shown.push({ ...c, collapsed: false, moderatorPlaceholder: true });
        }
        continue;
      }
      shown.push({ ...c, collapsed, notice: notices.get(c.id) ?? null });
    }
    return shown;
  }

  async list(reader: Actor, targetType: CommentTargetType, targetId: string, page: Page) {
    const target = await this.deps.targets.resolve(reader, targetType, targetId);
    const top = await this.shape(
      reader,
      target,
      await this.deps.comments.listTop(targetType, targetId, page),
    );
    for (const c of top) {
      const first = await this.deps.comments.listReplies(c.id, {
        after: null,
        limit: FIRST_REPLIES,
      });
      c.replies = await this.shape(reader, target, first);
    }
    return top;
  }

  async replies(reader: Actor, parentId: string, page: Page) {
    const parent = await this.deps.comments.find(parentId);
    if (!parent || parent.parentId) throw new NotFoundError('COMMENT_NOT_FOUND');
    const target = await this.deps.targets.resolve(reader, parent.targetType, parent.targetId);
    return this.shape(reader, target, await this.deps.comments.listReplies(parentId, page));
  }

  async create(
    actor: Actor,
    input: {
      targetType: CommentTargetType;
      targetId: string;
      parentId?: string | undefined;
      body: string;
    },
  ): Promise<{ comment: CommentRecord; mentionsDowngraded: MentionsDowngradedDto }> {
    const { comments, targets, revisions, tx, events, clock, newId } = this.deps;
    const authorId = actor.userId!;
    const target = await targets.resolve(actor, input.targetType, input.targetId);
    const blocked = await this.deps.mentions.blockedIdsFor(authorId);
    if (blocked.has(target.authorId))
      throw new NotFoundError(input.targetType === 'post' ? 'POST_NOT_FOUND' : 'UPDATE_NOT_FOUND');
    let parent: CommentRecord | null = null;
    if (input.parentId) {
      parent = await comments.find(input.parentId);
      if (!parent || parent.targetType !== input.targetType || parent.targetId !== input.targetId) {
        throw new NotFoundError('COMMENT_NOT_FOUND');
      }
      // A reply to a reply goes under the same top comment (one level).
      const topId = replyParent(parent);
      if (topId !== parent.id) parent = await comments.find(topId!);
    }
    const id = newId();
    const at = clock.now();
    let downgraded: MentionsDowngradedDto = { overItemCap: 0, overDailyCap: 0, notAllowed: 0 };
    const recipientIds = parent
      ? [parent.authorId]
      : input.targetType === 'post'
        ? [target.authorId]
        : [...target.team]
            .filter(([, p]) => p === 'owner' || p === 'admin')
            .map(([userId]) => userId);
    await tx.run(async (t) => {
      const mentions = await resolveMentions(this.mentionDeps(), t, {
        authorId,
        text: input.body,
        at,
      });
      downgraded = mentions.downgraded;
      await comments.create(t, {
        id,
        authorId,
        targetType: input.targetType,
        targetId: input.targetId,
        parentId: parent?.id ?? null,
        body: mentions.body,
        at,
      });
      await revisions.add(
        t,
        { targetType: 'comment', targetId: id, body: mentions.body, meta: {}, at },
        newId,
      );
      await this.mentioned(t, authorId, id, mentions.added, at);
      await events.publish(t, {
        type: 'CommentCreated',
        payload: {
          commentId: id,
          authorId,
          targetType: input.targetType,
          targetId: input.targetId,
          parentId: parent?.id ?? null,
          recipientIds,
        },
      });
    });
    return { comment: (await comments.find(id))!, mentionsDowngraded: downgraded };
  }

  private async mentioned(t: Tx, authorId: string, commentId: string, userIds: string[], at: Date) {
    if (userIds.length === 0) return;
    const { mentions, events, newId } = this.deps;
    await mentions.mentions.record(
      t,
      { sourceType: 'comment', sourceId: commentId, authorId, userIds, at },
      newId,
    );
    for (const mentionedUserId of userIds) {
      await events.publish(t, {
        type: 'MentionCreated',
        payload: { sourceType: 'comment', sourceId: commentId, authorId, mentionedUserId },
      });
    }
  }

  /** A comment its author may change, on a target they may still see; else "not found". */
  private async own(t: Tx, actor: Actor, id: string, rule = canEditComment) {
    const comment = await this.deps.comments.lockAndRead(t, id);
    const who = actor.userId ? { userId: actor.userId } : null;
    if (comment && rule === canEditComment && removedForAuthor(who, facts(comment))) {
      throw new ConflictError('REMOVED_BY_MODERATORS');
    }
    if (!comment || !rule(who, facts(comment))) {
      throw new NotFoundError('COMMENT_NOT_FOUND');
    }
    await this.deps.targets.resolve(actor, comment.targetType, comment.targetId);
    return comment;
  }

  async edit(actor: Actor, id: string, body: string) {
    const { comments, revisions, tx, clock, newId } = this.deps;
    const at = clock.now();
    let downgraded: MentionsDowngradedDto = { overItemCap: 0, overDailyCap: 0, notAllowed: 0 };
    await tx.run(async (t) => {
      await this.own(t, actor, id);
      const already = await this.deps.mentions.mentions.mentionedIn(t, 'comment', id);
      const mentions = await resolveMentions(this.mentionDeps(), t, {
        authorId: actor.userId!,
        text: body,
        at,
        already,
      });
      downgraded = mentions.downgraded;
      await comments.edit(t, id, mentions.body, at);
      await revisions.add(
        t,
        { targetType: 'comment', targetId: id, body: mentions.body, meta: {}, at },
        newId,
      );
      await this.mentioned(t, actor.userId!, id, mentions.added, at);
    });
    return { comment: (await comments.find(id))!, mentionsDowngraded: downgraded };
  }

  async delete(actor: Actor, id: string) {
    await this.deps.tx.run(async (t) => {
      const comment = await this.own(t, actor, id, canDeleteComment);
      await this.deps.comments.markGone(t, comment, { deletedAt: this.deps.clock.now() });
    });
  }

  /** The post's author, or the project's owner or an admin, removes someone else's comment. */
  async remove(actor: Actor, id: string) {
    const { comments, targets, audit, tx, events, clock } = this.deps;
    const comment = await comments.find(id);
    if (!comment || !live(comment)) throw new NotFoundError('COMMENT_NOT_FOUND');
    const target = await targets.resolve(actor, comment.targetType, comment.targetId);
    const me = actor.userId!;
    if (
      !canRemoveComment(
        { userId: me },
        facts(comment),
        policyTarget(comment.targetType, target, me),
      )
    ) {
      throw new NotFoundError('COMMENT_NOT_FOUND');
    }
    await tx.run(async (t) => {
      const locked = await comments.lockAndRead(t, id);
      if (!locked || !live(locked)) throw new NotFoundError('COMMENT_NOT_FOUND');
      const removedBy = comment.targetType === 'post' ? 'post_author' : 'project_team';
      await comments.markGone(t, locked, { removedBy, removedAt: clock.now() });
      await audit.record(t, {
        actor,
        action: 'content.comment.remove',
        targetType: 'comment',
        targetId: id,
        metadata: {
          authorId: comment.authorId,
          targetType: comment.targetType,
          targetId: comment.targetId,
        },
        memberAction: true,
      });
      await events.publish(t, {
        type: 'CommentRemoved',
        payload: {
          commentId: id,
          authorId: comment.authorId,
          removerId: me,
          targetType: comment.targetType,
          targetId: comment.targetId,
        },
      });
    });
  }

  /** A live comment on a target the reader may see, by someone not in a block with them. */
  async visible(reader: Actor, id: string): Promise<CommentRecord> {
    const comment = await this.deps.comments.find(id);
    if (!comment || !live(comment)) throw new NotFoundError('COMMENT_NOT_FOUND');
    const target = await this.deps.targets.resolve(reader, comment.targetType, comment.targetId);
    const [shown] = await this.shape(reader, target, [comment]);
    if (!shown || shown.moderatorPlaceholder) throw new NotFoundError('COMMENT_NOT_FOUND');
    return comment;
  }

  /** Where a notification about this comment leads: its post or its project. */
  async linkFor(reader: Actor, id: string): Promise<string | null> {
    const comment = await this.deps.comments.find(id);
    // Its author also gets the link to their own hidden or removed comment (D-459).
    const own = !!comment && comment.authorId === reader.userId && moderated(facts(comment));
    if (!comment || (!live(comment) && !own)) return null;
    const target = await this.deps.targets.resolve(reader, comment.targetType, comment.targetId);
    return target.projectId ? `/projects/${target.projectId}` : `/posts/${comment.targetId}`;
  }

  static readonly PAGE = PAGE;
}
