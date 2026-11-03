import type { RequestHandler } from 'express';

import { ForbiddenError, UnauthenticatedError } from '../../application/errors.js';

// Route guard (PP1.1-S08, SEC-03): sensitive actions need the password re-entered in this session
// within the window, 10 minutes by default (POST /auth/reauthenticate). Exactly at the window's end
// it still passes. Visitors get 401 first, so it also works without requireAuth in front.
// The clock is passed in (the Clock port, or a fake in tests); http/ stays off domain/ (D-153).
export function requireRecentAuth(clock: { now(): Date }, windowSec = 600): RequestHandler {
  return (req, _res, next) => {
    if (!req.actor?.userId || !req.session) throw new UnauthenticatedError();
    const reauthAt = req.session.reauthAt;
    if (!reauthAt || clock.now().getTime() - reauthAt.getTime() > windowSec * 1000) {
      throw new ForbiddenError('REAUTH_REQUIRED');
    }
    next();
  };
}
