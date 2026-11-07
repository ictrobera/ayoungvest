import {
  profileParamsSchema,
  profilePatchSchema,
  skillsQuerySchema,
  type ProfilePatch,
} from '@ayoungvest/shared';
import { Router, type Response } from 'express';
import type { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireVerified } from '../../../shared/http/middleware/require-verified.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { noContent, ok } from '../../../shared/http/respond.js';
import type { ProfileService, ProfileView } from '../application/profile.service.js';

import { toProfileDto } from './profile.mapper.js';

// Profile routes (PP1.3-S03 reads, S04 edits; PRF-01, PRF-06, ACC-07). Search engines are told not to index
// anything but a public profile (`X-Robots-Tag: noindex`), and never the owner's own view.

export function profileRoutes(deps: {
  profiles: ProfileService;
  publicUrl: (key: string) => string;
}): Router {
  const router = Router();
  const send = (res: Response, view: ProfileView, index: boolean) => {
    if (!index) res.setHeader('X-Robots-Tag', 'noindex');
    ok(res, toProfileDto(view, deps.publicUrl));
  };

  router.get('/profiles/:userId', async (req, res) => {
    // A non-UUID is simply not a profile (D-257 A-3): 404, like a hidden one.
    const parsed = profileParamsSchema.safeParse(req.params);
    if (!parsed.success) throw new NotFoundError('PROFILE_NOT_FOUND');
    const view = await deps.profiles.getProfile(req.actor, parsed.data.userId.toLowerCase());
    send(res, view, view.record.visibility === 'public');
  });

  router.get('/me/profile', requireAuth, async (req, res) => {
    send(res, await deps.profiles.getMe({ ...req.actor, userId: req.actor.userId! }), false);
  });

  // PRF-01 (PP1.3-S04): the owner edits their own profile; there is no route that takes another id.
  router.patch(
    '/me/profile',
    requireAuth,
    validate({ body: profilePatchSchema }),
    async (req, res) => {
      const patch = req.valid.body as ProfilePatch;
      const view = await deps.profiles.updateProfile(
        { ...req.actor, userId: req.actor.userId! },
        patch,
      );
      send(res, view, false);
    },
  );

  router.post('/me/onboarding/complete', requireVerified, async (req, res) => {
    await deps.profiles.completeOnboarding(req.actor.userId!);
    noContent(res);
  });

  router.get('/skills', requireAuth, validate({ query: skillsQuerySchema }), async (req, res) => {
    const { q } = req.valid.query as z.infer<typeof skillsQuerySchema>;
    ok(res, await deps.profiles.searchSkills(q));
  });

  return router;
}
