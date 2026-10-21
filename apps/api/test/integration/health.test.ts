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

describe('GET /api/v1/health (real PostgreSQL and Redis)', () => {
  it('returns 200 with db and redis ok and the version', async () => {
    const { app, container } = buildTestApp();
    containers.push(container);

    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: {
        status: 'ok',
        version: container.config.APP_VERSION,
        checks: { db: 'ok', redis: 'ok' },
      },
    });
  });

  it('returns 503 with redis down and no connection details when Redis is unreachable', async () => {
    const config = { ...loadConfig(), REDIS_URL: 'redis://127.0.0.1:6390' };
    const container = buildContainer(config);
    containers.push(container);

    const started = Date.now();
    const res = await request(createApp(container)).get('/api/v1/health');

    expect(Date.now() - started).toBeLessThan(2_000);
    expect(res.status).toBe(503);
    expect(res.body.data).toMatchObject({
      status: 'degraded',
      checks: { db: 'ok', redis: 'down' },
    });
    expect(JSON.stringify(res.body)).not.toMatch(/6390|127\.0\.0\.1|ECONNREFUSED|postgres/i);
  });

  it('GET /api/v1/health/live returns 200 without checking dependencies', async () => {
    const config = { ...loadConfig(), REDIS_URL: 'redis://127.0.0.1:6390' };
    const container = buildContainer(config);
    containers.push(container);

    const res = await request(createApp(container)).get('/api/v1/health/live');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { status: 'ok' } });
  });
});
