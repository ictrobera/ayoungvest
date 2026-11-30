import {
  adminDataRequestsQuerySchema,
  dataRequestCreateSchema,
  decideDataRequestSchema,
  type DataRequestCreateInput,
  type DecideDataRequestInput,
} from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created, decodeCursor, encodeCursor, ok, page } from '../../../shared/http/respond.js';
import type { DataRequestService } from '../application/dsr.service.js';

// Data-subject requests (PP1.12-S05a; D-545): members ask (5 a day) and see their own; admins work
// through the queue and decide. Nothing here is cached.

const idParams = z.object({ id: z.string().min(1).max(64) });

export function dsrRoutes(deps: { requests: DataRequestService; limit: RequestHandler[] }): Router {
  const router = Router();
  router.use(['/me/data-requests', '/admin/data-requests'], (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/me/data-requests', requireAuth, async (req, res) => {
    ok(res, await deps.requests.mine(req.actor.userId!));
  });
  router.post(
    '/me/data-requests',
    requireAuth,
    ...deps.limit,
    validate({ body: dataRequestCreateSchema }),
    async (req, res) => {
      created(res, await deps.requests.create(req.actor, req.valid.body as DataRequestCreateInput));
    },
  );

  const admin = [requireAuth, requireRole('admin')];
  router.get(
    '/admin/data-requests',
    ...admin,
    validate({ query: adminDataRequestsQuerySchema }),
    async (req, res) => {
      const q = req.valid.query as z.infer<typeof adminDataRequestsQuerySchema>;
      const after = q.cursor ? decodeCursor(q.cursor) : null;
      const result = await deps.requests.queue({
        ...(q.status ? { status: q.status } : {}),
        overdue: q.overdue === 'true',
        after: after ? { dueAt: after.createdAt, id: after.id } : null,
        limit: q.limit,
      });
      page(
        res,
        result.items,
        result.next ? encodeCursor({ createdAt: result.next.dueAt, id: result.next.id }) : null,
      );
    },
  );
  router.patch(
    '/admin/data-requests/:id',
    ...admin,
    validate({ params: idParams, body: decideDataRequestSchema }),
    async (req, res) => {
      const { id } = req.valid.params as z.infer<typeof idParams>;
      ok(res, await deps.requests.decide(req.actor, id, req.valid.body as DecideDataRequestInput));
    },
  );
  return router;
}
