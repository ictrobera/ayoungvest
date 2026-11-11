import type { JoinStatusDto } from '@ayoungvest/shared';

import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { ConflictError, NotFoundError } from '../../../shared/domain/errors.js';
import type { CachedBlockQuery } from '../../network/index.js';
import { activeKey, cooldownUntil, isOpen, type TeamItemRules } from '../domain/team-items.js';
import { capReached, joinState, teamCap, type JoinState } from '../domain/team.policy.js';

import type { ProjectRecord, ProjectRepository } from './ports.js';
import type { ProjectService } from './project.service.js';
import type { JoinRequestRow, TeamRepository } from './team-ports.js';

// Join requests (PP1.7-S02, PRJ-10, D-b, D-h, D-323 A-3, D-324). A member asks to join a project
// they can see, or withdraws; the owner and admins hear of it (S03 adds their answers). An admin in
// a block with the requester neither sees nor hears about the request; only a block with the owner
// hides the project from the requester.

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
    ProjectJoinWithdrawn: JoinEventPayload;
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
    return { state, pending, until, declineNote: declined?.declineNote ?? null };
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
      requestId: f.pending?.id ?? null,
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

  private async publish(t: Tx, type: 'ProjectJoinWithdrawn', row: JoinRequestRow) {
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
