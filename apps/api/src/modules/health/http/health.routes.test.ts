import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import type { HealthReport } from '../application/health.service.js';

import { healthRoutes } from './health.routes.js';

const appWith = (report: HealthReport) => {
  const app = express();
  app.use(healthRoutes({ check: async () => report }));
  return app;
};

describe('health routes', () => {
  it('maps ok to 200 with the report in data', async () => {
    const report: HealthReport = {
      status: 'ok',
      version: 'v1',
      checks: { db: 'ok', storage: 'ok' },
    };
    const res = await request(appWith(report)).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: report });
  });

  it('maps degraded to 503 with the same data shape', async () => {
    const report: HealthReport = {
      status: 'degraded',
      version: 'v1',
      checks: { db: 'ok', storage: 'down' },
    };
    const res = await request(appWith(report)).get('/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ data: report });
  });

  it('answers liveness with 200 without running any check', async () => {
    const app = express();
    app.use(
      healthRoutes({
        check: () => Promise.reject(new Error('must not be called')),
      }),
    );
    const res = await request(app).get('/health/live');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { status: 'ok' } });
  });
});
