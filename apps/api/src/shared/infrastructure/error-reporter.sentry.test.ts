// Sentry reporter (PM0.2-S03, D-172), verified against a local fake Sentry endpoint: nothing
// leaves the machine and no account is needed.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Writable } from 'node:stream';
import { gunzipSync } from 'node:zlib';

import * as Sentry from '@sentry/node';
import type { ErrorEvent } from '@sentry/node';
import express from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { NotFoundError } from '../application/errors.js';
import { errorHandler } from '../http/middleware/error-handler.js';
import { requestId } from '../http/middleware/request-id.js';

import { createErrorReporter, scrubEvent } from './error-reporter.sentry.js';

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const IPV4 = /\b\d{1,3}(?:\.\d{1,3}){3}\b/;

describe('scrubEvent', () => {
  it('removes request cookies, headers, body and query string, and IPs/emails (D-172)', () => {
    const event = scrubEvent({
      message: 'failed for jane@example.org',
      request: {
        url: 'https://api.example.com/api/v1/x?token=abc',
        cookies: { av_sid: 'c' },
        headers: { authorization: 'Bearer t' },
        data: '{"password":"p"}',
        query_string: 'token=abc',
      },
      user: { id: 'u_1', email: 'jane@example.org', ip_address: '196.188.1.2', username: 'jane' },
      exception: { values: [{ type: 'Error', value: 'no account for bob@example.et' }] },
      breadcrumbs: [{ message: 'mail to carol@example.com', data: { to: 'carol@example.com' } }],
    } as ErrorEvent);
    expect(event.request).toEqual({ url: 'https://api.example.com/api/v1/x' });
    expect(event.user).toEqual({ id: 'u_1' });
    const text = JSON.stringify(event);
    expect(text).not.toMatch(EMAIL);
    expect(text).not.toMatch(IPV4);
  });

  it('replaces whole IPv6 addresses, compressed ones too (R1-F1, D-604)', () => {
    const event = scrubEvent({
      message: 'from fe80::1:2:3 and 2001:db8:0:0:0:0:0:1 and 2001:db8::7',
    } as ErrorEvent);
    expect(event.message).toBe('from [ip] and [ip] and [ip]');
  });
});

describe('createErrorReporter', () => {
  it('is a no-op without SENTRY_DSN (Sentry is never initialised)', async () => {
    const reporter = createErrorReporter({ APP_ENV: 'test', APP_VERSION: 'v-test' });
    reporter.captureException(new Error('x'), { requestId: 'r' });
    await reporter.flush(100);
    expect(Sentry.getClient()).toBeUndefined();
  });
});

describe('with a DSN (local fake Sentry endpoint)', () => {
  const received: Record<string, unknown>[] = [];
  let server: Server;
  let dsn: string;

  beforeAll(async () => {
    server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const raw = Buffer.concat(chunks);
        const body = (
          req.headers['content-encoding'] === 'gzip' ? gunzipSync(raw) : raw
        ).toString();
        // Envelope: header line, item header line, item payload line(s).
        for (const line of body.split('\n')) {
          try {
            const parsed = JSON.parse(line) as Record<string, unknown>;
            if (parsed.exception || parsed.message) received.push(parsed);
          } catch {
            /* not JSON */
          }
        }
        res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    dsn = `http://publickey@127.0.0.1:${(server.address() as AddressInfo).port}/1`;
  });

  afterAll(async () => {
    await Sentry.close(2000);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('sends one scrubbed event per unexpected 5xx and none for expected 4xx', async () => {
    const reporter = createErrorReporter({
      SENTRY_DSN: dsn,
      APP_ENV: 'preview',
      APP_VERSION: 'v-1.2.3',
    });
    const quiet = pino(new Writable({ write: (_c, _e, done) => done() }));
    const app = express()
      .use(requestId())
      .use((req, _res, next) => {
        Object.assign(req, { actor: { userId: 'u_42' } });
        next();
      })
      .get('/boom', () => {
        throw new Error('lookup failed for jane.doe@example.org from 196.188.12.34');
      })
      .get('/missing', () => {
        throw new NotFoundError();
      })
      .use(errorHandler({ logger: quiet, errorReporter: reporter }));

    await request(app).get('/missing').set('Cookie', 'av_sid=CookieV4lue');
    const res = await request(app)
      .get('/boom?token=QueryT0ken')
      .set('Cookie', 'av_sid=CookieV4lue')
      .set('Authorization', 'Bearer AuthV4lue');
    expect(res.status).toBe(500);
    await reporter.flush(2000);

    expect(received).toHaveLength(1);
    const event = received[0] as {
      environment?: string;
      release?: string;
      user?: Record<string, unknown>;
      tags?: Record<string, unknown>;
    };
    expect(event.environment).toBe('preview');
    expect(event.release).toBe('v-1.2.3');
    expect(event.user).toEqual({ id: 'u_42' });
    expect(event.tags?.request_id).toBe(res.headers['x-request-id']);
    const text = JSON.stringify(event);
    for (const leak of ['CookieV4lue', 'AuthV4lue', 'QueryT0ken', 'jane.doe@example.org']) {
      expect(text).not.toContain(leak);
    }
    expect(text).not.toMatch(EMAIL);
    expect(text).not.toMatch(IPV4);
  });
});
