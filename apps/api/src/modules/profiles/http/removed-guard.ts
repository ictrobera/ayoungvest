import { ENTRY_TYPES } from '@ayoungvest/shared';
import type { RequestHandler } from 'express';

import { ConflictError } from '../../../shared/application/errors.js';

// While moderators have a profile removed, its owner can't change it (PP1.11-S02c, D-465, D-467):
// every write to the profile, its photo and its entries answers REMOVED_BY_MODERATORS. Reading it
// (the notice) and account settings stay available.

const PATHS = ['/me/profile', '/me/avatar', ...Object.keys(ENTRY_TYPES).map((t) => `/me/${t}`)];
const isProfileWrite = (method: string, path: string) =>
  method !== 'GET' &&
  method !== 'HEAD' &&
  PATHS.some((base) => path === base || path.startsWith(`${base}/`));

export function removedProfileGuard(
  isRemoved: (userId: string) => Promise<boolean>,
): RequestHandler {
  return async (req, _res, next) => {
    const userId = req.actor?.userId;
    if (userId && isProfileWrite(req.method, req.path) && (await isRemoved(userId))) {
      throw new ConflictError('REMOVED_BY_MODERATORS');
    }
    next();
  };
}
