import type { Router } from 'express';

import type { Container } from '../../container.js';

import { cspReportRoutes } from './http/csp-reports.routes.js';

// CSP reports from the web (PP1.14-S02, D-595 Q-4): logged only. Read them in the API's logs by
// the message "csp violation" (docs/launch/security-automation.md).
export function register(container: Container, router: Router): void {
  const { logger } = container;
  router.use(
    cspReportRoutes({
      limit: container.rateLimit('cspReport'),
      log: (violation) => logger.warn({ csp: violation }, 'csp violation'),
    }),
  );
}
