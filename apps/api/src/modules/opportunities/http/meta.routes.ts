import { Router } from 'express';

import { ok } from '../../../shared/http/respond.js';
import type { OpportunityMetaService } from '../application/meta.service.js';

// Preview and sitemap routes (PP1.10-S05b; D-422, A-7, D-430), for the web edge and crawlers.
// `meta` always answers 200 (the generic body for anything without a preview) and is never
// indexed itself. The sitemap is built on request and may be cached for an hour; the web relay
// serves it at /sitemap-opportunities.xml until it moves to R2.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function metaRoutes(meta: OpportunityMetaService): Router {
  const router = Router();
  router.get('/opportunities/:id/meta', async (req, res) => {
    const id = String(req.params.id);
    res.setHeader('X-Robots-Tag', 'noindex');
    res.setHeader('Cache-Control', 'no-store');
    ok(res, UUID.test(id) ? await meta.get(id.toLowerCase()) : { preview: 'none' });
  });
  router.get('/sitemaps/opportunities.xml', async (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(await meta.sitemap());
  });
  return router;
}
