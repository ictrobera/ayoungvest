import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { buildContainer } from './container.js';

const testContainer = () =>
  buildContainer(
    loadConfig({
      APP_ENV: 'test',
      LOG_LEVEL: 'silent',
      DATABASE_URL: 'postgresql://ayoungvest:ayoungvest@localhost:5432/ayoungvest_test',
      DATABASE_URL_TEST: 'postgresql://ayoungvest:ayoungvest@localhost:5432/ayoungvest_test',
      REDIS_URL: 'redis://localhost:6379',
      S3_ENDPOINT: 'http://localhost:9000',
      S3_REGION: 'us-east-1',
      S3_ACCESS_KEY_ID: 'ayoungvest-local',
      S3_SECRET_ACCESS_KEY: 'ayoungvest-local-secret',
      S3_BUCKET_PUBLIC: 'av-public',
      S3_BUCKET_PRIVATE: 'av-private',
      S3_FORCE_PATH_STYLE: 'true',
      MAIL_PROVIDER: 'smtp',
      MAIL_SMTP_HOST: 'localhost',
      MAIL_SMTP_PORT: '1025',
      MAIL_FROM: 'AyoungVest <no-reply@localhost>',
      APP_ORIGIN: 'http://localhost:5173',
      API_ORIGIN: 'http://localhost:3000',
      PORT: '3000',
      SESSION_SECRET: 'change-me',
      SESSION_COOKIE_NAME: 'av_sid',
    }),
  );

describe('createApp', () => {
  it('GET /api/v1/health returns the ok envelope', async () => {
    const res = await request(createApp(testContainer())).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body).toEqual({ data: { status: 'ok' } });
  });

  it('GET an unknown /api/v1 path returns 404 (JSON envelope comes in M0.2)', async () => {
    const res = await request(createApp(testContainer())).get('/api/v1/unknown');

    expect(res.status).toBe(404);
  });

  it('echoes or generates X-Request-Id', async () => {
    const echoed = await request(createApp(testContainer()))
      .get('/api/v1/health')
      .set('X-Request-Id', 'abc-123');
    expect(echoed.headers['x-request-id']).toBe('abc-123');
    const generated = await request(createApp(testContainer())).get('/api/v1/health');
    expect(generated.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('POST /api/v1/health returns 404 (only GET exists)', async () => {
    const res = await request(createApp(testContainer())).post('/api/v1/health');

    expect(res.status).toBe(404);
  });
});
