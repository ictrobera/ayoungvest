import type { ProfileMeta } from '@ayoungvest/shared';
import { Router } from 'express';

import { ok } from '../../../shared/http/respond.js';
import type { ProfileMetaService } from '../application/meta.service.js';

// GET /profiles/:userId/meta (PP1.3-S07, PRF-06): public, for the web edge middleware's link
// previews. Always 200; non-public profiles get the same generic body. Never indexed itself.
export function metaRoutes(meta: ProfileMetaService): Router {
  const router = Router();
  router.get('/profiles/:userId/meta', async (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex');
    const body: ProfileMeta = await meta.get(String(req.params.userId));
    ok(res, body);
  });
  return router;
}
