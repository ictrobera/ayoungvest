import { Router } from 'express';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { ok } from '../../../shared/http/respond.js';
import type { RetentionReviewService } from '../application/retention-review.service.js';

// The monthly retention review for admins (PP1.12-S05d): the runs and the oldest records held.

export function reviewRoutes(deps: { review: RetentionReviewService }): Router {
  const router = Router();
  router.get('/admin/retention-review', requireAuth, requireRole('admin'), async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    ok(res, await deps.review.list());
  });
  return router;
}
