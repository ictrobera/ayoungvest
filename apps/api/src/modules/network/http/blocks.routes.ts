import { blocksQuerySchema, userIdParamsSchema, type BlockedMemberDto } from '@ayoungvest/shared';
import { Router } from 'express';
import type { z } from 'zod';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { decodeCursor, encodeCursor, noContent, page } from '../../../shared/http/respond.js';
import type { BlockService } from '../application/block.service.js';

// Block routes (PP1.5-S01, TRS-02): block and unblock (both idempotent, 204) and my blocks.

const PAGE = 20;
type Params = z.infer<typeof userIdParamsSchema>;

export function blockRoutes(deps: {
  blocks: BlockService;
  publicUrl: (key: string) => string;
}): Router {
  const router = Router();

  router.put(
    '/blocks/:userId',
    socialAction,
    validate({ params: userIdParamsSchema }),
    async (req, res) => {
      await deps.blocks.block(req.actor.userId!, (req.valid.params as Params).userId);
      noContent(res);
    },
  );

  router.delete(
    '/blocks/:userId',
    socialAction,
    validate({ params: userIdParamsSchema }),
    async (req, res) => {
      await deps.blocks.unblock(req.actor.userId!, (req.valid.params as Params).userId);
      noContent(res);
    },
  );

  router.get(
    '/me/blocks',
    requireAuth,
    validate({ query: blocksQuerySchema }),
    async (req, res) => {
      const { cursor } = req.valid.query as z.infer<typeof blocksQuerySchema>;
      const after = cursor ? decodeCursor(cursor) : null;
      const rows = await deps.blocks.listMine(
        req.actor.userId!,
        after && { at: after.createdAt, id: after.id },
        PAGE + 1,
      );
      const items: BlockedMemberDto[] = rows.slice(0, PAGE).map((r) => ({
        id: r.id,
        displayName: r.displayName,
        avatarUrl: r.avatarKey ? deps.publicUrl(r.avatarKey) : null,
        blockedAt: r.blockedAt.toISOString(),
      }));
      const last = rows.length > PAGE ? rows[PAGE - 1] : undefined;
      page(res, items, last ? encodeCursor({ createdAt: last.blockedAt, id: last.id }) : null);
    },
  );

  return router;
}
