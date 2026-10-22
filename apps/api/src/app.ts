import express, { type Express } from 'express';

import type { Container } from './container.js';
import { errorHandler } from './shared/http/middleware/error-handler.js';
import { httpLogger } from './shared/http/middleware/http-logger.js';
import { notFound } from './shared/http/middleware/not-found.js';
import { requestId } from './shared/http/middleware/request-id.js';
import { securityMiddleware } from './shared/http/security.js';

// Receives the composition root (PM0.2-S01); later slices add middleware and routes from it.
export function createApp(container: Container): Express {
  const app = express();
  app.disable('x-powered-by');
  // Proxy hops in front of the API, so req.ip is the client (PM0.2-S04; set per environment).
  app.set('trust proxy', container.config.TRUST_PROXY);

  app.use(requestId());
  app.use(httpLogger(container.logger));
  // helmet, CORS and the JSON body limit; body parsing runs before routing (400/413).
  app.use(securityMiddleware(container.config));

  // Inline health route until PM0.2-S07 adds the health module with dependency status.
  app.get('/api/v1/health', (_req, res) => {
    res.json({ data: { status: 'ok' } });
  });
  // Liveness for Render's health check (D-179); moves into the health module in PM0.2-S07.
  app.get('/api/v1/health/live', (_req, res) => {
    res.json({ data: { status: 'ok' } });
  });

  // Must stay last: JSON 404 for unknown routes, then the §2.1 error envelope.
  app.use(notFound());
  app.use(errorHandler({ logger: container.logger, errorReporter: container.errorReporter }));

  return app;
}
