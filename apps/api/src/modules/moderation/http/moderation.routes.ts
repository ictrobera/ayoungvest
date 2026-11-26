import { caseActionSchema, type CaseActionInput } from '@ayoungvest/shared';
import { Router, type Request } from 'express';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created } from '../../../shared/http/respond.js';
import type { ModerationService } from '../application/moderation.service.js';

// The case routes (PP1.11-S04a; TRS-04): curators, moderators and admins only (members → 403);
// the queue and hierarchy checks are the service's. The queue and case view come in S04b.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const caseId = (req: Request) => {
  const id = String(req.params.id);
  if (!UUID.test(id)) throw new NotFoundError();
  return id.toLowerCase();
};

export function moderationRoutes(deps: { moderation: ModerationService }): Router {
  const router = Router();
  router.post(
    '/moderation/cases/:id/actions',
    requireAuth,
    requireRole('curator', 'moderator', 'admin'),
    validate({ body: caseActionSchema }),
    async (req, res) => {
      const actor = { ...req.actor, userId: req.actor.userId! };
      created(
        res,
        await deps.moderation.act(actor, caseId(req), req.valid.body as CaseActionInput),
      );
    },
  );
  return router;
}
