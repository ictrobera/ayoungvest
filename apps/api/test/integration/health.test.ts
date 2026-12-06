import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config/env.js';
import { buildContainer, type Container } from '../../src/container.js';
import { buildTestApp } from '../helpers/app.js';

const containers: Container[] = [];
afterAll(async () => {
  for (const container of containers) await container.lifecycle.shutdown();
});

describe('GET /api/v1/health (real PostgreSQL)', () => {
  it('returns 200 with db ok and the version', async () => {
    const { app, container } = buildTestApp();
    containers.push(container);

    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: {
        status: 'ok',
        version: container.config.APP_VERSION,
        checks: { db: 'ok' },
      },
    });
  });

  it('returns 503 with db down and no connection details when the database is unreachable', async () => {
    // Nothing listens on port 1 (PP1.14-H2: Redis is gone; the database is the one dependency).
    const config = { ...loadConfig(), DATABASE_URL: 'postgresql://x:y@127.0.0.1:1/none' };
    const container = buildContainer(config);
    containers.push(container);

    const started = Date.now();
    const res = await request(createApp(container)).get('/api/v1/health');

    expect(Date.now() - started).toBeLessThan(2_000);
    expect(res.status).toBe(503);
    expect(res.body.data).toMatchObject({
      status: 'degraded',
      checks: { db: 'down' },
    });
    expect(JSON.stringify(res.body)).not.toMatch(/127\.0\.0\.1|ECONNREFUSED|postgres/i);
  });

  it('GET /api/v1/health/live returns 200 without checking dependencies', async () => {
    const config = { ...loadConfig(), DATABASE_URL: 'postgresql://x:y@127.0.0.1:1/none' };
    const container = buildContainer(config);
    containers.push(container);

    const res = await request(createApp(container)).get('/api/v1/health/live');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { status: 'ok' } });
  });
});
