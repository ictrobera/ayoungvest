import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { ValidationError } from '../application/errors.js';

import { created, decodeCursor, encodeCursor, noContent, ok, page } from './respond.js';

const app = express()
  .get('/ok', (_req, res) => ok(res, { id: 'a' }))
  .get('/created', (_req, res) => created(res, { id: 'b' }))
  .get('/empty', (_req, res) => noContent(res))
  .get('/page', (_req, res) => page(res, [{ id: 'c' }], 'next-1'))
  .get('/last', (_req, res) => page(res, [], null));

describe('respond helpers', () => {
  it('wrap data in the success envelope', async () => {
    expect((await request(app).get('/ok')).body).toEqual({ data: { id: 'a' } });
    const createdRes = await request(app).get('/created');
    expect(createdRes.status).toBe(201);
    expect(createdRes.body).toEqual({ data: { id: 'b' } });
    expect((await request(app).get('/empty')).status).toBe(204);
  });

  it('produce list envelopes with nextCursor (null at the end)', async () => {
    expect((await request(app).get('/page')).body).toEqual({
      data: [{ id: 'c' }],
      nextCursor: 'next-1',
    });
    expect((await request(app).get('/last')).body).toEqual({ data: [], nextCursor: null });
  });
});

describe('cursor', () => {
  it('round-trips (createdAt, id) as base64url', () => {
    const createdAt = new Date('2026-10-21T10:00:00.000Z');
    const cursor = encodeCursor({ createdAt, id: 'p_1' });
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeCursor(cursor)).toEqual({ createdAt, id: 'p_1' });
  });

  it.each(['not-base64-json', Buffer.from('{"c":1}').toString('base64url'), '%%%'])(
    'rejects a tampered cursor %s with a ValidationError on query.cursor',
    (bad) => {
      try {
        decodeCursor(bad);
        expect.unreachable();
      } catch (error) {
        expect(error).toBeInstanceOf(ValidationError);
        expect((error as ValidationError).fieldErrors).toHaveProperty(['query.cursor']);
      }
    },
  );
});
