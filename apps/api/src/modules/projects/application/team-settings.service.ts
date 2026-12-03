import type { ProfileProjectDto, TeamCapStatus } from '@ayoungvest/shared';

import type { TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { NotFoundError } from '../../../shared/domain/errors.js';
import type { AuditService } from '../../audit/index.js';

import type { ProjectRepository } from './ports.js';
import type { ProjectMembershipQuery } from './project-membership.query.js';
import type { TeamMembersRepository } from './team-members-ports.js';
import type { TeamRepository } from './team-ports.js';

const DAY_MS = 86_400_000;

// Profile projects and the per-project settings outside the team's hands (PP1.7-S07): the
// projects on a member's profile (PRF-03, D-i), the member's own "hide from my profile", and a
// platform admin's team cap (D-h, A-8: reason required, audited; read and set from Admin → Settings
// → Team caps since PP1.13-S05b).

export class TeamSettingsService {
  constructor(
    private readonly deps: {
      membership: ProjectMembershipQuery;
      members: TeamMembersRepository;
      projects: ProjectRepository;
      /** Throws "not found" unless the viewer may see the member's profile. */
      profileGuard: (viewer: Actor, userId: string) => Promise<void>;
      audit: AuditService;
      tx: TransactionRunner;
      /** Team size for the cap (D-h): members and invitations still open. */
      requests: Pick<TeamRepository, 'usage'>;
      clock: Clock;
      defaultCap: number;
      invitationExpiryDays: number;
    },
  ) {}

  /** PRF-03: only projects the viewer may see; hidden ones only on the member's own view. */
  async profileProjects(viewer: Actor, userId: string): Promise<ProfileProjectDto[]> {
    await this.deps.profileGuard(viewer, userId);
    const own = viewer.userId === userId;
    return (await this.deps.membership.projectsOf(userId, viewer)).map((p) => ({
      project: { id: p.projectId, title: p.title, summary: p.summary },
      permission: p.permission,
      roleTitle: p.roleTitle,
      contribution: p.contribution,
      archived: p.archived,
      ...(own ? { hiddenOnProfile: p.hiddenOnProfile } : {}),
    }));
  }

  /** D-i: the member's own setting; nobody else (the owner included) can change it. */
  async setHidden(actor: Actor, projectId: string, hidden: boolean): Promise<void> {
    if (!(await this.deps.members.setHiddenOnProfile(projectId, actor.userId!, hidden))) {
      throw new NotFoundError('PROJECT_NOT_FOUND');
    }
  }

  /** The cap in force and what counts towards it (PP1.13-S05b, D-582 answer 4); admins only. */
  async teamCapOf(projectId: string): Promise<TeamCapStatus> {
    const { projects, requests, clock, defaultCap, invitationExpiryDays } = this.deps;
    const project = await projects.find(projectId);
    if (!project || project.deletedAt) throw new NotFoundError('PROJECT_NOT_FOUND');
    const since = new Date(clock.now().getTime() - invitationExpiryDays * DAY_MS);
    const usage = await requests.usage(null, projectId, since);
    return {
      projectId,
      title: project.title,
      status: project.status,
      override: project.teamCapOverride,
      defaultCap,
      cap: project.teamCapOverride ?? defaultCap,
      ...usage,
    };
  }

  async setTeamCap(actor: Actor, projectId: string, cap: number | null, reason: string) {
    const { projects, audit, tx } = this.deps;
    return tx.run(async (t) => {
      const project = await projects.lockAndRead(t, projectId);
      if (!project || project.deletedAt) throw new NotFoundError('PROJECT_NOT_FOUND');
      await projects.setTeamCap(t, projectId, cap);
      await audit.record(t, {
        actor,
        action: 'project.team_cap.set',
        targetType: 'project',
        targetId: projectId,
        reason,
        metadata: { before: project.teamCapOverride, after: cap },
      });
      return { cap };
    });
  }
}
