import type { FeedItemDto, FeedPicksDto } from '@ayoungvest/shared';
import { Router } from 'express';
import { z } from 'zod';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { decodeCursor, encodeCursor, ok, page } from '../../../shared/http/respond.js';
import type { FeedItem, FeedService } from '../application/feed.service.js';
import type { PicksService } from '../application/picks.service.js';

// GET /feed (PP1.8-S09, NET-06): the signed-in member's home feed, 20 items a page, newest first.

const PAGE = 20;
const query = z.object({ cursor: z.string().max(200).optional() });

export function feedRoutes(deps: {
  feed: FeedService;
  present: (viewerId: string, items: FeedItem[]) => Promise<FeedItemDto[]>;
  picks: PicksService;
  publicUrl: (key: string) => string;
}): Router {
  const router = Router();
  router.get('/feed', requireAuth, validate({ query }), async (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex');
    const { cursor } = req.valid.query as z.infer<typeof query>;
    const after = cursor ? decodeCursor(cursor) : null;
    const { items, next } = await deps.feed.forUser(req.actor, { after, limit: PAGE });
    page(res, await deps.present(req.actor.userId!, items), next && encodeCursor(next));
  });
  // Picks for an empty feed (PP1.8-S11).
  router.get('/feed/picks', requireAuth, async (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex');
    const picks = await deps.picks.forUser(req.actor);
    const body: FeedPicksDto = {
      hide: picks.hide,
      members: picks.members.map((m) => ({
        id: m.id,
        displayName: m.displayName,
        avatarUrl: m.avatarKey ? deps.publicUrl(m.avatarKey) : null,
        fallback: m.fallback,
      })),
      featured: picks.featured.map((p) => ({ id: p.id, title: p.title, summary: p.summary })),
      projects: picks.projects.map((p) => ({
        id: p.id,
        title: p.title,
        summary: p.summary,
        fallback: p.fallback,
      })),
      opportunities: picks.opportunities,
    };
    ok(res, body);
  });
  return router;
}
