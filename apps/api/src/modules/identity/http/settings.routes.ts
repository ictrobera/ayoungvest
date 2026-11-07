import { settingsPatchSchema, type SessionUser, type SettingsPatch } from '@ayoungvest/shared';
import { Router } from 'express';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { ok } from '../../../shared/http/respond.js';
import type { UserRepository } from '../application/ports.js';
import { toSessionUser } from '../application/session.service.js';

// PATCH /me/settings (PP1.3-S04, L10N-01, D-h): interface language (enabled ones only), calendar
// and theme. Answers with the updated session user, so the web app can refresh its copy.
export function settingsRoutes(users: Pick<UserRepository, 'updateSettings' | 'findById'>): Router {
  const router = Router();
  router.patch(
    '/me/settings',
    requireAuth,
    validate({ body: settingsPatchSchema }),
    async (req, res) => {
      const userId = req.actor.userId!;
      await users.updateSettings(userId, req.valid.body as SettingsPatch);
      const user = await users.findById(userId);
      if (!user) throw new NotFoundError();
      const body: SessionUser = toSessionUser(user);
      ok(res, body);
    },
  );
  return router;
}
