import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from './app.js';

describe('createApp', () => {
  it('GET /api/v1/health returns the ok envelope', async () => {
    const res = await request(createApp()).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body).toEqual({ data: { status: 'ok' } });
  });

  it('GET an unknown /api/v1 path returns 404 (JSON envelope comes in M0.2)', async () => {
    const res = await request(createApp()).get('/api/v1/unknown');

    expect(res.status).toBe(404);
  });

  it('POST /api/v1/health returns 404 (only GET exists)', async () => {
    const res = await request(createApp()).post('/api/v1/health');

    expect(res.status).toBe(404);
  });
});
