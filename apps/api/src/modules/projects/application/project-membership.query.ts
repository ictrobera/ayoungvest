import type { Actor } from '../../../shared/domain/actor.js';
import type { Permission } from '../domain/project.policy.js';

import type { ProjectRepository, TeamMembership } from './ports.js';
import type { ProjectService } from './project.service.js';

// Team membership for other modules (PP1.7-S01, PRF-03): project updates (P1.8), the Lab (P3.2)
// and the AI context (P3.12) ask here rather than reading the team tables.

export type ProfileProject = TeamMembership & { title: string; summary: string; archived: boolean };

export class ProjectMembershipQuery {
  constructor(private readonly deps: { projects: ProjectRepository; service: ProjectService }) {}

  async membership(userId: string, projectId: string): Promise<Permission | null> {
    return (await this.deps.projects.memberships(userId, [projectId])).get(projectId) ?? null;
  }

  async memberIds(projectId: string): Promise<string[]> {
    return (await this.deps.projects.members(projectId)).map((m) => m.userId);
  }

  /**
   * The projects on a member's profile (PRF-03, D-i): only those the viewer may see, full or as a
   * summary. Projects the member hid are left out for everyone else; the member sees them with
   * `hiddenOnProfile` set, to show "Hidden from your profile".
   */
  async projectsOf(userId: string, viewer: Actor): Promise<ProfileProject[]> {
    const own = viewer.userId === userId;
    const rows = (await this.deps.projects.teamOf(userId)).filter((r) => own || !r.hiddenOnProfile);
    if (rows.length === 0) return [];
    const records = await this.deps.projects.facts(rows.map((r) => r.projectId));
    const views = await this.deps.service.views(viewer, records);
    const byId = new Map(records.map((r) => [r.id, r]));
    return rows.flatMap((r) => {
      const project = byId.get(r.projectId);
      const seen = views.get(r.projectId);
      if (!project || (seen !== 'full' && seen !== 'summary')) return [];
      // A draft is "full" for its team, but a profile lists published work only (D-i).
      if (project.status === 'draft') return [];
      return [
        {
          ...r,
          title: project.title,
          summary: project.summary,
          archived: project.status === 'archived',
        },
      ];
    });
  }
}
