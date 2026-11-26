import { Router, type Request } from 'express';
import { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { noContent, ok } from '../../../shared/http/respond.js';
import type { SearchBlocksService } from '../application/search-blocks.service.js';

// IP blocks and account search restrictions, for admins only (PP1.11-S05c, D-489), next to the
// P1.9 search-abuse page. Lifting one also needs a reason (audited).

const reason = z.string().trim().min(5, 'TOO_SHORT').max(300, 'TOO_LONG');
const ipHash = z.string().regex(/^[0-9a-f]{32}$/);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const userId = (req: Request) => {
  const id = String(req.params.id);
  if (!UUID.test(id)) throw new NotFoundError();
  return id.toLowerCase();
};

export function searchBlockRoutes(blocks: SearchBlocksService): Router {
  const router = Router();
  const admin = [requireAuth, requireRole('admin')];
  const viewer = (req: Request) => ({ ...req.actor, userId: req.actor.userId! });
  const lift = validate({ body: z.object({ reason }) });

  router.get('/admin/search-abuse/blocks', ...admin, async (_req, res) => {
    const { ipBlocks, restrictions } = await blocks.active();
    const iso = <T extends { until: Date; createdAt: Date }>(r: T) => ({
      ...r,
      until: r.until.toISOString(),
      createdAt: r.createdAt.toISOString(),
    });
    ok(res, { ipBlocks: ipBlocks.map(iso), restrictions: restrictions.map(iso) });
  });

  const block = z.object({ ipHash, hours: z.number().int().optional(), reason });
  router.post(
    '/admin/search-abuse/ip-blocks',
    ...admin,
    validate({ body: block }),
    async (req, res) => {
      const { until } = await blocks.blockIp(viewer(req), req.valid.body as z.infer<typeof block>);
      ok(res, { until: until.toISOString() });
    },
  );
  router.delete('/admin/search-abuse/ip-blocks/:ipHash', ...admin, lift, async (req, res) => {
    const hash = ipHash.safeParse(req.params.ipHash);
    if (!hash.success) throw new NotFoundError();
    await blocks.liftIp(viewer(req), hash.data, (req.valid.body as { reason: string }).reason);
    noContent(res);
  });

  const restrict = z.object({ until: z.iso.datetime({ offset: true }), reason });
  router.post(
    '/admin/users/:id/search-restriction',
    ...admin,
    validate({ body: restrict }),
    async (req, res) => {
      await blocks.restrict(viewer(req), userId(req), req.valid.body as z.infer<typeof restrict>);
      noContent(res);
    },
  );
  router.delete('/admin/users/:id/search-restriction', ...admin, lift, async (req, res) => {
    await blocks.lift(viewer(req), userId(req), (req.valid.body as { reason: string }).reason);
    noContent(res);
  });
  return router;
}
