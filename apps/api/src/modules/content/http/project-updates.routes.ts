import {
  editProjectUpdateSchema,
  projectUpdateSchema,
  type ProjectUpdateDto,
} from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import {
  created,
  decodeCursor,
  encodeCursor,
  noContent,
  ok,
  page,
} from '../../../shared/http/respond.js';
import type { UpdateRecord } from '../application/ports.js';
import type { ProjectUpdateService } from '../application/project-update.service.js';

// Project update routes (PP1.8-S05, PRJ-08; D-349). Never indexed.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE = 20;
const listQuery = z.object({ cursor: z.string().max(200).optional() });
const editSchema = editProjectUpdateSchema;

export function projectUpdateRoutes(deps: {
  updates: ProjectUpdateService;
  postLimit: RequestHandler[];
  present: (viewerId: string | null, updates: UpdateRecord[]) => Promise<ProjectUpdateDto[]>;
}): Router {
  const router = Router();
  const uuid = (raw: unknown, code: 'PROJECT_NOT_FOUND' | 'UPDATE_NOT_FOUND') => {
    const id = String(raw);
    if (!UUID.test(id)) throw new NotFoundError(code);
    return id.toLowerCase();
  };
  const one = async (viewerId: string | null, update: UpdateRecord) =>
    (await deps.present(viewerId, [update]))[0]!;

  router.post(
    '/projects/:id/updates',
    socialAction,
    ...deps.postLimit,
    validate({ body: projectUpdateSchema }),
    async (req, res) => {
      const input = req.valid.body as z.output<typeof projectUpdateSchema>;
      const { update, mentionsDowngraded } = await deps.updates.post(
        req.actor,
        uuid(req.params.id, 'PROJECT_NOT_FOUND'),
        input,
      );
      created(res, { ...(await one(req.actor.userId, update)), mentionsDowngraded });
    },
  );
  router.get(
    '/projects/:id/updates',
    requireAuth,
    validate({ query: listQuery }),
    async (req, res) => {
      res.setHeader('X-Robots-Tag', 'noindex');
      const { cursor } = req.valid.query as z.infer<typeof listQuery>;
      const after = cursor ? decodeCursor(cursor) : null;
      const rows = await deps.updates.list(req.actor, uuid(req.params.id, 'PROJECT_NOT_FOUND'), {
        after: after && { at: after.createdAt, id: after.id },
        limit: PAGE + 1,
      });
      const last = rows.length > PAGE ? rows[PAGE - 1] : undefined;
      page(
        res,
        await deps.present(req.actor.userId, rows.slice(0, PAGE)),
        last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
      );
    },
  );
  router.patch(
    '/projects/:id/updates/:updateId',
    socialAction,
    validate({ body: editSchema }),
    async (req, res) => {
      const changes = req.valid.body as z.output<typeof editSchema>;
      const { update, mentionsDowngraded } = await deps.updates.edit(
        req.actor,
        uuid(req.params.id, 'PROJECT_NOT_FOUND'),
        uuid(req.params.updateId, 'UPDATE_NOT_FOUND'),
        changes,
      );
      ok(res, { ...(await one(req.actor.userId, update)), mentionsDowngraded });
    },
  );
  router.delete('/projects/:id/updates/:updateId', socialAction, async (req, res) => {
    await deps.updates.remove(
      req.actor,
      uuid(req.params.id, 'PROJECT_NOT_FOUND'),
      uuid(req.params.updateId, 'UPDATE_NOT_FOUND'),
    );
    noContent(res);
  });
  return router;
}
