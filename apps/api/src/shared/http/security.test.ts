import { gzipSync } from 'node:zlib';

import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../../app.js';
import { loadConfig } from '../../config/env.js';
import { buildContainer } from '../../container.js';

const config = (extra: Record<string, string> = {}) =>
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
    S3_PUBLIC_BASE_URL: 'http://localhost:9000/av-public',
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
    RATE_LIMIT_PEPPER: 'change-me-rate-limit-pepper',
    IP_HASH_SALT: 'change-me-ip-hash-salt',
    PSEUDONYM_SECRET: 'change-me-pseudonym-secret',
    ...extra,
  });

const appWith = (extra: Record<string, string> = {}) => {
  const app = createApp(buildContainer(config(extra)));
  // Test-only routes, placed before notFound (last three handlers: json, notFound, errorHandler).
  app.get('/api/v1/test-ip', (req, res) => res.json({ ip: req.ip }));
  app.post('/api/v1/test-echo', (req, res) => res.json({ size: JSON.stringify(req.body).length }));
  const stack = (app as unknown as { router: { stack: unknown[] } }).router.stack;
  const added = stack.splice(stack.length - 2, 2);
  stack.splice(stack.length - 2, 0, ...added);
  return app;
};

describe('security headers', () => {
  it('sets HSTS, the API CSP and nosniff, and hides X-Powered-By', async () => {
    const res = await request(appWith()).get('/api/v1/health/live');
    expect(res.headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
    expect(res.headers['content-security-policy']).toBe(
      "default-src 'none';frame-ancestors 'none'",
    );
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('CORS', () => {
  it('allows APP_ORIGIN with credentials and the CSRF header', async () => {
    const res = await request(appWith())
      .options('/api/v1/health/live')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,x-csrf-token');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(res.headers['access-control-allow-headers']).toMatch(/X-CSRF-Token/i);
  });

  it('exposes X-Request-Id and Retry-After to the browser', async () => {
    const res = await request(appWith())
      .get('/api/v1/health/live')
      .set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-expose-headers']).toMatch(/X-Request-Id/);
    expect(res.headers['access-control-expose-headers']).toMatch(/Retry-After/);
  });

  it('gives other origins no Access-Control-Allow-Origin', async () => {
    const res = await request(appWith())
      .options('/api/v1/health/live')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('does not block requests without an Origin header', async () => {
    expect((await request(appWith()).get('/api/v1/health/live')).status).toBe(200);
  });
});

describe('JSON body limit', () => {
  it('accepts a 99 kb body and rejects 100 kb + 1 byte with 413', async () => {
    const app = appWith();
    const body = (size: number) => JSON.stringify({ t: 'x'.repeat(size - 8) });
    const ok = await request(app)
      .post('/api/v1/test-echo')
      .set('Content-Type', 'application/json')
      .send(body(99 * 1024));
    expect(ok.status).toBe(200);
    const tooBig = await request(app)
      .post('/api/v1/test-echo')
      .set('Content-Type', 'application/json')
      .send(body(100 * 1024 + 1));
    expect(tooBig.status).toBe(413);
    expect(tooBig.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('compressed request bodies (D-183)', () => {
  it('refuses a gzip-compressed JSON body with 415 UNSUPPORTED_TYPE without inflating it', async () => {
    const res = await request(appWith())
      .post('/api/v1/test-echo')
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'gzip')
      .send(gzipSync(JSON.stringify({ a: 1 })));
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_TYPE');
  });

  it('still accepts an uncompressed JSON body', async () => {
    const res = await request(appWith())
      .post('/api/v1/test-echo')
      .set('Content-Type', 'application/json')
      .send({ a: 1 });
    expect(res.status).toBe(200);
  });
});

describe('trust proxy', () => {
  it('ignores X-Forwarded-For with TRUST_PROXY=0 and uses it with TRUST_PROXY=1', async () => {
    const direct = await request(appWith({ TRUST_PROXY: '0' }))
      .get('/api/v1/test-ip')
      .set('X-Forwarded-For', '1.2.3.4');
    expect(direct.body.ip).not.toBe('1.2.3.4');
    const proxied = await request(appWith({ TRUST_PROXY: '1' }))
      .get('/api/v1/test-ip')
      .set('X-Forwarded-For', '1.2.3.4');
    expect(proxied.body.ip).toBe('1.2.3.4');
  });
});
