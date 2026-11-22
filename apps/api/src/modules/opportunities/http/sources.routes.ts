import {
  opportunitySourceSchema,
  sourceListQuerySchema,
  type OpportunitySourceDto,
} from '@ayoungvest/shared';
import { Router } from 'express';
import type { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created, ok } from '../../../shared/http/respond.js';
import type { SourceRecord, SourcesService } from '../application/sources.service.js';

// The sources register (PP1.10-S03a; C-6, LEG-05): curators and admins list, read, register
// (also inline from the listing form) and edit sources. Visitors get 401, members 403.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sourceId = (raw: unknown) => {
  const id = String(raw);
  if (!UUID.test(id)) throw new NotFoundError('SOURCE_NOT_FOUND');
  return id.toLowerCase();
};

export const toSourceDto = (s: SourceRecord): OpportunitySourceDto => ({
  ...s,
  createdAt: s.createdAt.toISOString(),
  updatedAt: s.updatedAt.toISOString(),
});

type Body = z.output<typeof opportunitySourceSchema>;

export function sourcesRoutes(sources: SourcesService): Router {
  const router = Router();
  const staff = [requireAuth, requireRole('curator', 'admin')];
  router.get(
    '/curation/sources',
    ...staff,
    validate({ query: sourceListQuerySchema }),
    async (req, res) => {
      const { q } = req.valid.query as z.output<typeof sourceListQuerySchema>;
      ok(res, (await sources.list(q || null)).map(toSourceDto));
    },
  );
  router.get('/curation/sources/:id', ...staff, async (req, res) => {
    ok(res, toSourceDto(await sources.get(sourceId(req.params.id))));
  });
  router.post(
    '/curation/sources',
    ...staff,
    validate({ body: opportunitySourceSchema }),
    async (req, res) => {
      const id = await sources.create(req.actor, req.valid.body as Body);
      created(res, toSourceDto(await sources.get(id)));
    },
  );
  router.patch(
    '/curation/sources/:id',
    ...staff,
    validate({ body: opportunitySourceSchema }),
    async (req, res) => {
      const id = sourceId(req.params.id);
      await sources.update(req.actor, id, req.valid.body as Body);
      ok(res, toSourceDto(await sources.get(id)));
    },
  );
  return router;
}
