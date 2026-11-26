import {
  CASE_STATUSES,
  MODERATION_QUEUES,
  caseActionSchema,
  cursorQuerySchema,
  type CaseActionInput,
  type ModerationQueue,
} from '@ayoungvest/shared';
import { Router, type Request } from 'express';
import { z } from 'zod';

import { NotFoundError, ValidationError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created, ok, page } from '../../../shared/http/respond.js';
import type { CaseQueryService } from '../application/case-query.service.js';
import type { ModerationService } from '../application/moderation.service.js';

// The case routes (PP1.11-S04a; TRS-04): curators, moderators and admins only (members → 403);
// the queue and hierarchy checks are the services'. The queue is ordered by urgency, not by time, so
// its cursor is a position (S04b).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const caseId = (req: Request) => {
  const id = String(req.params.id);
  if (!UUID.test(id)) throw new NotFoundError();
  return id.toLowerCase();
};

const listQuery = cursorQuerySchema.extend({
  queue: z.enum(MODERATION_QUEUES).optional(),
  status: z.enum(CASE_STATUSES).default('open'),
});
const offsetOf = (cursor: string | undefined) => {
  if (!cursor) return 0;
  const n = Number(Buffer.from(cursor, 'base64url').toString('utf8'));
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new ValidationError({ 'query.cursor': ['Invalid cursor'] });
  }
  return n;
};

export function moderationRoutes(deps: {
  moderation: ModerationService;
  cases: CaseQueryService;
}): Router {
  const router = Router();
  const staff = [requireAuth, requireRole('curator', 'moderator', 'admin')];
  const viewer = (req: Request) => ({ ...req.actor, userId: req.actor.userId! });

  router.get('/moderation/cases', ...staff, validate({ query: listQuery }), async (req, res) => {
    const { cursor, limit, ...filter } = req.valid.query as z.infer<typeof listQuery>;
    const offset = offsetOf(cursor);
    const rows = await deps.cases.list(
      viewer(req),
      filter as { queue?: ModerationQueue; status: 'open' | 'resolved' },
      offset,
      limit + 1,
    );
    const next =
      rows.length > limit ? Buffer.from(String(offset + limit)).toString('base64url') : null;
    page(res, rows.slice(0, limit), next);
  });

  router.get('/moderation/cases/:id', ...staff, async (req, res) => {
    ok(res, await deps.cases.get(viewer(req), caseId(req)));
  });

  router.post(
    '/moderation/cases/:id/actions',
    ...staff,
    validate({ body: caseActionSchema }),
    async (req, res) => {
      const input = req.valid.body as CaseActionInput;
      created(res, await deps.moderation.act(viewer(req), caseId(req), input));
    },
  );

  // An account action without a case (S05a): warn, suspend, ban or unsuspend.
  router.post(
    '/moderation/users/:id/actions',
    ...staff,
    validate({ body: caseActionSchema }),
    async (req, res) => {
      const input = req.valid.body as CaseActionInput;
      created(res, await deps.moderation.actOnUser(viewer(req), caseId(req), input));
    },
  );
  return router;
}
