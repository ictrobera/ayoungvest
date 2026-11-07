import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { csrf, tokensMatch } from './csrf.js';
import { errorHandler } from './error-handler.js';

// CSRF check (PP1.1-S03, plan §2.1): token compare, allow-list and Origin.
const TOKEN = 'a'.repeat(43);
const ORIGINS = ['http://localhost:5173', 'http://localhost:3000/'];

function app(session?: { csrfToken: string }) {
  const a = express();
  a.use((req, _res, next) => {
    req.id = 'req-1';
    if (session) req.session = { id: 's1', userId: 'u1', ...session } as typeof req.session;
    next();
  });
  a.use(csrf({ allowedOrigins: ORIGINS }));
  a.all('/{*path}', (_req, res) => res.status(204).end());
  const logger = { error: vi.fn(), warn: vi.fn() } as never;
  a.use(errorHandler({ logger, errorReporter: { captureException: vi.fn(), flush: vi.fn() } }));
  return a;
}

describe('tokensMatch (PP1.1-S03)', () => {
  it('compares in constant time and treats different lengths as unequal without throwing', () => {
    expect(tokensMatch(TOKEN, TOKEN)).toBe(true);
    expect(tokensMatch('b'.repeat(43), TOKEN)).toBe(false);
    expect(tokensMatch(TOKEN.slice(1), TOKEN)).toBe(false);
    expect(tokensMatch('', TOKEN)).toBe(false);
  });
});

describe('csrf middleware (PP1.1-S03)', () => {
  const signedIn = app({ csrfToken: TOKEN });

  it('lets safe methods through without a token', async () => {
    await request(signedIn).get('/projects').expect(204);
  });

  it('with a session, a mutating request needs the matching X-CSRF-Token', async () => {
    const missing = await request(signedIn).post('/auth/sign-out').expect(403);
    expect(missing.body.error.code).toBe('CSRF_INVALID');
    await request(signedIn).post('/auth/sign-out').set('X-CSRF-Token', 'b'.repeat(43)).expect(403);
    await request(signedIn).delete('/x').set('X-CSRF-Token', 'short').expect(403);
    await request(signedIn).patch('/x').set('X-CSRF-Token', TOKEN).expect(204);
  });

  it('allow-listed auth forms skip the token check but not the Origin check', async () => {
    await request(signedIn).post('/auth/sign-in').expect(204);
    await request(signedIn).post('/auth/password/reset').expect(204);
    await request(signedIn).post('/auth/sign-up').set('Origin', 'https://evil.example').expect(403);
  });

  it('allows the app and API origins and requests without an Origin header', async () => {
    await request(signedIn)
      .post('/x')
      .set('Origin', 'http://localhost:5173')
      .set('X-CSRF-Token', TOKEN)
      .expect(204);
    await request(signedIn)
      .post('/x')
      .set('Origin', 'http://localhost:3000')
      .set('X-CSRF-Token', TOKEN)
      .expect(204);
    const res = await request(signedIn)
      .post('/x')
      .set('Origin', 'https://evil.example')
      .set('X-CSRF-Token', TOKEN)
      .expect(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('without a session there is no token to check (guards answer 401 where needed)', async () => {
    await request(app()).post('/auth/sign-out').expect(204);
    await request(app()).post('/x').set('Origin', 'https://evil.example').expect(403);
  });
});
