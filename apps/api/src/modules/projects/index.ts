import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';
import { blockQuery, registerFollowTarget } from '../network/index.js';

import { ProjectVisibilityQuery } from './application/project-visibility.query.js';
import { ProjectService } from './application/project.service.js';
import { projectRoutes } from './http/projects.routes.js';
import { PrismaProjectRepository } from './infrastructure/prisma-project.repository.js';

// Projects module (PP1.6): the model and rules (S02) and creating and reading projects (S03);
// section saves (S04), publishing and lifecycle (S05), media and previews (S06) follow. Other
// modules use only what is exported here.
export { can, view, visitorSees, type ProjectView } from './domain/project.policy.js';
export { forbiddenKeys } from './domain/dto-allow-list.js';
export type { ProjectVisibilityQuery } from './application/project-visibility.query.js';

export function projectService(container: Container): ProjectService {
  return new ProjectService({
    projects: new PrismaProjectRepository(container.prisma),
    blocks: blockQuery(container),
    tx: container.tx,
    clock: container.clock,
    newId,
  });
}

/** Which projects a viewer may see (follows now; feed, search and AI later). */
export function projectVisibilityQuery(container: Container): ProjectVisibilityQuery {
  return new ProjectVisibilityQuery({
    projects: new PrismaProjectRepository(container.prisma),
    service: projectService(container),
  });
}

export function register(container: Container, router: Router): void {
  router.use(projectRoutes(projectService(container)));
  // Projects can be followed when the member may see them (NET-04, plan T8).
  const visibility = projectVisibilityQuery(container);
  registerFollowTarget('project', (viewer, id) => visibility.canView(viewer, id));
}
