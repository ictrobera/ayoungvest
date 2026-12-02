import { adminMetricsQuerySchema, type AdminMetricsQuery } from '@ayoungvest/shared';
import { Router } from 'express';

import type { Actor } from '../../../shared/application/actor.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { ok } from '../../../shared/http/respond.js';
import { metricsCsv, type MetricsQueryService } from '../application/metrics.query.js';

// Admin metrics (PP1.13-S02b; ADM-02, TRS-06; D-570): the series as JSON, and the same aggregates
// as CSV, whose download is audit-logged with its parameters. Admins only.
export function adminMetricsRoutes(deps: {
  metrics: Pick<MetricsQueryService, 'query'>;
  recordExport: (actor: Actor, query: AdminMetricsQuery) => Promise<void>;
}): Router {
  const router = Router();
  const admin = [requireAuth, requireRole('admin')];

  router.get(
    '/admin/metrics',
    ...admin,
    validate({ query: adminMetricsQuerySchema }),
    async (req, res) => {
      ok(res, await deps.metrics.query(req.valid.query as AdminMetricsQuery));
    },
  );

  router.get(
    '/admin/metrics/export.csv',
    ...admin,
    validate({ query: adminMetricsQuerySchema }),
    async (req, res) => {
      const query = req.valid.query as AdminMetricsQuery;
      const result = await deps.metrics.query(query);
      await deps.recordExport(req.actor, query);
      res
        .type('text/csv; charset=utf-8')
        .attachment(`ayoungvest-metrics-${result.from}-to-${result.to}.csv`)
        .send(metricsCsv(result));
    },
  );

  return router;
}
