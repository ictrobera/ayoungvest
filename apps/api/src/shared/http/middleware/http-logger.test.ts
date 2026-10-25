import { Writable } from 'node:stream';

import express, { Router } from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { httpLogger, LOGGED_HEADERS, shortenIp } from './http-logger.js';
import { requestId } from './request-id.js';

function setup(actorUserId?: string) {
  const lines: Record<string, unknown>[] = [];
  const destination = new Writable({
    write(chunk: Buffer, _enc, done) {
      for (const line of chunk.toString().split('\n').filter(Boolean)) lines.push(JSON.parse(line));
      done();
    },
  });
  const logger = pino(
    {
      level: 'debug',
      redact: { paths: ['req.headers.cookie', 'req.headers.authorization'], censor: '[Redacted]' },
    },
    destination,
  );
  const app = express()
    .use(requestId())
    .use((req, _res, next) => {
      if (actorUserId) Object.assign(req, { actor: { userId: actorUserId } });
      next();
    })
    .use(httpLogger(logger))
    .get('/ok', (_req, res) => res.json({ ok: true }))
    .get('/cookie', (_req, res) => res.cookie('av_sid', 'SetCookieSecretV4l').json({ ok: true }))
    .get('/boom', (_req, res) => res.status(500).json({ error: true }))
    .use(
      '/api/v1',
      Router()
        .get('/health', (_req, res) => res.json({ ok: true }))
        .get('/health/down', (_req, res) => res.status(503).json({ ok: false })),
    );
  return { app, lines };
}

describe('httpLogger', () => {
  it('logs reqId, method and path without cookie, authorization or query string', async () => {
    const { app, lines } = setup();
    const res = await request(app)
      .get('/ok?token=SuperSecretTok3n')
      .set('Cookie', 'av_sid=CookieSecretV4l')
      .set('Authorization', 'Bearer AuthSecretV4l');
    const line = lines.find((l) => l.msg === 'request completed');
    expect(line).toBeDefined();
    const text = JSON.stringify(lines);
    for (const secret of ['SuperSecretTok3n', 'CookieSecretV4l', 'AuthSecretV4l']) {
      expect(text).not.toContain(secret);
    }
    expect(line?.reqId).toBe(res.headers['x-request-id']);
    expect(line).toMatchObject({ req: { method: 'GET', url: '/ok' }, res: { statusCode: 200 } });
  });

  // Header allowlist (privacy incident D-191): only listed headers are logged, so a new header
  // can never leak by default. Each never-logged header has its own test.
  it.each([
    ['X-Forwarded-For', '198.51.100.77, 203.0.113.9'],
    ['X-Real-IP', '198.51.100.78'],
    ['CF-Connecting-IP', '198.51.100.79'],
    ['Forwarded', 'for=198.51.100.80;proto=https'],
    ['Cookie', 'av_sid=CookieSecretV4l'],
    ['Authorization', 'Bearer AuthSecretV4l'],
    ['X-Some-Future-Header', 'FutureSecretV4l'],
  ])('never logs the %s header', async (name, value) => {
    const { app, lines } = setup();
    await request(app).get('/ok').set(name, value);
    const text = JSON.stringify(lines);
    expect(text).not.toContain(value);
    expect(text.toLowerCase()).not.toContain(`"${name.toLowerCase()}"`);
  });

  it('never logs the Set-Cookie response header', async () => {
    const { app, lines } = setup();
    await request(app).get('/cookie');
    expect(JSON.stringify(lines)).not.toContain('SetCookieSecretV4l');
  });

  it('logs only allowlisted request headers', async () => {
    const { app, lines } = setup();
    await request(app).get('/ok').set('User-Agent', 'test-agent/1.0').set('Accept-Language', 'am');
    const line = lines.find((l) => l.msg === 'request completed') as { req: { headers: object } };
    expect(line.req.headers).toMatchObject({
      'user-agent': 'test-agent/1.0',
      'accept-language': 'am',
    });
    for (const name of Object.keys(line.req.headers)) {
      expect(LOGGED_HEADERS.has(name)).toBe(true);
    }
  });

  it('logs 5xx at error and 4xx at warn', async () => {
    const { app, lines } = setup();
    await request(app).get('/boom');
    await request(app).get('/missing');
    const levels = lines.filter((l) => l.res).map((l) => l.level);
    expect(levels).toEqual([50, 40]);
  });

  it('logs the shortened client IP and the X-Forwarded-For entry count, not the header (D-190)', async () => {
    const { app, lines } = setup();
    app.set('trust proxy', 1);
    await request(app)
      .get('/ok')
      .set('X-Forwarded-For', '198.51.100.77, 203.0.113.9')
      .set('X-Real-IP', '203.0.113.9')
      .set('CF-Connecting-IP', '203.0.113.9');
    const line = lines.find((l) => l.msg === 'request completed');
    expect(line).toMatchObject({ clientIp: '203.0.113.0', xffCount: 2 });
    expect(JSON.stringify(lines)).not.toContain('198.51.100.77');
    expect(JSON.stringify(lines)).not.toContain('203.0.113.9');
  });

  it('logs successful health checks at debug and a degraded 503 at warn (PM0.2-S07)', async () => {
    const { app, lines } = setup();
    await request(app).get('/api/v1/health');
    await request(app).get('/api/v1/health/down');
    const logged = lines.filter((l) => l.res);
    expect(logged.map((l) => l.level)).toEqual([20, 40]);
    // A degraded health report is not a server error: no generated error object or stack.
    expect(logged[1]).toMatchObject({ msg: 'request completed', res: { statusCode: 503 } });
    expect(logged[1]).not.toHaveProperty('err');
  });

  it('logs a shortened IP and the user ID, never full IPs or bodies (D-168)', async () => {
    const { app, lines } = setup('u_42');
    await request(app).post('/ok').send({ password: 'BodySecret9' });
    const line = lines.find((l) => l.res) as { req: { remoteAddress: string }; userId: string };
    expect(line.userId).toBe('u_42');
    expect(line.req.remoteAddress).toMatch(/\.0$|::$/);
    expect(JSON.stringify(lines)).not.toContain('BodySecret9');
  });
});

describe('shortenIp', () => {
  it('zeroes the last IPv4 octet', () => {
    expect(shortenIp('196.188.12.34')).toBe('196.188.12.0');
    expect(shortenIp('::ffff:127.0.0.1')).toBe('127.0.0.0');
  });

  it('keeps only the first 48 bits of IPv6', () => {
    expect(shortenIp('2001:db8:abcd:12:3456:789a:bcde:f012')).toBe('2001:db8:abcd::');
    expect(shortenIp('::1')).toBe('0:0:0::');
  });

  it('returns undefined for a missing address', () => {
    expect(shortenIp(undefined)).toBeUndefined();
  });
});
