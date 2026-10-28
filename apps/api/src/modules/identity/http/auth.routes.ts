import type { SessionResponse } from '@ayoungvest/shared';
import { Router } from 'express';

import { noContent } from '../../../shared/http/respond.js';
import type { SessionService } from '../application/session.service.js';

import { clearSessionCookie } from './session-cookie.js';

// GET /auth/session and POST /auth/sign-out (PP1.1-S03). Sign-up, sign-in and the email flows
// join this router in S04–S08.
export function authRoutes(sessions: SessionService, cookieName: string): Router {
  const router = Router();

  router.get('/auth/session', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const user = req.session ? await sessions.sessionUser(req.session.userId) : null;
    const data: SessionResponse = {
      user,
      csrfToken: user && req.session ? req.session.csrfToken : null,
    };
    res.json({ data });
  });

  // Idempotent: without a session there is nothing to end, and the answer is the same.
  router.post('/auth/sign-out', async (req, res) => {
    if (req.session) await sessions.revoke(req.session.id);
    clearSessionCookie(res, cookieName);
    noContent(res);
  });

  return router;
}
