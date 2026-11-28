import type { JoinRequestDto, JoinStatusDto } from '@ayoungvest/shared';

import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../../shared/domain/errors.js';
import type { CachedBlockQuery } from '../../network/index.js';
import {
  activeKey,
  cooldownUntil,
  expiresAt,
  isOpen,
  shownStatus,
  type TeamItemRules,
} from '../domain/team-items.js';
import { capReached, joinState, team, teamCap, type JoinState } from '../domain/team.policy.js';

import type { ProjectRecord, ProjectRepository } from './ports.js';
import type { ProjectService } from './project.service.js';
import type { JoinRequestRow, TeamRepository } from './team-ports.js';

// Join requests (PP1.7-S02, S03; PRJ-10, PRJ-11, D-b, D-h, D-323 A-3, D-324). A member asks to join a project
// they can see; the owner and admins accept within the team cap or decline. The decline is neutral:
// the requester never learns who answered. An admin in a block with the requester neither sees nor
// hears about the request; only a block with the owner hides the project from the requester.

/** `deciderIds`: the owner and admins who may see the request (A-3), at the time of the event. */
export type JoinEventPayload = {
  requestId: string;
  projectId: string;
  userId: string;
  deciderIds: string[];
};

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    ProjectJoinRequested: JoinEventPayload;
    ProjectJoinAccepted: JoinEventPayload;
    ProjectJoinDeclined: JoinEventPayload;
    ProjectJoinWithdrawn: JoinEventPayload;
    /** PP1.7-S04: closed because the team stopped accepting, or archived or deleted the project. */
    ProjectJoinRequestsClosed: {
      projectId: string;
      requests: { requestId: string; userId: string }[];
      deciderIds: string[];
      /** PP1.7-S07: closed because the owner blocked the requester; the requester isn't told. */
      silent?: boolean;
    };
    ProjectJoinRequestExpiring: JoinEventPayload;
    ProjectJoinRequestExpired: JoinEventPayload;
  }
}

const DAY_MS = 86_400_000;
const ERRORS: Partial<Record<JoinState, string>> = {
  member: 'ALREADY_MEMBER',
  pending: 'JOIN_REQUEST_PENDING',
  not_accepting: 'NOT_ACCEPTING_REQUESTS',
  team_full: 'TEAM_FULL',
};

export class JoinRequestService {
  constructor(
    private readonly deps: {
      team: TeamRepository;
      projects: ProjectRepository;
      reads: ProjectService;
      blocks: CachedBlockQuery;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      newId: () => string;
      rules: TeamItemRules;
      defaultCap: number;
    },
  ) {}

  private ago(days: number) {
    return new Date(this.deps.clock.now().getTime() - days * DAY_MS);
  }

  /** Everything the Join button and the request checks need, read under the caller's lock. */
  private async facts(t: Tx | null, actor: Actor, project: ProjectRecord) {
    const { team: repo, projects, reads, blocks, clock, rules, defaultCap } = this.deps;
    const me = actor.userId!;
    const seen = (await reads.views(actor, [project])).get(project.id);
    const requests = await repo.requestsBy(t, project.id, me);
    const pending = requests.find((r) => isOpen('join', r, clock.now(), rules)) ?? null;
    const until = cooldownUntil(requests, clock.now(), rules);
    const usage = await repo.usage(t, project.id, this.ago(rules.invitationExpiryDays));
    const state = joinState({
      membership: (await projects.memberships(me, [project.id])).get(project.id) ?? null,
      visible: seen === 'full' && project.status === 'published',
      accepting: project.acceptingJoinRequests,
      blockedWithOwner: project.ownerId !== me && (await blocks.blockedEither(me, project.ownerId)),
      pendingRequestId: pending?.id ?? null,
      cooldownUntil: until,
      teamFull: capReached(usage, teamCap(project, defaultCap)),
    });
    const declined = until ? requests.find((r) => r.status === 'declined') : undefined;
    // A decline note moderators hid or removed is no longer shown (PP1.11-S02c, D-455).
    const shown = declined && (declined.declineNoteStatus ?? 'visible') === 'visible';
    return {
      state,
      pending,
      until,
      declineNote: shown ? declined.declineNote : null,
      declinedId: shown ? declined.id : null,
    };
  }

  private async load(actor: Actor, id: string) {
    const project = await this.deps.projects.find(id);
    if (!project || project.deletedAt) throw new NotFoundError('PROJECT_NOT_FOUND');
    return project;
  }

  /** A-9: the Join button's state. A project the member can't see is "not found". */
  async status(actor: Actor, id: string): Promise<JoinStatusDto> {
    const f = await this.facts(null, actor, await this.load(actor, id));
    if (f.state === 'unavailable') throw new NotFoundError('PROJECT_NOT_FOUND');
    return {
      state: f.state,
      // While cooling down with a note: the declined request, so the note can be reported (S07b).
      requestId: f.pending?.id ?? (f.state === 'cooldown' && f.declineNote ? f.declinedId : null),
      until: f.until?.toISOString() ?? null,
      declineNote: f.state === 'cooldown' ? f.declineNote : null,
    };
  }

  async request(actor: Actor, id: string, input: { roleTitle: string; message: string | null }) {
    const { team: repo, projects, tx, events, clock, newId, rules } = this.deps;
    await this.load(actor, id);
    return tx.run(async (t) => {
      // The project row lock serializes requests and accepts, so the checks below hold.
      const project = await projects.lockAndRead(t, id);
      if (!project || project.deletedAt) throw new NotFoundError('PROJECT_NOT_FOUND');
      const f = await this.facts(t, actor, project);
      if (f.state === 'unavailable') throw new NotFoundError('PROJECT_NOT_FOUND');
      if (f.state === 'cooldown') {
        throw new ConflictError('JOIN_COOLDOWN', { retryAt: f.until!.toISOString() });
      }
      if (f.state === 'team_full') {
        throw new ConflictError('TEAM_FULL', { cap: teamCap(project, this.deps.defaultCap) });
      }
      if (f.state !== 'can_request') throw new ConflictError(ERRORS[f.state]!);
      const me = actor.userId!;
      const key = activeKey(id, me);
      await repo.releaseExpiredKey(t, key, this.ago(rules.joinExpiryDays));
      const row: JoinRequestRow = {
        id: newId(),
        projectId: id,
        userId: me,
        roleTitle: input.roleTitle,
        message: input.message,
        status: 'pending',
        declineNote: null,
        createdAt: clock.now(),
        respondedAt: null,
      };
      await repo.insertRequest(t, { ...row, activeKey: key });
      await events.publish(t, {
        type: 'ProjectJoinRequested',
        payload: {
          requestId: row.id,
          projectId: id,
          userId: me,
          deciderIds: await this.deciders(t, id, me),
        },
      });
      return { id: row.id, status: 'pending' as const };
    });
  }

  /** The owner and admins who may see this member's request (A-3: not those in a block with them). */
  private async deciders(t: Tx | null, projectId: string, userId: string) {
    const ids = await this.deps.team.deciders(t, projectId);
    const blocked = await this.deps.blocks.blockedIdsFor(userId);
    return ids.filter((id) => !blocked.has(id));
  }

  /** Owners and admins only: other teammates get 403, outsiders "not found" (like archive). */
  private async decider(t: Tx | null, actor: Actor, id: string) {
    const permission = (await this.deps.projects.memberships(actor.userId!, [id])).get(id) ?? null;
    if (!permission) throw new NotFoundError('PROJECT_NOT_FOUND');
    if (!team.viewJoinRequests(permission)) throw new ForbiddenError();
  }

  async list(
    actor: Actor,
    id: string,
    kind: 'pending' | 'history',
    publicUrl: (key: string) => string,
  ) {
    const { team: repo, blocks, clock, rules } = this.deps;
    await this.load(actor, id);
    await this.decider(null, actor, id);
    const blocked = await blocks.blockedIdsFor(actor.userId!);
    const since = this.ago(rules.joinExpiryDays);
    const historyFrom = this.ago(rules.historyDays);
    const rows = await repo.listRequests(id, kind, {
      since,
      historyFrom,
      expiredSince: new Date(historyFrom.getTime() - rules.joinExpiryDays * DAY_MS),
    });
    return rows
      .filter((r) => !blocked.has(r.userId))
      .map((r): JoinRequestDto => ({
        id: r.id,
        member: {
          id: r.member.id,
          displayName: r.member.displayName,
          avatarUrl: r.member.avatarKey ? publicUrl(r.member.avatarKey) : null,
        },
        roleTitle: r.roleTitle,
        // A message moderators hid or removed is no longer shown to deciders (S02c, D-455).
        message: (r.messageStatus ?? 'visible') === 'visible' ? r.message : null,
        status: shownStatus('join', r, clock.now(), rules) as JoinRequestDto['status'],
        createdAt: r.createdAt.toISOString(),
        expiresAt: expiresAt('join', r, rules).toISOString(),
        respondedAt: r.respondedAt?.toISOString() ?? null,
      }));
  }

  /** An open request on this project that this decider may answer (A-3), read under the lock. */
  private async answerable(t: Tx, actor: Actor, id: string, requestId: string) {
    const project = await this.deps.projects.lockAndRead(t, id);
    if (!project || project.deletedAt) throw new NotFoundError('PROJECT_NOT_FOUND');
    await this.decider(t, actor, id);
    const row = await this.deps.team.findRequest(t, requestId);
    const blocked = row ? await this.deps.blocks.blockedEither(actor.userId!, row.userId) : true;
    if (
      !row ||
      row.projectId !== id ||
      blocked ||
      !isOpen('join', row, this.deps.clock.now(), this.deps.rules)
    ) {
      throw new NotFoundError('JOIN_REQUEST_NOT_FOUND');
    }
    return { project, row };
  }

  /** PRJ-11: the requester joins as a member with the role they asked for, within the cap (D-h). */
  async accept(actor: Actor, id: string, requestId: string) {
    const { team: repo, projects, tx, clock, rules, defaultCap } = this.deps;
    await tx.run(async (t) => {
      const { project, row } = await this.answerable(t, actor, id, requestId);
      const already = (await projects.memberships(row.userId, [id])).has(id);
      if (!already) {
        const cap = teamCap(project, defaultCap);
        if (capReached(await repo.usage(t, id, this.ago(rules.invitationExpiryDays)), cap)) {
          throw new ConflictError('TEAM_FULL', { cap });
        }
        await repo.addMember(t, {
          projectId: id,
          userId: row.userId,
          permission: 'member',
          roleTitle: row.roleTitle,
          at: clock.now(),
        });
      }
      await repo.answerRequest(t, row.id, {
        status: 'accepted',
        at: clock.now(),
        by: actor.userId,
      });
      await this.publish(t, 'ProjectJoinAccepted', row);
    });
  }

  /** D-b, A-1: neutral; the optional note is shown to the requester, never who declined. */
  async decline(actor: Actor, id: string, requestId: string, note: string | null) {
    const { team: repo, tx, clock } = this.deps;
    await tx.run(async (t) => {
      const { row } = await this.answerable(t, actor, id, requestId);
      await repo.answerRequest(t, row.id, {
        status: 'declined',
        at: clock.now(),
        by: actor.userId,
        declineNote: note,
      });
      await this.publish(t, 'ProjectJoinDeclined', row);
    });
  }

  /**
   * D-g: the "Accepting join requests" switch. Turning it off keeps pending requests unless the
   * team asks to close them (neutral notice); invitations work either way. Recorded as a revision.
   */
  async setAccepting(
    actor: Actor,
    id: string,
    input: { accepting: boolean; closePending: boolean },
  ) {
    const { team: repo, projects, tx, clock, newId } = this.deps;
    return tx.run(async (t) => {
      const project = await projects.lockAndRead(t, id);
      if (!project || project.deletedAt) throw new NotFoundError('PROJECT_NOT_FOUND');
      await this.decider(t, actor, id);
      if (project.acceptingJoinRequests !== input.accepting) {
        await repo.setAccepting(t, id, input.accepting);
        await projects.appendRevision(t, {
          id: newId(),
          projectId: id,
          editorId: actor.userId!,
          section: 'team_settings',
          changedFields: {
            acceptingJoinRequests: {
              before: project.acceptingJoinRequests,
              after: input.accepting,
            },
          },
          at: clock.now(),
        });
      }
      if (!input.accepting && input.closePending) await this.closeIn(t, id);
      return { accepting: input.accepting };
    });
  }

  /** Archive and delete close every pending request with the same neutral notice (D-b). */
  async closeAll(projectId: string) {
    await this.deps.tx.run((t) => this.closeIn(t, projectId));
  }

  private async closeIn(t: Tx, projectId: string) {
    const { team: repo, events, clock, rules } = this.deps;
    const open = await repo.openRequests(t, projectId, this.ago(rules.joinExpiryDays));
    if (open.length === 0) return;
    await repo.closeRequests(
      t,
      open.map((r) => r.id),
      clock.now(),
    );
    await events.publish(t, {
      type: 'ProjectJoinRequestsClosed',
      payload: {
        projectId,
        requests: open.map((r) => ({ requestId: r.id, userId: r.userId })),
        deciderIds: await repo.deciders(t, projectId),
      },
    });
  }

  async withdraw(actor: Actor, id: string, requestId: string) {
    const { team: repo, tx, clock, rules } = this.deps;
    await tx.run(async (t) => {
      const row = await repo.findRequest(t, requestId);
      if (
        !row ||
        row.projectId !== id ||
        row.userId !== actor.userId ||
        !isOpen('join', row, clock.now(), rules)
      ) {
        throw new NotFoundError('JOIN_REQUEST_NOT_FOUND');
      }
      await repo.answerRequest(t, row.id, {
        status: 'withdrawn',
        at: clock.now(),
        by: actor.userId,
      });
      await this.publish(t, 'ProjectJoinWithdrawn', row);
    });
  }

  private async publish(
    t: Tx,
    type: 'ProjectJoinAccepted' | 'ProjectJoinDeclined' | 'ProjectJoinWithdrawn',
    row: JoinRequestRow,
  ) {
    await this.deps.events.publish(t, {
      type,
      payload: {
        requestId: row.id,
        projectId: row.projectId,
        userId: row.userId,
        deciderIds: await this.deciders(t, row.projectId, row.userId),
      },
    });
  }
}
