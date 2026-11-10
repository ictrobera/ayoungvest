import type { Router } from 'express';

import type { Container } from '../../container.js';
import { NotFoundError } from '../../shared/domain/errors.js';
import { newId } from '../../shared/domain/ids.js';
import { currentLegalVersion } from '../identity/index.js';
import { blockQuery, followQuery, registerFollowTarget } from '../network/index.js';

import { ProjectLifecycleService } from './application/project-lifecycle.service.js';
import { ProjectMediaService } from './application/project-media.service.js';
import { ProjectPublishingService } from './application/project-publishing.service.js';
import { ProjectSectionsService } from './application/project-sections.service.js';
import { ProjectVisibilityQuery } from './application/project-visibility.query.js';
import { ProjectService } from './application/project.service.js';
import { can } from './domain/project.policy.js';
import { projectMediaRoutes } from './http/project-media.routes.js';
import { projectRoutes } from './http/projects.routes.js';
import { documentInspector } from './infrastructure/document-validator.js';
import { PrismaProjectRepository } from './infrastructure/prisma-project.repository.js';
import { sharpMediaProcessor } from './infrastructure/sharp-media.processor.js';

// Projects module (PP1.6): the model and rules (S02), creating and reading projects (S03) and
// section saves (S04), publishing (S05), the lifecycle (S06) and files (S07); previews follow. Other
// modules use only what is exported here.
export { can, view, visitorSees, type ProjectView } from './domain/project.policy.js';
export { forbiddenKeys } from './domain/dto-allow-list.js';
export type { ProjectVisibilityQuery } from './application/project-visibility.query.js';
export {
  noModerationHolds,
  type ModerationHoldQuery,
  type ProjectRepository,
} from './application/ports.js';

export function projectRepository(container: Container): PrismaProjectRepository {
  return new PrismaProjectRepository(container.prisma, newId);
}

export function projectService(container: Container): ProjectService {
  return new ProjectService({
    projects: new PrismaProjectRepository(container.prisma, newId),
    blocks: blockQuery(container),
    tx: container.tx,
    clock: container.clock,
    newId,
  });
}

/** Which projects a viewer may see (follows now; feed, search and AI later). */
export function projectVisibilityQuery(container: Container): ProjectVisibilityQuery {
  return new ProjectVisibilityQuery({
    projects: new PrismaProjectRepository(container.prisma, newId),
    service: projectService(container),
  });
}

export function register(container: Container, router: Router): void {
  const repository = new PrismaProjectRepository(container.prisma, newId);
  const follows = followQuery(container);
  router.use(
    projectRoutes({
      projects: projectService(container),
      sections: new ProjectSectionsService({
        projects: repository,
        tx: container.tx,
        events: container.events,
        clock: container.clock,
        newId,
      }),
      // The owner (and project admins in P1.7) see the followers; others: not found.
      followers: async (viewer, id, page) => {
        const project = viewer.userId ? await repository.find(id) : null;
        const permission =
          project && !project.deletedAt
            ? (await repository.memberships(viewer.userId!, [id])).get(id)
            : undefined;
        if (!project || !can.archive(permission ?? null)) {
          throw new NotFoundError('PROJECT_NOT_FOUND');
        }
        return {
          rows: await follows.followers('project', id, project.ownerId, page),
          total: await follows.count('project', id, project.ownerId),
        };
      },
      publicUrl: (key) => container.storage.publicUrl(key),
      publishing: new ProjectPublishingService({
        projects: repository,
        tx: container.tx,
        events: container.events,
        clock: container.clock,
        newId,
        ipNoticeVersion: () => currentLegalVersion(container, 'ip_notice'),
      }),
      lifecycle: new ProjectLifecycleService({
        projects: repository,
        tx: container.tx,
        events: container.events,
        clock: container.clock,
        restoreDays: container.config.PROJECT_RESTORE_DAYS,
      }),
    }),
  );
  router.use(
    projectMediaRoutes({
      media: new ProjectMediaService({
        projects: repository,
        reads: projectService(container),
        images: sharpMediaProcessor,
        documents: documentInspector,
        storage: container.storage,
        tx: container.tx,
        events: container.events,
        clock: container.clock,
        newId,
      }),
      uploadLimit: container.rateLimit('upload'),
    }),
  );
  // Projects can be followed when the member may see them (NET-04, plan T8).
  const visibility = projectVisibilityQuery(container);
  registerFollowTarget('project', (viewer, id) => visibility.canView(viewer, id));
}
