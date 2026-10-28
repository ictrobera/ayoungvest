import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { anonymousActor, type Actor } from '../../application/actor.js';

import { errorHandler } from './error-handler.js';
import { requireAuth } from './require-auth.js';
import { requireVerified } from './require-verified.js';

// Route guards (PP1.1-S03, C-1, ACC-03).
const member = (emailVerified: boolean): Actor => ({
  userId: 'u1',
  roles: ['member'],
  emailVerified,
  status: 'active',
});

function app(actor: Actor) {
  const a = express();
  a.use((req, _res, next) => {
    req.id = 'req-1';
    req.actor = actor;
    next();
  });
  a.get('/auth-only', requireAuth, (_req, res) => res.status(204).end());
  a.get('/verified-only', requireVerified, (_req, res) => res.status(204).end());
  const logger = { error: vi.fn(), warn: vi.fn() } as never;
  a.use(errorHandler({ logger, errorReporter: { captureException: vi.fn(), flush: vi.fn() } }));
  return a;
}

describe('requireAuth and requireVerified (PP1.1-S03)', () => {
  it('visitors get 401 UNAUTHENTICATED from both', async () => {
    for (const path of ['/auth-only', '/verified-only']) {
      const res = await request(app(anonymousActor)).get(path).expect(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    }
  });

  it('an unverified member passes requireAuth and gets 403 EMAIL_NOT_VERIFIED from requireVerified', async () => {
    await request(app(member(false)))
      .get('/auth-only')
      .expect(204);
    const res = await request(app(member(false)))
      .get('/verified-only')
      .expect(403);
    expect(res.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('a verified member passes both', async () => {
    await request(app(member(true)))
      .get('/auth-only')
      .expect(204);
    await request(app(member(true)))
      .get('/verified-only')
      .expect(204);
  });
});
