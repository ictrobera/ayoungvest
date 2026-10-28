import { signUpRequestSchema, type SessionResponse, type SignUpRequest } from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';

import { validate } from '../../../shared/http/middleware/validate.js';
import { noContent } from '../../../shared/http/respond.js';
import type { AuthService } from '../application/auth.service.js';
import type { SessionService } from '../application/session.service.js';

import { clearSessionCookie } from './session-cookie.js';

// Auth routes (PP1.1-S03, S04): session, sign-out, sign-up. Sign-in and the email flows join this
// router in S05–S08.
export function authRoutes(deps: {
  sessions: SessionService;
  auth: AuthService;
  cookieName: string;
  signUpLimit: RequestHandler[];
}): Router {
  const { sessions, auth, cookieName } = deps;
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

  // Public; CSRF allow-listed (Origin check only). 202 whatever the account state (no enumeration).
  router.post(
    '/auth/sign-up',
    ...deps.signUpLimit,
    validate({ body: signUpRequestSchema }),
    async (req, res) => {
      const data = await auth.signUp(req.valid.body as SignUpRequest);
      res.status(202).json({ data });
    },
  );

  return router;
}
