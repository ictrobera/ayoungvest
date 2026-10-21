import { limits } from '@ayoungvest/shared';
import express, { type Express } from 'express';

import type { Container } from './container.js';
import { errorHandler } from './shared/http/middleware/error-handler.js';
import { httpLogger } from './shared/http/middleware/http-logger.js';
import { notFound } from './shared/http/middleware/not-found.js';
import { requestId } from './shared/http/middleware/request-id.js';

// Receives the composition root (PM0.2-S01); later slices add middleware and routes from it.
export function createApp(container: Container): Express {
  const app = express();

  app.use(requestId());
  app.use(httpLogger(container.logger));
  // Body parsing runs before routing so malformed or oversized JSON gets 400/413 (PM0.2-S03).
  app.use(express.json({ limit: limits.http.jsonBodyLimitBytes }));

  // Inline health route until PM0.2-S07 adds the health module with dependency status.
  app.get('/api/v1/health', (_req, res) => {
    res.json({ data: { status: 'ok' } });
  });

  // Must stay last: JSON 404 for unknown routes, then the §2.1 error envelope.
  app.use(notFound());
  app.use(errorHandler({ logger: container.logger, errorReporter: container.errorReporter }));

  return app;
}
