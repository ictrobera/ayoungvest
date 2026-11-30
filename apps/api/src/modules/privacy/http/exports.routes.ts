import { Router, type RequestHandler } from 'express';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { ok } from '../../../shared/http/respond.js';
import type { DataExportService } from '../application/data-export.service.js';

// Data exports (PP1.12-S04a; PRF-09): asking needs the password re-entered within 10 minutes; the
// list and the download need the owner's session; the download answers with a redirect to a
// 5-minute signed link. Nothing here is cached.

export function exportRoutes(deps: {
  exports: DataExportService;
  recentAuth: RequestHandler;
}): Router {
  const router = Router();
  router.use('/me/data-exports', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/me/data-exports', requireAuth, async (req, res) => {
    ok(res, await deps.exports.list(req.actor.userId!));
  });
  router.post('/me/data-exports', requireAuth, deps.recentAuth, async (req, res) => {
    res.status(202).json({ data: await deps.exports.request(req.actor.userId!) });
  });
  router.get('/me/data-exports/:id/download', requireAuth, async (req, res) => {
    res.redirect(302, await deps.exports.downloadUrl(req.actor.userId!, String(req.params.id)));
  });
  return router;
}
