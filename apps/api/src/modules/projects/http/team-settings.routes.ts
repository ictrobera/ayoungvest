import { profileVisibilitySchema, teamCapSchema } from '@ayoungvest/shared';
import { Router } from 'express';
import type { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { noContent, ok } from '../../../shared/http/respond.js';
import type { TeamSettingsService } from '../application/team-settings.service.js';

// Profile projects, the hide switch and the admin team cap (PP1.7-S07, PRF-03, D-h, D-i, A-8; the
// read since PP1.13-S05b).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (raw: unknown, code: string) => {
  const id = String(raw);
  if (!UUID.test(id)) throw new NotFoundError(code);
  return id.toLowerCase();
};

export function teamSettingsRoutes(deps: { settings: TeamSettingsService }): Router {
  const router = Router();
  const { settings } = deps;
  router.get('/profiles/:userId/projects', async (req, res) => {
    ok(
      res,
      await settings.profileProjects(req.actor, uuid(req.params.userId, 'PROFILE_NOT_FOUND')),
    );
  });
  router.put(
    '/me/projects/:id/profile-visibility',
    socialAction,
    validate({ body: profileVisibilitySchema }),
    async (req, res) => {
      const { hiddenOnProfile } = req.valid.body as z.output<typeof profileVisibilitySchema>;
      await settings.setHidden(
        req.actor,
        uuid(req.params.id, 'PROJECT_NOT_FOUND'),
        hiddenOnProfile,
      );
      noContent(res);
    },
  );
  // The current cap for Admin → Settings → Team caps (PP1.13-S05b, D-582 answer 4).
  router.get(
    '/admin/projects/:id/team-cap',
    requireAuth,
    requireRole('admin'),
    async (req, res) => {
      ok(res, await settings.teamCapOf(uuid(req.params.id, 'PROJECT_NOT_FOUND')));
    },
  );
  router.put(
    '/admin/projects/:id/team-cap',
    requireAuth,
    requireRole('admin'),
    validate({ body: teamCapSchema }),
    async (req, res) => {
      const { cap, reason } = req.valid.body as z.output<typeof teamCapSchema>;
      ok(
        res,
        await settings.setTeamCap(req.actor, uuid(req.params.id, 'PROJECT_NOT_FOUND'), cap, reason),
      );
    },
  );
  return router;
}
