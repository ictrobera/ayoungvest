import type { Actor } from '../../../shared/domain/actor.js';

import type { ProjectRepository } from './ports.js';
import type { ProjectService } from './project.service.js';

// Which projects a viewer may see (PP1.6-S03, PRJ-06, plan T8), for follows now and the feed
// (P1.8), search (P1.9) and the AI features (P3.11) later. "See" means the full project or its
// public summary; a private answer counts as not visible.

export class ProjectVisibilityQuery {
  constructor(private readonly deps: { projects: ProjectRepository; service: ProjectService }) {}

  async visibleProjectIds(viewer: Actor, ids: readonly string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const views = await this.deps.service.views(viewer, await this.deps.projects.facts(ids));
    return new Set([...views].filter(([, v]) => v === 'full' || v === 'summary').map(([id]) => id));
  }

  async canView(viewer: Actor, id: string): Promise<boolean> {
    return (await this.visibleProjectIds(viewer, [id])).has(id);
  }
}
