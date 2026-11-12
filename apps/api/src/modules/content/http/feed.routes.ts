import type { FeedItemDto } from '@ayoungvest/shared';
import { Router } from 'express';
import { z } from 'zod';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { decodeCursor, encodeCursor, page } from '../../../shared/http/respond.js';
import type { FeedItem, FeedService } from '../application/feed.service.js';

// GET /feed (PP1.8-S09, NET-06): the signed-in member's home feed, 20 items a page, newest first.

const PAGE = 20;
const query = z.object({ cursor: z.string().max(200).optional() });

export function feedRoutes(deps: {
  feed: FeedService;
  present: (viewerId: string, items: FeedItem[]) => Promise<FeedItemDto[]>;
}): Router {
  const router = Router();
  router.get('/feed', requireAuth, validate({ query }), async (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex');
    const { cursor } = req.valid.query as z.infer<typeof query>;
    const after = cursor ? decodeCursor(cursor) : null;
    const { items, next } = await deps.feed.forUser(req.actor, { after, limit: PAGE });
    page(res, await deps.present(req.actor.userId!, items), next && encodeCursor(next));
  });
  return router;
}
