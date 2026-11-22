import { curationReasonSchema } from '@ayoungvest/shared';
import { Router, type Request, type Response } from 'express';
import type { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { ok } from '../../../shared/http/respond.js';
import type { CurationService } from '../application/curation.service.js';
import type { ListingLifecycleService } from '../application/listing-lifecycle.service.js';

import { toCurationDto } from './curation.routes.js';

// A listing's states (PP1.10-S02b): publish, close, archive, hide and unhide, for curators and
// admins. Each answers with the listing as it is now.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const listingId = (raw: unknown) => {
  const id = String(raw);
  if (!UUID.test(id)) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
  return id.toLowerCase();
};

export function lifecycleRoutes(deps: {
  lifecycle: ListingLifecycleService;
  curation: CurationService;
}): Router {
  const router = Router();
  const staff = [requireAuth, requireRole('curator', 'admin')];
  const answer = async (res: Response, id: string) =>
    ok(res, toCurationDto(await deps.curation.get(id)));

  for (const change of ['publish', 'close', 'archive'] as const) {
    router.post(`/curation/opportunities/:id/${change}`, ...staff, async (req, res) => {
      const id = listingId(req.params.id);
      await deps.lifecycle[change](req.actor, id);
      await answer(res, id);
    });
  }
  const visibility = (hidden: boolean) => async (req: Request, res: Response) => {
    const id = listingId(req.params.id);
    const { reason } = req.valid.body as z.infer<typeof curationReasonSchema>;
    await deps.lifecycle.setHidden(req.actor, id, hidden, reason);
    await answer(res, id);
  };
  const body = validate({ body: curationReasonSchema });
  router.post('/curation/opportunities/:id/hide', ...staff, body, visibility(true));
  router.post('/curation/opportunities/:id/unhide', ...staff, body, visibility(false));
  return router;
}
