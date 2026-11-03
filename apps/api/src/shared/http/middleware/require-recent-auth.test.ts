import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { anonymousActor, type Actor } from '../../application/actor.js';

import { errorHandler } from './error-handler.js';
import { requireRecentAuth } from './require-recent-auth.js';

// Recent re-authentication guard (PP1.1-S08, SEC-03): the password must have been re-entered in
// this session within the window (10 minutes by default).
const t0 = new Date('2026-01-01T00:00:00.000Z');
const member: Actor = { userId: 'u1', roles: ['member'], emailVerified: true, status: 'active' };

function app(options: { actor: Actor; reauthAt?: Date | null; now: Date; windowSec?: number }) {
  const clock = { now: () => new Date(options.now) };
  const a = express();
  a.use((req, _res, next) => {
    req.id = 'req-1';
    req.actor = options.actor;
    if (options.actor.userId) {
      req.session = {
        id: 's1',
        userId: options.actor.userId,
        csrfToken: 'c',
        lastSeenAt: t0,
        expiresAt: new Date(t0.getTime() + 86_400_000),
        reauthAt: options.reauthAt ?? null,
      };
    }
    next();
  });
  a.post('/sensitive', requireRecentAuth(clock, options.windowSec), (_req, res) =>
    res.status(204).end(),
  );
  const logger = { error: vi.fn(), warn: vi.fn() } as never;
  a.use(errorHandler({ logger, errorReporter: { captureException: vi.fn(), flush: vi.fn() } }));
  return a;
}
const at = (ms: number) => new Date(t0.getTime() + ms);

describe('requireRecentAuth (PP1.1-S08)', () => {
  it('visitors get 401 UNAUTHENTICATED', async () => {
    const res = await request(app({ actor: anonymousActor, now: t0 }))
      .post('/sensitive')
      .expect(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('a session that never re-authenticated gets 403 REAUTH_REQUIRED', async () => {
    const res = await request(app({ actor: member, reauthAt: null, now: t0 }))
      .post('/sensitive')
      .expect(403);
    expect(res.body.error.code).toBe('REAUTH_REQUIRED');
  });

  it('[SEC-03] 9 min 59 s and exactly 10 min pass; 10 min 1 s does not', async () => {
    const reauthAt = t0;
    await request(app({ actor: member, reauthAt, now: at(599_000) }))
      .post('/sensitive')
      .expect(204);
    await request(app({ actor: member, reauthAt, now: at(600_000) }))
      .post('/sensitive')
      .expect(204);
    const late = await request(app({ actor: member, reauthAt, now: at(601_000) }))
      .post('/sensitive')
      .expect(403);
    expect(late.body.error.code).toBe('REAUTH_REQUIRED');
  });

  it('the window can be set per route', async () => {
    await request(app({ actor: member, reauthAt: t0, now: at(61_000), windowSec: 60 }))
      .post('/sensitive')
      .expect(403);
  });
});
