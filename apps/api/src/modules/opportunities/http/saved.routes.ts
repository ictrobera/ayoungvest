import { opportunityPreferencesSchema, savedListQuerySchema } from '@ayoungvest/shared';
import { Router } from 'express';
import type { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { noContent, ok } from '../../../shared/http/respond.js';
import type { SavedService } from '../application/saved.service.js';

// Saved listings and the "Include unverified" preference (PP1.10-S04b; OPP-06; A-5): the
// signed-in member's own only; no social-action rule (saving is a private bookmark).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const listingId = (raw: unknown) => {
  const id = String(raw);
  if (!UUID.test(id)) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
  return id.toLowerCase();
};

export function savedRoutes(saved: SavedService): Router {
  const router = Router();
  router.get(
    '/me/saved-opportunities',
    requireAuth,
    validate({ query: savedListQuerySchema }),
    async (req, res) => {
      const { tz } = req.valid.query as z.output<typeof savedListQuerySchema>;
      res.setHeader('Cache-Control', 'no-store');
      ok(res, await saved.list(req.actor.userId!, tz));
    },
  );
  router.put('/me/saved-opportunities/:id', requireAuth, async (req, res) => {
    await saved.save(req.actor.userId!, listingId(req.params.id));
    noContent(res);
  });
  router.delete('/me/saved-opportunities/:id', requireAuth, async (req, res) => {
    await saved.remove(req.actor.userId!, listingId(req.params.id));
    noContent(res);
  });
  router.get('/me/preferences/opportunities', requireAuth, async (req, res) => {
    ok(res, { includeUnverified: await saved.includeUnverified(req.actor.userId!) });
  });
  router.put(
    '/me/preferences/opportunities',
    requireAuth,
    validate({ body: opportunityPreferencesSchema }),
    async (req, res) => {
      const { includeUnverified } = req.valid.body as z.output<typeof opportunityPreferencesSchema>;
      await saved.setIncludeUnverified(req.actor.userId!, includeUnverified);
      ok(res, { includeUnverified });
    },
  );
  return router;
}
