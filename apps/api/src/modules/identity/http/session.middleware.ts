import type { RequestHandler } from 'express';

import { anonymousActor } from '../../../shared/application/actor.js';
import { toActor, type SessionService } from '../application/session.service.js';

import { clearSessionCookie, readCookie, setSessionCookie } from './session-cookie.js';

// Turns the session cookie into req.actor and req.session on every API request (PP1.1-S03). A
// cookie without a usable session is cleared and the request continues as a visitor.
export function sessionMiddleware(sessions: SessionService, cookieName: string): RequestHandler {
  return async (req, res, next) => {
    req.actor = anonymousActor;
    const cookieValue = readCookie(req, cookieName);
    if (!cookieValue) return next();
    const resolved = await sessions.resolve(cookieValue);
    if (!resolved) {
      clearSessionCookie(res, cookieName);
      return next();
    }
    req.actor = toActor(resolved.user);
    req.session = resolved.session;
    if (resolved.slid) setSessionCookie(res, cookieName, cookieValue);
    next();
  };
}
