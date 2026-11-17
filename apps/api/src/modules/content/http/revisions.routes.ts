import { Router } from 'express';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { ok } from '../../../shared/http/respond.js';
import type { RevisionService, RevisionTargetType } from '../application/revisions.service.js';

// GET /admin/content/:targetType/:targetId/revisions (PP1.8-S04, TRS-03): every kept version of a
// post, an update or a comment, oldest first, for moderators and admins only; each read is audited.

const TYPES: readonly RevisionTargetType[] = ['post', 'project_update', 'comment'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function revisionRoutes(revisions: RevisionService): Router {
  const router = Router();
  router.get(
    '/admin/content/:targetType/:targetId/revisions',
    requireAuth,
    requireRole('moderator', 'admin'),
    async (req, res) => {
      const targetType = String(req.params.targetType) as RevisionTargetType;
      const targetId = String(req.params.targetId);
      if (!TYPES.includes(targetType) || !UUID.test(targetId)) throw new NotFoundError();
      const versions = await revisions.listForModerator(
        req.actor,
        targetType,
        targetId.toLowerCase(),
      );
      ok(
        res,
        versions.map((v) => ({ ...v, createdAt: v.createdAt.toISOString() })),
      );
    },
  );
  return router;
}
