import type { SystemStatus } from '@ayoungvest/shared';
import { Router } from 'express';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { ok } from '../../../shared/http/respond.js';

// GET /admin/system/status (PP1.2-S04, moved from S03 by D-254; D-180, D-253): admins only; the dead-letter count the
// console shows as a warning when above 0. Read-only; requeuing is the CLI (D-252).
export function adminSystemRoutes(status: () => Promise<SystemStatus>): Router {
  const router = Router();
  router.get('/admin/system/status', requireAuth, requireRole('admin'), async (_req, res) => {
    ok(res, await status());
  });
  return router;
}
