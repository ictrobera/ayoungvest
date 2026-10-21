import { Writable } from 'node:stream';

import express from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { errorHandler } from './error-handler.js';
import { requestId } from './request-id.js';
import { validate } from './validate.js';

const quiet = pino(new Writable({ write: (_c, _e, done) => done() }));
const app = express()
  .use(requestId())
  .use(express.json())
  .post(
    '/items',
    validate({
      body: z.object({ email: z.email(), age: z.coerce.number().int() }),
      query: z.object({ limit: z.coerce.number().int().max(50).optional() }),
    }),
    (req, res) => res.json(req.valid),
  )
  .get('/plain', validate({ query: z.object({ q: z.string().optional() }) }), (req, res) =>
    res.json({ hasBody: req.valid.body !== undefined, query: req.valid.query }),
  )
  .use(
    errorHandler({
      logger: quiet,
      errorReporter: { captureException: () => {}, flush: async () => {} },
    }),
  );

describe('validate', () => {
  it('stores parsed, coerced values on req.valid and strips unknown fields', async () => {
    const res = await request(app)
      .post('/items?limit=10')
      .send({ email: 'a@b.co', age: '42', extra: 1 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ body: { email: 'a@b.co', age: 42 }, query: { limit: 10 } });
  });

  it('returns 422 with bare body paths in fieldErrors', async () => {
    const res = await request(app).post('/items').send({ email: 'x', age: 1 });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(Object.keys(res.body.error.details.fieldErrors)).toEqual(['email']);
  });

  it('prefixes query and params paths', async () => {
    const res = await request(app).post('/items?limit=99').send({ email: 'a@b.co', age: 1 });
    expect(res.status).toBe(422);
    expect(res.body.error.details.fieldErrors).toHaveProperty(['query.limit']);
  });

  it('leaves parts without a schema unparsed', async () => {
    const res = await request(app).get('/plain?q=hi');
    expect(res.body).toEqual({ hasBody: false, query: { q: 'hi' } });
  });
});
