import express, { type Express } from 'express';

import type { Container } from './container.js';

// Receives the composition root (PM0.2-S01); later slices add middleware and routes from it.
export function createApp(_container: Container): Express {
  const app = express();

  // Inline health route until PM0.2-S07 adds the health module with dependency status.
  app.get('/api/v1/health', (_req, res) => {
    res.json({ data: { status: 'ok' } });
  });

  return app;
}
