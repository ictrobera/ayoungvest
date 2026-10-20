import express, { type Express } from 'express';

// M0.2 evolves this to createApp(container) with middleware and the error envelope.
export function createApp(): Express {
  const app = express();

  app.get('/api/v1/health', (_req, res) => {
    res.json({ data: { status: 'ok' } });
  });

  return app;
}
