import { randomUUID } from 'node:crypto';

import { Redis } from 'ioredis';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { captureLogs } from '../helpers/log-capture.js';
import { clearRateLimitKeys } from '../helpers/rate-limit.js';

// [SEC-04] The web's CSP violation reports (PP1.14-S02, D-595 Q-4): both report formats, 204,
// one warn line per violation with origins and paths only, 16 KB at most, CSRF-exempt.

const logs = captureLogs();
const { app, container } = buildTestApp({
  queuePrefix: `av:test:${randomUUID()}`,
  logger: logs.logger,
});
const redis = new Redis(container.config.REDIS_URL);
const URL_ = '/api/v1/csp-reports';

const violationLines = () =>
  logs.lines
    .map(
      (line) => JSON.parse(line) as { msg: string; level: number; csp?: Record<string, unknown> },
    )
    .filter((line) => line.msg === 'csp violation');

beforeAll(() => truncateAll(container.prisma));

beforeEach(async () => {
  await clearRateLimitKeys(redis);
  logs.lines.length = 0;
});

afterAll(async () => {
  await clearRateLimitKeys(redis);
  await truncateAll(container.prisma);
  await container.lifecycle.shutdown();
  redis.disconnect();
});

describe('[SEC-04] POST /csp-reports', () => {
  it('logs a report-uri report with origins and paths only, and answers 204', async () => {
    await request(app)
      .post(URL_)
      .set('Content-Type', 'application/csp-report')
      .send(
        JSON.stringify({
          'csp-report': {
            'document-uri': 'https://ayoungvest.pages.dev/u/abc?token=secret-query',
            'effective-directive': 'img-src',
            'blocked-uri': 'https://tracker.example/p.gif?email=someone@example.com',
            'script-sample': 'document.cookie',
          },
        }),
      )
      .expect(204);
    const lines = violationLines();
    expect(lines).toHaveLength(1);
    expect(lines[0]?.level).toBe(40); // warn
    expect(lines[0]?.csp).toEqual({
      directive: 'img-src',
      blocked: 'https://tracker.example',
      page: '/u/abc',
    });
    expect(logs.text()).not.toMatch(/secret-query|someone@example\.com|document\.cookie/);
  });

  it('logs each violation of a Reporting API batch', async () => {
    const report = (directive: string) => ({
      type: 'csp-violation',
      body: {
        documentURL: 'https://ayoungvest.pages.dev/home',
        effectiveDirective: directive,
        blockedURL: 'inline',
      },
    });
    await request(app)
      .post(URL_)
      .set('Content-Type', 'application/reports+json')
      .send(JSON.stringify([report('script-src-elem'), report('style-src-attr')]))
      .expect(204);
    expect(violationLines().map((l) => l.csp?.directive)).toEqual([
      'script-src-elem',
      'style-src-attr',
    ]);
  });

  it('answers 204 and logs nothing for an empty or unknown body', async () => {
    await request(app)
      .post(URL_)
      .set('Content-Type', 'application/csp-report')
      .send('{}')
      .expect(204);
    await request(app).post(URL_).send({ hello: 'world' }).expect(204);
    expect(violationLines()).toEqual([]);
  });

  it('refuses a body over 16 KB with 413', async () => {
    const res = await request(app)
      .post(URL_)
      .set('Content-Type', 'application/csp-report')
      .send(JSON.stringify({ 'csp-report': { 'violated-directive': 'x'.repeat(17_000) } }))
      .expect(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('accepts reports from a signed-in browser without a CSRF token', async () => {
    const { cookie } = await signInAs(app, container, await createVerifiedUser(container));
    await request(app)
      .post(URL_)
      .set('Cookie', cookie)
      .set('Content-Type', 'application/csp-report')
      .send(JSON.stringify({ 'csp-report': { 'effective-directive': 'font-src' } }))
      .expect(204);
  });
});
