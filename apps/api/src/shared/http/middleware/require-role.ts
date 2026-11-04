import type { RequestHandler } from 'express';

import { ForbiddenError, UnauthenticatedError } from '../../application/errors.js';

/** Platform roles (plan §1.4); every account has `member`. */
export type PlatformRole = 'member' | 'curator' | 'moderator' | 'admin';

// Route guard (PP1.2-S01, C-1, ADM-01): only actors with one of the listed roles pass. Visitors get
// 401; signed-in users without a listed role get 403 FORBIDDEN (the web app shows NotFound, D-c).
export function requireRole(...roles: [PlatformRole, ...PlatformRole[]]): RequestHandler {
  return (req, _res, next) => {
    if (!req.actor?.userId) throw new UnauthenticatedError();
    if (!roles.some((role) => req.actor.roles.includes(role))) throw new ForbiddenError();
    next();
  };
}
