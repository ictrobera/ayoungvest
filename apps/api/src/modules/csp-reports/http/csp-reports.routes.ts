import express, { Router, type RequestHandler } from 'express';

import { noContent } from '../../../shared/http/respond.js';
import { violationsFrom, type Violation } from '../application/csp-reports.js';

// `POST /csp-reports` (PP1.14-S02, SEC-04, D-595 Q-4): browsers send the web's CSP violations here
// through the same-origin relay. Public, limited per IP, at most 16 KB, always 204. Each violation
// is one warn log line (not sent to Sentry: browser extensions cause noise). CSRF-exempt: it
// changes nothing and acts for no one.

export const CSP_REPORT_TYPES = ['application/csp-report', 'application/reports+json'];
const BODY_LIMIT = '16kb';

export function cspReportRoutes(deps: {
  limit: RequestHandler[];
  log: (violation: Violation) => void;
}): Router {
  const router = Router();
  router.post(
    '/csp-reports',
    ...deps.limit,
    // The app's JSON parser takes only application/json; reports come in their own types.
    express.json({ type: CSP_REPORT_TYPES, limit: BODY_LIMIT, inflate: false }),
    (req, res) => {
      for (const violation of violationsFrom(req.body)) deps.log(violation);
      noContent(res);
    },
  );
  return router;
}
