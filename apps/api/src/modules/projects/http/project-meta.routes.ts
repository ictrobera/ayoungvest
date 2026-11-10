import { Router } from 'express';

import { ok } from '../../../shared/http/respond.js';
import type { ProjectMetaService } from '../application/project-meta.service.js';

// Public preview routes (PP1.6-S08, SI-03, D-305 A-10), for the web edge middleware and scrapers.
// `meta` always answers 200 (the generic body for anything not previewable). `og-image` is the
// stable link used in the tags: it redirects to a fresh 10-minute cover link or the default image.
// Neither is indexed itself.
export function projectMetaRoutes(meta: ProjectMetaService): Router {
  const router = Router();
  router.get('/projects/:id/meta', async (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex');
    ok(res, await meta.get(String(req.params.id)));
  });
  router.get('/projects/:id/og-image', async (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex');
    // Shorter than the signed link's 10 minutes, so a cached redirect never points to an expired one.
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.redirect(302, await meta.imageTarget(String(req.params.id)));
  });
  return router;
}
