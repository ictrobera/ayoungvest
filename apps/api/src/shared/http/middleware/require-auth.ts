import type { RequestHandler } from 'express';

import { UnauthenticatedError } from '../../application/errors.js';

// Route guard (PP1.1-S03, C-1): signed-in members only; visitors get 401 UNAUTHENTICATED.
export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.actor?.userId) throw new UnauthenticatedError();
  next();
};
