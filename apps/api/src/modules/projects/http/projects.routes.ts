import { createProjectSchema, PROJECT_STATUSES, type CreateProjectInput } from '@ayoungvest/shared';
import { Router } from 'express';
import { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created, ok } from '../../../shared/http/respond.js';
import type { ProjectService } from '../application/project.service.js';

import { toProjectDto, toSummaryDto } from './project.mapper.js';

// Project routes (PP1.6-S03, PRJ-01, PRJ-06, D-b): create a draft, read one, list mine. Only a
// published public-summary project may be indexed; everything else is `noindex`. An id that
// isn't a UUID is simply "not found", the same answer as any hidden project.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mineQuery = z.object({ status: z.enum(PROJECT_STATUSES).optional() });

export function projectRoutes(projects: ProjectService): Router {
  const router = Router();

  router.post(
    '/projects',
    socialAction,
    validate({ body: createProjectSchema }),
    async (req, res) => {
      const project = await projects.create(
        req.actor.userId!,
        req.valid.body as CreateProjectInput,
      );
      res.setHeader('X-Robots-Tag', 'noindex');
      created(res, toProjectDto(project, true));
    },
  );

  router.get('/projects/:id', async (req, res) => {
    const id = String(req.params.id);
    if (!UUID.test(id)) throw new NotFoundError('PROJECT_NOT_FOUND');
    const { view, project } = await projects.get(req.actor, id.toLowerCase());
    const indexable = project.status !== 'draft' && project.visibility === 'public_summary';
    if (!indexable) res.setHeader('X-Robots-Tag', 'noindex');
    const editor = !!req.actor.userId && project.ownerId === req.actor.userId;
    ok(res, view === 'summary' ? toSummaryDto(project) : toProjectDto(project, editor));
  });

  router.get('/me/projects', requireAuth, validate({ query: mineQuery }), async (req, res) => {
    const { status } = req.valid.query as z.infer<typeof mineQuery>;
    const rows = await projects.listMine(req.actor.userId!, status);
    ok(
      res,
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        status: r.status,
        visibility: r.visibility,
        updatedAt: r.updatedAt.toISOString(),
        deleted: r.deletedAt !== null,
      })),
    );
  });

  return router;
}
