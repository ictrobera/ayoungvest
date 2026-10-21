import express, { type Express } from 'express';

import type { Container } from './container.js';
import { httpLogger } from './shared/http/middleware/http-logger.js';
import { requestId } from './shared/http/middleware/request-id.js';

// Receives the composition root (PM0.2-S01); later slices add middleware and routes from it.
export function createApp(container: Container): Express {
  const app = express();

  app.use(requestId());
  app.use(httpLogger(container.logger));

  // Inline health route until PM0.2-S07 adds the health module with dependency status.
  app.get('/api/v1/health', (_req, res) => {
    res.json({ data: { status: 'ok' } });
  });

  return app;
}
