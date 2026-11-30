import {
  privacySettingsSchema,
  type ConsentDto,
  processingRestrictionSchema,
  type PrivacySettingsInput,
} from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { noContent, ok } from '../../../shared/http/respond.js';
import type { ProcessingRestrictionService } from '../application/restriction.service.js';

// The privacy switches (members) and the processing restriction (admins, with the password
// re-entered, D-547) (PP1.12-S05b).

const userParams = z.object({ id: z.string().min(1).max(64) });

export function restrictionRoutes(deps: {
  restrictions: ProcessingRestrictionService;
  recentAuth: RequestHandler;
  consents: (userId: string) => Promise<ConsentDto[]>;
}): Router {
  const router = Router();
  router.get('/me/privacy', requireAuth, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    ok(res, await deps.restrictions.settings(req.actor.userId!));
  });
  // The person's consents with their dates (S07a).
  router.get('/me/consents', requireAuth, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    ok(res, await deps.consents(req.actor.userId!));
  });
  router.patch(
    '/me/privacy',
    requireAuth,
    validate({ body: privacySettingsSchema }),
    async (req, res) => {
      const change = req.valid.body as PrivacySettingsInput;
      ok(res, await deps.restrictions.updateSettings(req.actor.userId!, change));
    },
  );

  const admin = [requireAuth, requireRole('admin'), deps.recentAuth];
  router.get(
    '/admin/users/:id/processing-restriction',
    requireAuth,
    requireRole('admin'),
    validate({ params: userParams }),
    async (req, res) => {
      const { id } = req.valid.params as z.infer<typeof userParams>;
      res.set('Cache-Control', 'no-store');
      ok(res, await deps.restrictions.status(id));
    },
  );
  router.put(
    '/admin/users/:id/processing-restriction',
    ...admin,
    validate({ params: userParams, body: processingRestrictionSchema }),
    async (req, res) => {
      const { id } = req.valid.params as z.infer<typeof userParams>;
      const { reason } = req.valid.body as z.infer<typeof processingRestrictionSchema>;
      await deps.restrictions.apply(req.actor, id, reason);
      noContent(res);
    },
  );
  router.delete(
    '/admin/users/:id/processing-restriction',
    ...admin,
    validate({ params: userParams }),
    async (req, res) => {
      const { id } = req.valid.params as z.infer<typeof userParams>;
      await deps.restrictions.lift(req.actor, id);
      noContent(res);
    },
  );
  return router;
}
