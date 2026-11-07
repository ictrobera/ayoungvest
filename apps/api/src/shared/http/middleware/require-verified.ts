import type { RequestHandler } from 'express';

import { EmailNotVerifiedError, UnauthenticatedError } from '../../application/errors.js';

// Route guard (PP1.1-S03, ACC-03): members with a confirmed email only (403 EMAIL_NOT_VERIFIED).
// Visitors get 401 first, so it also works without requireAuth in front.
export const requireVerified: RequestHandler = (req, _res, next) => {
  if (!req.actor?.userId) throw new UnauthenticatedError();
  if (!req.actor.emailVerified) throw new EmailNotVerifiedError();
  next();
};
