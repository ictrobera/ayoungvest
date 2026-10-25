import { Router, type RequestHandler } from 'express';

import type { HealthService } from '../application/health.service.js';

// GET /health: dependency report, 200 or 503 with the same `data` shape so monitors can parse
// both. GET /health/live: liveness for Render, no dependency checks (D-179).
export function healthRoutes(
  health: Pick<HealthService, 'check'>,
  limit: RequestHandler[] = [],
): Router {
  const router = Router();
  // Rate-limited (D-187); /health/live never is, since it's Render's health check.
  router.get('/health', ...limit, async (_req, res) => {
    const report = await health.check();
    res.status(report.status === 'ok' ? 200 : 503).json({ data: report });
  });
  router.get('/health/live', (_req, res) => {
    res.json({ data: { status: 'ok' } });
  });
  return router;
}
