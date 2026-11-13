import type { FeaturedProjectDto } from '@ayoungvest/shared';
import { Router } from 'express';
import { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { noContent, ok } from '../../../shared/http/respond.js';
import type { FeaturedService } from '../application/featured.service.js';

// Featured projects (PP1.8-S12, PRJ-14): admins list, pin and unpin; the owner opts out.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const optOutSchema = z.object({ optOut: z.boolean() });
const projectId = (raw: unknown) => {
  const id = String(raw);
  if (!UUID.test(id)) throw new NotFoundError('PROJECT_NOT_FOUND');
  return id.toLowerCase();
};

export function featuredRoutes(featured: FeaturedService): Router {
  const router = Router();
  const admin = [requireAuth, requireRole('admin')];
  router.get('/admin/featured-projects', ...admin, async (_req, res) => {
    const rows = await featured.list();
    const body: FeaturedProjectDto[] = rows.map((r) => ({
      projectId: r.projectId,
      title: r.title,
      pinnedAt: r.pinnedAt.toISOString(),
      reviewAt: r.reviewAt.toISOString(),
      eligible: r.eligible,
    }));
    ok(res, body);
  });
  router.put('/admin/featured-projects/:projectId', ...admin, async (req, res) => {
    const { reviewAt } = await featured.pin(req.actor, projectId(req.params.projectId));
    ok(res, { reviewAt: reviewAt.toISOString() });
  });
  router.delete('/admin/featured-projects/:projectId', ...admin, async (req, res) => {
    await featured.unpin(req.actor, projectId(req.params.projectId));
    noContent(res);
  });
  router.put(
    '/projects/:id/feature-opt-out',
    requireAuth,
    validate({ body: optOutSchema }),
    async (req, res) => {
      const { optOut } = req.valid.body as z.infer<typeof optOutSchema>;
      await featured.setOptOut(req.actor, projectId(req.params.id), optOut);
      noContent(res);
    },
  );
  return router;
}
