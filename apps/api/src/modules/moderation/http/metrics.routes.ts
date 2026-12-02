import { moderationMetricsQuerySchema, type ModerationMetricsQuery } from '@ayoungvest/shared';
import { Router } from 'express';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { ok } from '../../../shared/http/respond.js';
import type { ModerationMetricsService } from '../application/moderation-metrics.service.js';

// Moderation metrics (PP1.13-S02c; ADM-02; D-572): moderators and admins, each for their queues.
export function moderationMetricsRoutes(metrics: Pick<ModerationMetricsService, 'query'>): Router {
  const router = Router();
  router.get(
    '/moderation/metrics',
    requireAuth,
    requireRole('moderator', 'admin'),
    validate({ query: moderationMetricsQuerySchema }),
    async (req, res) => {
      const viewer = { ...req.actor, userId: req.actor.userId! };
      ok(res, await metrics.query(viewer, req.valid.query as ModerationMetricsQuery));
    },
  );
  return router;
}
