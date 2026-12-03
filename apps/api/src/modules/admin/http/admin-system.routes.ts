import type { SystemStatus, SystemTestErrorResponse } from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';

import type { Actor } from '../../../shared/application/actor.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { ok } from '../../../shared/http/respond.js';

// GET /admin/system/status (PP1.2-S04, moved from S03 by D-254; D-180, D-253): admins only; the dead-letter count the
// console shows as a warning when above 0. Read-only; requeuing is the CLI (D-252).
// POST /admin/system/test-error (PP1.14-S00b, D-592): sends one test error to error tracking, so
// the D-172 check can be done on production (Render's free plan has no shell). Audited.
export function adminSystemRoutes(deps: {
  status: () => Promise<SystemStatus>;
  sendTestError: (actor: Actor, requestId: string) => Promise<SystemTestErrorResponse>;
  limit: RequestHandler[];
}): Router {
  const router = Router();
  router.get('/admin/system/status', requireAuth, requireRole('admin'), async (_req, res) => {
    ok(res, await deps.status());
  });
  router.post(
    '/admin/system/test-error',
    requireAuth,
    requireRole('admin'),
    ...deps.limit,
    async (req, res) => {
      ok(res, await deps.sendTestError(req.actor, String(req.id))); // always a string (request-id.ts)
    },
  );
  return router;
}
