import type { RequestHandler } from 'express';

import type { ActivityService } from '../application/activity.service.js';

// Records a signed-in member's activity for the day (PP1.1-S09, ADM-02) once the response has
// been sent, so it never adds latency. Visitors and health checks are skipped. A failure is
// logged with the error's name only (no personal data) and never affects the request; the log
// call itself is guarded, so nothing can escape as an unhandled rejection.
export function activityMiddleware(
  activity: Pick<ActivityService, 'record'>,
  logger: { warn(obj: Record<string, unknown>, msg: string): void },
): RequestHandler {
  return (req, res, next) => {
    const userId = req.actor?.userId;
    if (userId && !req.path.startsWith('/health')) {
      res.on('finish', () => {
        activity.record(userId).catch((error: unknown) => {
          try {
            const errorName = error instanceof Error ? error.name : typeof error;
            logger.warn({ errorName }, 'daily activity not recorded');
          } catch {
            // logging must never break the process
          }
        });
      });
    }
    next();
  };
}
