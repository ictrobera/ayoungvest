import express from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { errorHandler } from '../../../shared/http/middleware/error-handler.js';

import { legalRoutes } from './legal.routes.js';

const appWith = (current: (locale: string) => Promise<unknown[]>) => {
  const app = express();
  app.use(legalRoutes({ current: current as never }));
  app.use(
    errorHandler({
      logger: pino({ level: 'silent' }),
      errorReporter: { captureException: () => {}, flush: async () => {} },
    }),
  );
  return app;
};

describe('GET /legal/current (PP1.1-S01)', () => {
  it('is public and returns the current documents for the locale (default en)', async () => {
    const seen: string[] = [];
    const res = await request(
      appWith(async (locale) => {
        seen.push(locale);
        return [{ type: 'terms', version: '0', url: '/legal/terms' }];
      }),
    ).get('/legal/current');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: [{ type: 'terms', version: '0', url: '/legal/terms' }] });
    expect(seen).toEqual(['en']);
  });

  it('rejects a malformed locale with VALIDATION_FAILED', async () => {
    const res = await request(appWith(async () => [])).get('/legal/current?locale=english');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });
});
