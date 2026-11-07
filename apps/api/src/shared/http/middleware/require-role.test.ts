import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { anonymousActor, type Actor } from '../../application/actor.js';

import { errorHandler } from './error-handler.js';
import { requireRole } from './require-role.js';

// Role guard (PP1.2-S01, C-1).
const withRoles = (...roles: string[]): Actor => ({
  userId: 'u1',
  roles: ['member', ...roles],
  emailVerified: true,
  status: 'active',
});

function app(actor: Actor) {
  const a = express();
  a.use((req, _res, next) => {
    req.id = 'req-1';
    req.actor = actor;
    next();
  });
  a.get('/admin-only', requireRole('admin'), (_req, res) => res.status(204).end());
  a.get('/staff', requireRole('admin', 'moderator'), (_req, res) => res.status(204).end());
  const logger = { error: vi.fn(), warn: vi.fn() } as never;
  a.use(errorHandler({ logger, errorReporter: { captureException: vi.fn(), flush: vi.fn() } }));
  return a;
}

describe('requireRole (PP1.2-S01)', () => {
  it('visitors get 401 UNAUTHENTICATED', async () => {
    const res = await request(app(anonymousActor)).get('/admin-only').expect(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('signed-in users without a listed role get 403 FORBIDDEN', async () => {
    for (const actor of [withRoles(), withRoles('curator'), withRoles('moderator')]) {
      const res = await request(app(actor)).get('/admin-only').expect(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
  });

  it('any one of the listed roles passes', async () => {
    await request(app(withRoles('admin')))
      .get('/admin-only')
      .expect(204);
    await request(app(withRoles('moderator')))
      .get('/staff')
      .expect(204);
    await request(app(withRoles('admin')))
      .get('/staff')
      .expect(204);
  });
});
