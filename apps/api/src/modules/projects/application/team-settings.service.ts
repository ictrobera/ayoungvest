import type { ProfileProjectDto } from '@ayoungvest/shared';

import type { TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import { NotFoundError } from '../../../shared/domain/errors.js';
import type { AuditService } from '../../audit/index.js';

import type { ProjectRepository } from './ports.js';
import type { ProjectMembershipQuery } from './project-membership.query.js';
import type { TeamMembersRepository } from './team-members-ports.js';

// Profile projects and the per-project settings outside the team's hands (PP1.7-S07): the
// projects on a member's profile (PRF-03, D-i), the member's own "hide from my profile", and a
// platform admin's team cap (D-h, A-8: API only, reason required, audited).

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
