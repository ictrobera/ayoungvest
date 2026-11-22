import { publicOpportunityQuerySchema, type PublicOpportunityQuery } from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { ok } from '../../../shared/http/respond.js';
import type { HubService } from '../application/hub.service.js';

// The public Hub (PP1.10-S04a; OPP-03–05): anyone may search listings and open one, with the
// search limits of P1.9 (members, new accounts, visitors). The answer isn't cached on the way:
// deadlines and states change with the clock.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const detailQuery = z.object({ tz: z.string().max(64).optional() });

export function hubRoutes(deps: { hub: HubService; limit: RequestHandler }): Router {
  const router = Router();
  router.get(
    '/opportunities',
    deps.limit,
    validate({ query: publicOpportunityQuerySchema }),
    async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      ok(res, await deps.hub.search(req.valid.query as PublicOpportunityQuery));
    },
  );
  router.get('/opportunities/:id', validate({ query: detailQuery }), async (req, res) => {
    const id = String(req.params.id);
    if (!UUID.test(id)) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
    const { tz } = req.valid.query as z.infer<typeof detailQuery>;
    res.setHeader('Cache-Control', 'no-store');
    ok(res, await deps.hub.get(id.toLowerCase(), tz));
  });
  return router;
}
