import {
  decideAppealSchema,
  type DecideAppealInput,
  type ModerationAppealDto,
} from '@ayoungvest/shared';
import { Router, type Request } from 'express';
import { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { ok } from '../../../shared/http/respond.js';
import type { AppealReviewService, AppealRow } from '../application/appeal-review.service.js';

// Reviewing appeals (PP1.11-S06b; D-491, D-493): moderators and admins see the open appeals they
// may decide (overdue first) or the decided ones; admins also the self-reviews.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const listQuery = z.object({ status: z.enum(['open', 'decided']).default('open') });

const dto = (row: AppealRow, now: Date): ModerationAppealDto => ({
  id: row.id,
  userId: row.userId,
  message: row.message,
  status: row.status,
  selfReview: row.selfReview,
  decidedBy: row.decidedBy,
  overdue: row.status === 'open' && row.reviewDueAt < now,
  reviewDueAt: row.reviewDueAt.toISOString(),
  createdAt: row.createdAt.toISOString(),
  decidedAt: row.decidedAt?.toISOString() ?? null,
  action: { ...row.action, createdAt: row.action.createdAt.toISOString() },
});

export function appealReviewRoutes(appeals: AppealReviewService): Router {
  const router = Router();
  const staff = [requireAuth, requireRole('moderator', 'admin')];
  const viewer = (req: Request) => ({ ...req.actor, userId: req.actor.userId! });

  router.get('/moderation/appeals', ...staff, validate({ query: listQuery }), async (req, res) => {
    const { status } = req.valid.query as z.infer<typeof listQuery>;
    const now = new Date();
    ok(
      res,
      (await appeals.list(viewer(req), status)).map((r) => dto(r, now)),
    );
  });
  router.post(
    '/moderation/appeals/:id/decide',
    ...staff,
    validate({ body: decideAppealSchema }),
    async (req, res) => {
      const id = String(req.params.id);
      if (!UUID.test(id)) throw new NotFoundError();
      const input = req.valid.body as DecideAppealInput;
      ok(res, await appeals.decide(viewer(req), id.toLowerCase(), input));
    },
  );
  router.get(
    '/admin/appeals/self-reviews',
    requireAuth,
    requireRole('admin'),
    async (_req, res) => {
      const now = new Date();
      ok(
        res,
        (await appeals.selfReviews()).map((r) => dto(r, now)),
      );
    },
  );
  return router;
}
