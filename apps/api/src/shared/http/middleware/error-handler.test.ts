import { Writable } from 'node:stream';

import { limits } from '@ayoungvest/shared';
import express from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import {
  BadRequestError,
  ConflictError,
  EmailNotVerifiedError,
  ForbiddenError,
  GoneError,
  LimitExceededError,
  NotFoundError,
  RateLimitedError,
  UnauthenticatedError,
  ValidationError,
} from '../../application/errors.js';
import type { ErrorContext, ErrorReporter } from '../../application/ports.js';

import { errorHandler } from './error-handler.js';
import { notFound } from './not-found.js';
import { requestId } from './request-id.js';

function setup() {
  const logs: Record<string, unknown>[] = [];
  const destination = new Writable({
    write(chunk: Buffer, _e, done) {
      for (const l of chunk.toString().split('\n').filter(Boolean)) logs.push(JSON.parse(l));
      done();
    },
  });
  const reports: { error: unknown; context: ErrorContext }[] = [];
  const errorReporter: ErrorReporter = {
    captureException: (error, context) => void reports.push({ error, context }),
    flush: async () => {},
  };
  const throwing =
    (error: unknown): express.RequestHandler =>
    () => {
      throw error;
    };
  const app = express()
    .use(requestId())
    .use(express.json({ limit: limits.http.jsonBodyLimitBytes }))
    .get('/validation', throwing(new ValidationError({ email: ['Invalid email'] })))
    .get('/unauthenticated', throwing(new UnauthenticatedError()))
    .get('/unverified', throwing(new EmailNotVerifiedError()))
    .get('/forbidden', throwing(new ForbiddenError()))
    .get('/not-found', throwing(new NotFoundError('PROJECT_NOT_FOUND')))
    .get('/conflict', throwing(new ConflictError()))
    .get('/bad', throwing(new BadRequestError('TOKEN_INVALID')))
    .get('/gone', throwing(new GoneError('TOKEN_EXPIRED')))
    .get('/limit', throwing(new LimitExceededError(59.2)))
    .get('/rate', throwing(new RateLimitedError(0)))
    .get('/boom', throwing(new Error('db password is hunter2-Secret')))
    .get('/string', throwing('just a string'))
    .post('/echo', (req, res) => res.json(req.body))
    .use(notFound())
    .use(errorHandler({ logger: pino(destination), errorReporter }));
  return { app, logs, reports };
}

describe('errorHandler (plan §2.1 mapping)', () => {
  it.each([
    ['/validation', 422, 'VALIDATION_FAILED'],
    ['/unauthenticated', 401, 'UNAUTHENTICATED'],
    ['/unverified', 403, 'EMAIL_NOT_VERIFIED'],
    ['/forbidden', 403, 'FORBIDDEN'],
    ['/not-found', 404, 'PROJECT_NOT_FOUND'],
    ['/conflict', 409, 'CONFLICT'],
    ['/bad', 400, 'TOKEN_INVALID'],
    ['/gone', 410, 'TOKEN_EXPIRED'],
    ['/limit', 429, 'LIMIT_EXCEEDED'],
    ['/rate', 429, 'RATE_LIMITED'],
    ['/boom', 500, 'INTERNAL_ERROR'],
    ['/string', 500, 'INTERNAL_ERROR'],
    ['/nope', 404, 'ROUTE_NOT_FOUND'],
  ])('%s → %i %s with the envelope and requestId', async (path, status, code) => {
    const { app } = setup();
    const res = await request(app).get(path);
    expect(res.status).toBe(status);
    expect(res.body).toEqual({
      error: expect.objectContaining({
        code,
        message: `errors:${code}`,
        requestId: res.headers['x-request-id'],
      }),
    });
  });

  it('includes field errors for validation failures', async () => {
    const res = await request(setup().app).get('/validation');
    expect(res.body.error.details).toEqual({ fieldErrors: { email: ['Invalid email'] } });
  });

  it('sets Retry-After as an integer of at least 1 second', async () => {
    const { app } = setup();
    expect((await request(app).get('/limit')).headers['retry-after']).toBe('60');
    expect((await request(app).get('/rate')).headers['retry-after']).toBe('1');
  });

  it('maps malformed JSON to 400 INVALID_JSON', async () => {
    const res = await request(setup().app)
      .post('/echo')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('maps a body over the limit to 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await request(setup().app)
      .post('/echo')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ text: 'x'.repeat(limits.http.jsonBodyLimitBytes + 1024) }));
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('never exposes the original message or stack in a 500 body, but logs the stack', async () => {
    const { app, logs } = setup();
    const res = await request(app).get('/boom');
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
    expect(JSON.stringify(res.body)).not.toContain('stack');
    expect(res.body.error.details).toBeUndefined();
    const logged = logs.find((l) => l.level === 50) as { err?: { stack?: string } } | undefined;
    expect(logged?.err?.stack).toContain('Error');
  });

  it('reports only 500s, once, with the request ID', async () => {
    const { app, reports } = setup();
    const res = await request(app).get('/boom');
    await request(app).get('/not-found');
    await request(app).get('/validation');
    expect(reports).toHaveLength(1);
    expect(reports[0]?.context.requestId).toBe(res.headers['x-request-id']);
  });
});
