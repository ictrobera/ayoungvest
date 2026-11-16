import type {
  GrantablePermission,
  InviteCandidateDto,
  MyInvitationDto,
  TeamInvitationDto,
  TeamMemberDto,
} from '@ayoungvest/shared';

import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import {
  ConflictError,
  DomainError,
  ForbiddenError,
  NotFoundError,
} from '../../../shared/domain/errors.js';
import type { AuditService } from '../../audit/index.js';
import type { CachedBlockQuery } from '../../network/index.js';
import type { Permission } from '../domain/project.policy.js';
import {
  activeKey,
  expiresAt,
  isOpen,
  shownStatus,
  type TeamItemRules,
} from '../domain/team-items.js';
import { capReached, team, teamCap, teammateDisplay } from '../domain/team.policy.js';

import type { ProjectRecord, ProjectRepository } from './ports.js';
import type { ProjectService } from './project.service.js';
import type { InvitationRow, Person, TeamMembersRepository } from './team-members-ports.js';
import type { TeamRepository } from './team-ports.js';

// Invitations and team membership (PP1.7-S05, PRJ-11, PRJ-12, D-f, D-h, A-4, A-5, A-6, D-321).
// The owner and admins invite within the cap (pending invitations count); only the owner deals in
// admin permission; nobody touches the owner. Every permission change, removal and departure is
// audited (role `member`, A-5) and recorded as a `team` revision, and the person is told.

export type InvitationEvent = {
  invitationId: string;
  projectId: string;
  inviteeId: string;
  inviterId: string;
  permission: GrantablePermission;
};
export type MemberEvent = { projectId: string; userId: string; actorId: string };

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    ProjectInvitationCreated: InvitationEvent;
    ProjectInvitationRevoked: InvitationEvent;
    ProjectInvitationAnswered: InvitationEvent & { accepted: boolean };
    ProjectInvitationExpired: InvitationEvent;
    ProjectMemberRoleChanged: MemberEvent & { permission: Permission };
    ProjectMemberRemoved: MemberEvent & { left: boolean };
  }
}

const DAY_MS = 86_400_000;
const LOOKUP_MAX = 20;

export class TeamService {
  constructor(
    private readonly deps: {
      members: TeamMembersRepository;
      requests: TeamRepository;
      projects: ProjectRepository;
      reads: ProjectService;
      blocks: CachedBlockQuery;
      audit: AuditService;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
      newId: () => string;
      rules: TeamItemRules;
      defaultCap: number;
      /** Email-invite attempts (PP1.9-S05, A-4): the email only as a hash. */
      inviteLog: {
        record(entry: {
          inviterId: string;
          projectId: string;
          email: string;
          matched: boolean;
        }): Promise<void>;
      };
    },
  ) {}

  /**
   * Invite by exact email (PP1.9-S05, your decision D-d). The inviter's own rights (owner or admin,
   * and who may grant admin) and the project's state are checked first, so a refusal never
   * depends on the address. Then: a verified, active member who isn't the inviter, isn't in a block
   * with them, isn't on the team and has nothing open gets the normal invitation; anyone else,
   * nothing. The answer is the same either way, and every attempt is logged.
   */
  async inviteByEmail(
    actor: Actor,
    id: string,
    input: { email: string; permission: GrantablePermission; roleTitle: string | null },
  ): Promise<{ status: 'sent_if_eligible' }> {
    await this.managers(actor, id);
    if (!team.invite(await this.permission(actor, id), input.permission))
      throw new ForbiddenError();
    const project = await this.deps.projects.find(id);
    if (project?.status === 'archived') throw new ConflictError('PROJECT_ARCHIVED');
    const person = await this.deps.members.verifiedByEmail(input.email);
    let matched = false;
    if (person) {
      try {
        await this.invite(actor, id, {
          inviteeId: person.id,
          permission: input.permission,
          roleTitle: input.roleTitle,
        });
        matched = true;
      } catch (error) {
        // Not eligible (self, blocked, on the team, invited, asked, team full): say nothing.
        if (!(error instanceof DomainError)) throw error;
      }
    }
    await this.deps.inviteLog.record({
      inviterId: actor.userId!,
      projectId: id,
      email: input.email,
      matched,
    });
    return { status: 'sent_if_eligible' };
  }

  private ago(days: number) {
    return new Date(this.deps.clock.now().getTime() - days * DAY_MS);
  }
  private window() {
    const { rules } = this.deps;
    const historyFrom = this.ago(rules.historyDays);
    return {
      since: this.ago(rules.invitationExpiryDays),
      historyFrom,
      expiredSince: new Date(historyFrom.getTime() - rules.invitationExpiryDays * DAY_MS),
    };
  }

  /** The caller's permission; outsiders and deleted projects are "not found". */
  private async permission(actor: Actor, id: string): Promise<Permission> {
    const p = (await this.deps.projects.memberships(actor.userId!, [id])).get(id);
    if (!p) throw new NotFoundError('PROJECT_NOT_FOUND');
    return p;
  }

  private async locked(t: Tx, actor: Actor, id: string, writable = true) {
    const project = await this.deps.projects.lockAndRead(t, id);
    if (!project || project.deletedAt) throw new NotFoundError('PROJECT_NOT_FOUND');
    const permission = await this.permission(actor, id);
    if (writable && project.status === 'archived') throw new ConflictError('PROJECT_ARCHIVED');
    return { project, permission };
  }

  private async managers(actor: Actor, id: string) {
    const project = await this.deps.projects.find(id);
    if (!project || project.deletedAt) throw new NotFoundError('PROJECT_NOT_FOUND');
    if (!team.viewJoinRequests(await this.permission(actor, id))) throw new ForbiddenError();
  }

  /** A-10, D-321: an exact email finds any verified member; a name searches my connections. */
  async lookup(
    actor: Actor,
    id: string,
    query: { email: string } | { name: string },
    publicUrl: (key: string) => string,
  ): Promise<InviteCandidateDto[]> {
    const { members, projects } = this.deps;
    await this.managers(actor, id);
    const me = actor.userId!;
    const found =
      'email' in query
        ? [await members.verifiedByEmail(query.email)].filter((p): p is Person => !!p)
        : await members.connectionsNamed(me, query.name, LOOKUP_MAX);
    const blocked = await this.deps.blocks.blockedIdsFor(me);
    const people = found.filter((p) => p.id !== me && !blocked.has(p.id));
    const since = this.ago(this.deps.rules.invitationExpiryDays);
    return Promise.all(
      people.map(async (p) => ({
        id: p.id,
        displayName: p.displayName,
        avatarUrl: p.avatarKey ? publicUrl(p.avatarKey) : null,
        onTeam: (await projects.memberships(p.id, [id])).has(id),
        invited: (await projects.openInvitations(p.id, [id], since)).has(id),
      })),
    );
  }

  async invite(
    actor: Actor,
    id: string,
    input: { inviteeId: string; permission: GrantablePermission; roleTitle: string | null },
  ) {
    const { members, requests, blocks, tx, events, clock, newId, rules, defaultCap } = this.deps;
    return tx.run(async (t) => {
      const { project, permission } = await this.locked(t, actor, id);
      if (!team.invite(permission, input.permission)) throw new ForbiddenError();
      const inviteeId = input.inviteeId;
      if (
        inviteeId === actor.userId ||
        !(await members.isInvitable(inviteeId)) ||
        (await blocks.blockedEither(actor.userId!, inviteeId))
      ) {
        throw new NotFoundError('PROFILE_NOT_FOUND');
      }
      if (await members.member(t, id, inviteeId)) throw new ConflictError('ALREADY_ON_TEAM');
      const now = clock.now();
      if (
        (await members.invitationsFor(t, id, inviteeId)).some((i) =>
          isOpen('invitation', i, now, rules),
        )
      ) {
        throw new ConflictError('INVITATION_PENDING');
      }
      const asked = await requests.requestsBy(t, id, inviteeId);
      if (asked.some((r) => isOpen('join', r, now, rules)))
        throw new ConflictError('HAS_JOIN_REQUEST');
      const cap = teamCap(project, defaultCap);
      if (capReached(await requests.usage(t, id, this.ago(rules.invitationExpiryDays)), cap)) {
        throw new ConflictError('TEAM_FULL', { cap });
      }
      const key = activeKey(id, inviteeId);
      await members.releaseExpiredKey(t, key, this.ago(rules.invitationExpiryDays));
      const row: InvitationRow = {
        id: newId(),
        projectId: id,
        inviteeId,
        invitedBy: actor.userId!,
        permission: input.permission,
        roleTitle: input.roleTitle,
        status: 'pending',
        createdAt: now,
        respondedAt: null,
      };
      await members.insertInvitation(t, { ...row, activeKey: key });
      await events.publish(t, { type: 'ProjectInvitationCreated', payload: event(row) });
      return { id: row.id };
    });
  }

  async projectInvitations(
    actor: Actor,
    id: string,
    kind: 'pending' | 'history',
    publicUrl: (key: string) => string,
  ): Promise<TeamInvitationDto[]> {
    await this.managers(actor, id);
    const rows = await this.deps.members.projectInvitations(id, kind, this.window());
    return rows.map((r) => ({
      id: r.id,
      invitee: {
        id: r.invitee.id,
        displayName: r.invitee.displayName,
        avatarUrl: r.invitee.avatarKey ? publicUrl(r.invitee.avatarKey) : null,
      },
      permission: r.permission,
      roleTitle: r.roleTitle,
      ...this.dates(r),
    }));
  }

  private dates(r: InvitationRow) {
    const { clock, rules } = this.deps;
    return {
      status: shownStatus('invitation', r, clock.now(), rules) as TeamInvitationDto['status'],
      createdAt: r.createdAt.toISOString(),
      expiresAt: expiresAt('invitation', r, rules).toISOString(),
    };
  }

  /** Admins revoke invitations to editor and member; admin invitations are the owner's (D-f). */
  async revoke(actor: Actor, id: string, invitationId: string) {
    const { members, tx, events, clock, rules } = this.deps;
    await tx.run(async (t) => {
      const { permission } = await this.locked(t, actor, id, false);
      const row = await members.findInvitation(t, invitationId);
      if (!row || row.projectId !== id || !isOpen('invitation', row, clock.now(), rules)) {
        throw new NotFoundError('INVITATION_NOT_FOUND');
      }
      if (!team.revokeInvite(permission, row.permission)) throw new ForbiddenError();
      await members.answerInvitation(t, row.id, 'revoked', clock.now());
      await events.publish(t, { type: 'ProjectInvitationRevoked', payload: event(row) });
    });
  }

  async myInvitations(actor: Actor): Promise<MyInvitationDto[]> {
    const rows = await this.deps.members.myInvitations(actor.userId!, this.window());
    return rows.map((r) => ({
      id: r.id,
      project: r.project,
      permission: r.permission,
      roleTitle: r.roleTitle,
      ...this.dates(r),
    }));
  }

  /** The invitee's own open invitation; anyone else's is "not found". */
  private async mine(t: Tx, actor: Actor, invitationId: string) {
    const row = await this.deps.members.findInvitation(t, invitationId);
    if (
      !row ||
      row.inviteeId !== actor.userId ||
      !isOpen('invitation', row, this.deps.clock.now(), this.deps.rules)
    ) {
      throw new NotFoundError('INVITATION_NOT_FOUND');
    }
    const project = await this.deps.projects.lockAndRead(t, row.projectId);
    if (!project || project.deletedAt) throw new NotFoundError('INVITATION_NOT_FOUND');
    return { row, project };
  }

  async accept(actor: Actor, invitationId: string) {
    const { members, requests, tx, events, clock, rules, defaultCap } = this.deps;
    return tx.run(async (t) => {
      const { row, project } = await this.mine(t, actor, invitationId);
      if (!(await members.member(t, row.projectId, row.inviteeId))) {
        // This invitation already counts toward the cap; a lowered cap can still stop it (D-h).
        const usage = await requests.usage(t, row.projectId, this.ago(rules.invitationExpiryDays));
        const cap = teamCap(project, defaultCap);
        if (capReached({ ...usage, pendingInvitations: usage.pendingInvitations - 1 }, cap)) {
          throw new ConflictError('TEAM_FULL', { cap });
        }
        await requests.addMember(t, {
          projectId: row.projectId,
          userId: row.inviteeId,
          permission: row.permission,
          roleTitle: row.roleTitle,
          at: clock.now(),
        });
        await this.record(t, actor, project, 'joined', row.inviteeId, null, row.permission);
      }
      await members.answerInvitation(t, row.id, 'accepted', clock.now());
      await events.publish(t, {
        type: 'ProjectInvitationAnswered',
        payload: { ...event(row), accepted: true },
      });
      return { projectId: row.projectId };
    });
  }

  /** A-4: nobody is told; the team sees "Declined" in its list. */
  async decline(actor: Actor, invitationId: string) {
    const { members, tx, events, clock } = this.deps;
    await tx.run(async (t) => {
      const { row } = await this.mine(t, actor, invitationId);
      await members.answerInvitation(t, row.id, 'declined', clock.now());
      await events.publish(t, {
        type: 'ProjectInvitationAnswered',
        payload: { ...event(row), accepted: false },
      });
    });
  }

  /** PRJ-11, D-d: the team as this viewer may see it; blocked teammates are anonymous. */
  async list(
    actor: Actor,
    id: string,
    publicUrl: (key: string) => string,
  ): Promise<TeamMemberDto[]> {
    await this.deps.reads.get(actor, id); // 404 or 403 exactly like the project itself
    const me = actor.userId && actor.status === 'active' ? actor.userId : null;
    const blocked = me ? await this.deps.blocks.blockedIdsFor(me) : new Set<string>();
    return (await this.deps.members.members(id)).map((m) => {
      const shown = teammateDisplay(me, m, blocked);
      return {
        person:
          shown === 'full'
            ? {
                id: m.person.id,
                displayName: m.person.displayName,
                avatarUrl: m.person.avatarKey ? publicUrl(m.person.avatarKey) : null,
              }
            : null,
        shownAs: shown === 'full' ? 'person' : shown,
        permission: m.permission,
        roleTitle: m.roleTitle,
        contribution: m.contribution,
        joinedAt: m.joinedAt.toISOString(),
      };
    });
  }

  /**
   * Permission (owner and admins within their powers; an admin may step down to editor or
   * member), role title (the member or whoever manages them), contribution (the member only).
   */
  async update(
    actor: Actor,
    id: string,
    userId: string,
    patch: {
      permission?: GrantablePermission | undefined;
      roleTitle?: string | null | undefined;
      contribution?: string | null | undefined;
    },
  ) {
    const { members, tx, events } = this.deps;
    await tx.run(async (t) => {
      const { project, permission } = await this.locked(t, actor, id);
      const target = await members.member(t, id, userId);
      if (!target) throw new NotFoundError('MEMBER_NOT_FOUND');
      const self = userId === actor.userId;
      const manages = team.removeMember(permission, target.permission);
      if (patch.contribution !== undefined && !self) throw new ForbiddenError();
      if (patch.roleTitle !== undefined && !self && !manages) throw new ForbiddenError();
      const to = patch.permission;
      const changes = to !== undefined && to !== target.permission;
      if (changes) {
        const stepDown = self && team.stepDown(permission) && to !== 'admin';
        if (!stepDown && !team.changePermission(permission, target.permission, to)) {
          throw new ForbiddenError();
        }
      }
      await members.updateMember(t, id, userId, {
        ...(changes ? { permission: to } : {}),
        ...(patch.roleTitle !== undefined ? { roleTitle: patch.roleTitle } : {}),
        ...(patch.contribution !== undefined ? { contribution: patch.contribution } : {}),
      });
      if (!changes) return;
      await this.record(t, actor, project, 'permission_changed', userId, target.permission, to);
      await events.publish(t, {
        type: 'ProjectMemberRoleChanged',
        payload: { projectId: id, userId, actorId: actor.userId!, permission: to },
      });
    });
  }

  /** Removing someone (owner and admins within their powers), or leaving (anyone but the owner). */
  async remove(actor: Actor, id: string, userId: string) {
    const { members, tx, events } = this.deps;
    await tx.run(async (t) => {
      const { project, permission } = await this.locked(t, actor, id, false);
      const target = await members.member(t, id, userId);
      if (!target) throw new NotFoundError('MEMBER_NOT_FOUND');
      const left = userId === actor.userId;
      if (left && !team.leave(permission)) throw new ConflictError('OWNER_MUST_TRANSFER');
      if (!left && !team.removeMember(permission, target.permission)) throw new ForbiddenError();
      await members.removeMember(t, id, userId);
      await this.record(
        t,
        actor,
        project,
        left ? 'left' : 'removed',
        userId,
        target.permission,
        null,
      );
      await events.publish(t, {
        type: 'ProjectMemberRemoved',
        payload: { projectId: id, userId, actorId: actor.userId!, left },
      });
    });
  }

  /** A-5, D-f: the audit entry (IDs and codes only) and the `team` revision of a role change. */
  private async record(
    t: Tx,
    actor: Actor,
    project: ProjectRecord,
    verb: 'joined' | 'permission_changed' | 'removed' | 'left',
    userId: string,
    before: Permission | null,
    after: Permission | null,
  ) {
    await this.deps.audit.record(t, {
      actor,
      action: `project.member.${verb}`,
      targetType: 'project_member',
      targetId: `${project.id}:${userId}`,
      metadata: { projectId: project.id, userId, before, after },
      memberAction: true,
    });
    await this.deps.projects.appendRevision(t, {
      id: this.deps.newId(),
      projectId: project.id,
      editorId: actor.userId!,
      section: 'team',
      changedFields: { [`member:${userId}`]: { before, after } },
      at: this.deps.clock.now(),
    });
  }
}

const event = (row: InvitationRow): InvitationEvent => ({
  invitationId: row.id,
  projectId: row.projectId,
  inviteeId: row.inviteeId,
  inviterId: row.invitedBy,
  permission: row.permission,
});
