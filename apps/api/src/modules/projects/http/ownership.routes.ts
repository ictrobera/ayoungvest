import { ownershipOfferSchema } from '@ayoungvest/shared';
import { Router } from 'express';
import type { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRecentAuth } from '../../../shared/http/middleware/require-recent-auth.js';
import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created, noContent, ok } from '../../../shared/http/respond.js';
import type { OwnershipService } from '../application/ownership.service.js';

// Ownership offer routes (PP1.7-S06, D-c, A-7): offering and accepting both need the password
// re-entered within the last few minutes (SEC-03).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (raw: unknown, code: string) => {
  const id = String(raw);
  if (!UUID.test(id)) throw new NotFoundError(code);
  return id.toLowerCase();
};
const project = (raw: unknown) => uuid(raw, 'PROJECT_NOT_FOUND');
const offer = (raw: unknown) => uuid(raw, 'OFFER_NOT_FOUND');

export function ownershipRoutes(deps: {
  ownership: OwnershipService;
  clock: { now(): Date };
  publicUrl: (key: string) => string;
}): Router {
  const router = Router();
  const { ownership, publicUrl } = deps;
  const recent = requireRecentAuth(deps.clock);

  router.post(
    '/projects/:id/ownership-offers',
    socialAction,
    recent,
    validate({ body: ownershipOfferSchema }),
    async (req, res) => {
      const { toUserId } = req.valid.body as z.output<typeof ownershipOfferSchema>;
      created(res, await ownership.offer(req.actor, project(req.params.id), toUserId));
    },
  );
  router.get('/projects/:id/ownership-offer', requireAuth, async (req, res) => {
    ok(res, await ownership.current(req.actor, project(req.params.id), publicUrl));
  });
  router.delete('/projects/:id/ownership-offers/:oid', socialAction, async (req, res) => {
    await ownership.cancel(req.actor, project(req.params.id), offer(req.params.oid));
    noContent(res);
  });
  router.get('/me/ownership-offers', requireAuth, async (req, res) => {
    ok(res, await ownership.mine(req.actor, publicUrl));
  });
  router.post('/ownership-offers/:oid/accept', socialAction, recent, async (req, res) => {
    ok(res, await ownership.accept(req.actor, offer(req.params.oid)));
  });
  router.post('/ownership-offers/:oid/decline', socialAction, async (req, res) => {
    await ownership.decline(req.actor, offer(req.params.oid));
    noContent(res);
  });
  return router;
}
