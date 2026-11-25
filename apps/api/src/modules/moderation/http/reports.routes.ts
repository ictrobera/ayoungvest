import {
  createReportSchema,
  cursorQuerySchema,
  type CreateReportInput,
  type MyReportDto,
} from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created, decodeCursor, encodeCursor, page } from '../../../shared/http/respond.js';
import type { ReportService } from '../application/report.service.js';

// POST /reports (PP1.11-S03a; TRS-01): signed in with a confirmed email, at most 5 a minute
// (D-470). The answer carries only the report's id, never the case.
export function reportRoutes(deps: { reports: ReportService; limit: RequestHandler[] }): Router {
  const router = Router();
  router.post(
    '/reports',
    socialAction,
    ...deps.limit,
    validate({ body: createReportSchema }),
    async (req, res) => {
      const input = req.valid.body as CreateReportInput;
      const { reportId } = await deps.reports.report(
        { ...req.actor, userId: req.actor.userId! },
        input,
      );
      created(res, { id: reportId });
    },
  );
  // My reports (PP1.11-S03b, D-473).
  router.get(
    '/me/reports',
    requireAuth,
    validate({ query: cursorQuerySchema }),
    async (req, res) => {
      const { cursor, limit } = req.valid.query as { cursor?: string; limit: number };
      const rows = await deps.reports.mine(
        { ...req.actor, userId: req.actor.userId! },
        { after: cursor ? decodeCursor(cursor) : null, limit: limit + 1 },
      );
      const items: MyReportDto[] = rows.slice(0, limit).map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      }));
      const last = rows.length > limit ? rows[limit - 1] : undefined;
      page(res, items, last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null);
    },
  );
  return router;
}
