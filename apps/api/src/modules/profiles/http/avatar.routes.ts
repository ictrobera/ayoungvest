import { Router, type RequestHandler } from 'express';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { noContent, ok } from '../../../shared/http/respond.js';
import { upload } from '../../../shared/http/upload.js';
import type { AvatarService } from '../application/avatar.service.js';

// POST and DELETE /me/avatar (PP1.3-S06, PRF-07, SEC-05): JPEG, PNG or WebP up to 5 MB, judged by
// the bytes; 60 uploads per hour per user. Own avatar only (no id in the path; CSRF checked).
export const AVATAR_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;

export function avatarRoutes(deps: { avatars: AvatarService; uploadLimit: RequestHandler[] }) {
  const router = Router();
  router.post(
    '/me/avatar',
    requireAuth,
    ...deps.uploadLimit,
    upload({ field: 'file', maxBytes: AVATAR_UPLOAD_MAX_BYTES, allowed: ['jpeg', 'png', 'webp'] }),
    async (req, res) => {
      ok(res, await deps.avatars.set(req.actor.userId!, req.file!.buffer));
    },
  );
  router.delete('/me/avatar', requireAuth, async (req, res) => {
    await deps.avatars.remove(req.actor.userId!);
    noContent(res);
  });
  return router;
}
