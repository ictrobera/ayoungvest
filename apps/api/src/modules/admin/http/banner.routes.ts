import {
  bannerIdParamsSchema,
  bannerQuerySchema,
  type BannerLanguage,
  type RuntimeLimit,
} from '@ayoungvest/shared';
import { Router } from 'express';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { noContent, ok } from '../../../shared/http/respond.js';
import type { BannerService } from '../application/banner.service.js';

// The announcement banner (PP1.13-S03b; D-559, D-576): public read, dismissal for signed-in
// members (CSRF checked for every mutation), and the admins' read-only runtime limits (A-7).
export function bannerRoutes(deps: {
  banner: Pick<BannerService, 'current' | 'dismiss'>;
  runtimeLimits: () => RuntimeLimit[];
}): Router {
  const router = Router();

  router.get('/banner', validate({ query: bannerQuerySchema }), async (req, res) => {
    const { lang } = req.valid.query as { lang: BannerLanguage };
    // The answer depends on who is signed in and what they dismissed.
    res.set('Cache-Control', 'private, no-store');
    ok(res, await deps.banner.current(req.actor, lang));
  });

  router.post(
    '/me/banner-dismissals/:bannerId',
    requireAuth,
    validate({ params: bannerIdParamsSchema }),
    async (req, res) => {
      const { bannerId } = req.valid.params as { bannerId: string };
      await deps.banner.dismiss({ ...req.actor, userId: req.actor.userId! }, bannerId);
      noContent(res);
    },
  );

  router.get('/admin/runtime-limits', requireAuth, requireRole('admin'), (_req, res) => {
    ok(res, deps.runtimeLimits());
  });

  return router;
}
