import { createReportSchema, type CreateReportInput } from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';

import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created } from '../../../shared/http/respond.js';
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
  return router;
}
