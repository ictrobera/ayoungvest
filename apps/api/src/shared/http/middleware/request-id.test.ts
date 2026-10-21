import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { requestId } from './request-id.js';

const app = express()
  .use(requestId())
  .get('/', (req, res) => res.json({ id: req.id }));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('requestId', () => {
  it('echoes a valid incoming X-Request-Id and exposes it as req.id', async () => {
    const res = await request(app).get('/').set('X-Request-Id', 'abc-123');
    expect(res.headers['x-request-id']).toBe('abc-123');
    expect(res.body.id).toBe('abc-123');
  });

  it('generates a UUID when the header is missing', async () => {
    const res = await request(app).get('/');
    expect(res.headers['x-request-id']).toMatch(UUID);
    expect(res.body.id).toBe(res.headers['x-request-id']);
  });

  it('replaces an ID longer than 128 characters', async () => {
    const res = await request(app).get('/').set('X-Request-Id', 'a'.repeat(129));
    expect(res.headers['x-request-id']).toMatch(UUID);
  });

  it('replaces an ID with spaces or other unsafe characters (log injection)', async () => {
    for (const bad of ['has space', 'semi;colon', 'quote"x']) {
      const res = await request(app).get('/').set('X-Request-Id', bad);
      expect(res.headers['x-request-id']).toMatch(UUID);
    }
  });

  it('accepts the maximum length of 128 characters', async () => {
    const id = 'A'.repeat(128);
    const res = await request(app).get('/').set('X-Request-Id', id);
    expect(res.headers['x-request-id']).toBe(id);
  });
});
