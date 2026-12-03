import {
  settingKeyParamsSchema,
  updateSettingRequestSchema,
  type AdminSettingsResponse,
  type SettingKey,
} from '@ayoungvest/shared';
import { Router } from 'express';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRecentAuth } from '../../../shared/http/middleware/require-recent-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { ok } from '../../../shared/http/respond.js';
import type { SettingsService } from '../application/settings.service.js';

// Platform settings (PP1.13-S03a; ADM-01, TRS-06; D-574): admins read them all and change one at a
// time after re-entering their password (the 10-minute rule, as for role changes). CSRF is checked
// for every mutation.
export function settingsRoutes(deps: {
  settings: Pick<SettingsService, 'list' | 'set'>;
  clock: { now(): Date };
  /** For the banner editor's times (PP1.13-S05a, D-582). */
  reportingTz: string;
}): Router {
  const router = Router();
  const admin = [requireAuth, requireRole('admin')];

  router.get('/admin/settings', ...admin, async (_req, res) => {
    const body: AdminSettingsResponse = {
      settings: await deps.settings.list(),
      reportingTz: deps.reportingTz,
    };
    ok(res, body);
  });

  router.put(
    '/admin/settings/:key',
    ...admin,
    requireRecentAuth(deps.clock),
    validate({ params: settingKeyParamsSchema, body: updateSettingRequestSchema }),
    async (req, res) => {
      const { key } = req.valid.params as { key: SettingKey };
      const { value } = req.valid.body as { value: unknown };
      ok(res, await deps.settings.set({ ...req.actor, userId: req.actor.userId! }, key, value));
    },
  );

  return router;
}
