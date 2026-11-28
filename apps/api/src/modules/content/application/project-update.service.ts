import type { MentionsDowngradedDto } from '@ayoungvest/shared';

import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../shared/domain/errors.js';
import {
  canDeleteUpdate,
  canEditUpdate,
  canPostUpdate,
  canRemoveUpdate,
  canViewUpdate,
  collapsedFor,
  removedForAuthor,
  type Reader,
  type TeamPermission,
} from '../domain/content.policy.js';

import { resolveMentions, type MentionDeps } from './mentions.js';
import type {
  MentionStore,
  ModerationNotices,
  PostMediaRepository,
  ProjectAccess,
  RevisionStore,
  UpdateChanges,
  UpdateRecord,
  UpdateRepository,
} from './ports.js';
import type { Audit } from './revisions.service.js';

// Project updates (PP1.8-S05, PRJ-08; D-339 A-3, A-7; D-349). Owners, admins and editors post dated
// updates on a published project (archived ones are read-only), with images and mentions; readers
// with the full project read the log, newest first. Owners and admins edit any update, editors
// their own while they are editors; authors delete their own, also after leaving the team. Every
// version is kept for moderators. Removal of others' updates by owners comes in S06.

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    ProjectUpdatePosted: { updateId: string; projectId: string; authorId: string };
    ProjectUpdateEdited: { updateId: string; projectId: string; authorId: string };
    ProjectUpdateDeleted: { updateId: string; projectId: string; authorId: string };
    ProjectUpdateRemoved: {
      updateId: string;
      projectId: string;
      authorId: string;
      removerId: string;
    };
  }
}

const none = (): MentionsDowngradedDto => ({ overItemCap: 0, overDailyCap: 0, notAllowed: 0 });
const reader = (actor: Actor): Reader =>
  actor.userId && actor.status === 'active' ? { userId: actor.userId } : null;
const facts = (u: UpdateRecord) => ({
  authorId: u.authorId,
  deleted: u.deletedAt !== null,
  removed: u.removedAt !== null,
  moderation: u.moderation,
});

export class ProjectUpdateService {
  constructor(
    private readonly deps: {
      updates: UpdateRepository;
      media: PostMediaRepository;
      revisions: RevisionStore;
      projects: ProjectAccess;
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

  private async attachable(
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

  private async record(t: Tx, authorId: string, updateId: string, userIds: string[], at: Date) {
    if (userIds.length === 0) return;
    const { mentions, events, newId } = this.deps;
    await mentions.mentions.record(
      t,
      { sourceType: 'project_update', sourceId: updateId, authorId, userIds, at },
      newId,
    );
    for (const mentionedUserId of userIds) {
      await events.publish(t, {
        type: 'MentionCreated',
        payload: { sourceType: 'project_update', sourceId: updateId, authorId, mentionedUserId },
      });
    }
  }

  async post(actor: Actor, projectId: string, input: { body: string; mediaIds: string[] }) {
    const { updates, revisions, projects, tx, events, clock, newId } = this.deps;
    const authorId = actor.userId!;
    // Not on the team: answered like any project the reader may not change.
    const { status } = await projects.view(actor, projectId);
    if (!canPostUpdate(await projects.permission(authorId, projectId))) throw new ForbiddenError();
    if (status !== 'published')
      throw new ConflictError(status === 'archived' ? 'PROJECT_ARCHIVED' : 'PROJECT_NOT_PUBLISHED');
    const id = newId();
    const at = clock.now();
    let downgraded = none();
    await tx.run(async (t) => {
      await this.attachable(t, authorId, input.mediaIds);
      const mentions = await resolveMentions(this.mentionDeps(), t, {
        authorId,
        text: input.body,
        at,
      });
      downgraded = mentions.downgraded;
      await updates.create(t, {
        id,
        projectId,
        authorId,
        body: mentions.body,
        mediaIds: input.mediaIds,
        at,
      });
      await revisions.add(
        t,
        {
          targetType: 'project_update',
          targetId: id,
          body: mentions.body,
          meta: { mediaIds: input.mediaIds },
          at,
        },
        newId,
      );
      await this.record(t, authorId, id, mentions.added, at);
      await events.publish(t, {
        type: 'ProjectUpdatePosted',
        payload: { updateId: id, projectId, authorId },
      });
    });
    return { update: (await updates.find(id))!, mentionsDowngraded: downgraded };
  }

  /** The log for readers with the full project; anyone else gets the project's own answer. */
  async list(
    actor: Actor,
    projectId: string,
    page: { after: { at: Date; id: string } | null; limit: number },
  ) {
    const { view } = await this.deps.projects.view(actor, projectId);
    const who = reader(actor);
    if (view !== 'full' || !who) throw new NotFoundError('PROJECT_NOT_FOUND');
    const blocked = await this.deps.mentions.blockedIdsFor(who.userId);
    const permission = await this.deps.projects.permission(who.userId, projectId);
    const all = permission === 'owner' || permission === 'admin';
    const rows = await this.deps.updates.list(projectId, page, { readerId: who.userId, all });
    return this.withNotices(rows.flatMap((u) => this.shown(who, u, view, blocked, permission)));
  }

  /**
   * An update as this reader sees it: hidden across a block, except between teammates on the
   * project, who see it folded (D-353, like comments).
   */
  private shown(
    who: NonNullable<Reader>,
    u: UpdateRecord,
    view: Parameters<typeof canViewUpdate>[2],
    blocked: ReadonlySet<string>,
    permission: TeamPermission,
  ): (UpdateRecord & { collapsed: boolean })[] {
    const readerOnTeam = permission !== null;
    const collapsed = collapsedFor(blocked.has(u.authorId), readerOnTeam && u.authorRole !== null);
    return canViewUpdate(who, facts(u), view, blocked.has(u.authorId) && !collapsed, permission)
      ? [{ ...u, collapsed }]
      : [];
  }

  /** The update when the reader may change it; one "not found" otherwise. */
  private async editable(t: Tx, actor: Actor, projectId: string, updateId: string) {
    const update = await this.deps.updates.lockAndRead(t, updateId);
    if (!update || update.projectId !== projectId) throw new NotFoundError('UPDATE_NOT_FOUND');
    return update;
  }

  async edit(actor: Actor, projectId: string, updateId: string, changes: UpdateChanges) {
    const { updates, revisions, projects, tx, events, clock, newId } = this.deps;
    const at = clock.now();
    const permission = await projects.permission(actor.userId!, projectId);
    let downgraded = none();
    await tx.run(async (t) => {
      const update = await this.editable(t, actor, projectId, updateId);
      if (removedForAuthor(reader(actor), facts(update))) {
        throw new ConflictError('REMOVED_BY_MODERATORS');
      }
      if (!canEditUpdate(reader(actor), facts(update), permission))
        throw new NotFoundError('UPDATE_NOT_FOUND');
      const next: UpdateChanges = { ...changes };
      if (changes.mediaIds)
        await this.attachable(
          t,
          actor.userId!,
          changes.mediaIds,
          update.media.map((m) => m.id),
        );
      let added: string[] = [];
      if (changes.body !== undefined) {
        const already = await this.deps.mentions.mentions.mentionedIn(
          t,
          'project_update',
          updateId,
        );
        // Mentions count against whoever edits (an owner editing a teammate's update).
        const mentions = await resolveMentions(this.mentionDeps(), t, {
          authorId: actor.userId!,
          text: changes.body,
          at,
          already,
        });
        next.body = mentions.body;
        added = mentions.added;
        downgraded = mentions.downgraded;
      }
      await updates.update(t, updateId, next, at);
      await revisions.add(
        t,
        {
          targetType: 'project_update',
          targetId: updateId,
          body: next.body ?? update.body,
          meta: {
            mediaIds: next.mediaIds ?? update.media.map((m) => m.id),
            editorId: actor.userId,
          },
          at,
        },
        newId,
      );
      await this.record(t, actor.userId!, updateId, added, at);
      await events.publish(t, {
        type: 'ProjectUpdateEdited',
        payload: { updateId, projectId, authorId: update.authorId },
      });
    });
    return { update: (await updates.find(updateId))!, mentionsDowngraded: downgraded };
  }

  /** Authors delete their own (also after leaving the team). */
  /**
   * Authors delete their own (also after leaving the team). Owners and admins remove someone
   * else's (S06): audited, the author told; it stays for moderators until P1.12's purge.
   */
  async remove(actor: Actor, projectId: string, updateId: string) {
    const { updates, projects, audit, tx, events, clock } = this.deps;
    const permission = await projects.permission(actor.userId!, projectId);
    await tx.run(async (t) => {
      const update = await this.editable(t, actor, projectId, updateId);
      const who = reader(actor);
      const payload = { updateId, projectId, authorId: update.authorId };
      if (canDeleteUpdate(who, facts(update))) {
        await updates.markDeleted(t, updateId, clock.now());
        await events.publish(t, { type: 'ProjectUpdateDeleted', payload });
        return;
      }
      if (!canRemoveUpdate(who, facts(update), permission)) {
        throw new NotFoundError('UPDATE_NOT_FOUND');
      }
      await updates.markRemoved(t, updateId, clock.now());
      await audit.record(t, {
        actor,
        action: 'content.update.remove',
        targetType: 'project_update',
        targetId: updateId,
        metadata: { projectId, authorId: update.authorId },
        memberAction: true,
      });
      await events.publish(t, {
        type: 'ProjectUpdateRemoved',
        payload: { ...payload, removerId: actor.userId! },
      });
    });
  }

  /** One update, when the reader may see it (notification links); else "not found". */
  async get(actor: Actor, updateId: string) {
    const update = await this.deps.updates.find(updateId);
    const who = reader(actor);
    if (!update || !who) throw new NotFoundError('UPDATE_NOT_FOUND');
    const { view } = await this.deps.projects.view(actor, update.projectId).catch(() => ({
      view: 'none' as const,
    }));
    const blocked = await this.deps.mentions.blockedIdsFor(who.userId);
    const permission = await this.deps.projects.permission(who.userId, update.projectId);
    const [shown] = this.shown(who, update, view, blocked, permission);
    if (!shown) throw new NotFoundError('UPDATE_NOT_FOUND');
    return (await this.withNotices([shown]))[0]!;
  }

  /** Hidden or removed updates carry the reason and action of the latest hide or remove (S02b). */
  private async withNotices<T extends UpdateRecord>(rows: T[]): Promise<T[]> {
    const ids = rows.filter((u) => u.moderation !== 'visible').map((u) => u.id);
    if (ids.length === 0) return rows;
    const notices = await this.deps.notices.latest('project_update', ids);
    return rows.map((u) =>
      u.moderation === 'visible' ? u : { ...u, notice: notices.get(u.id) ?? null },
    );
  }
}
