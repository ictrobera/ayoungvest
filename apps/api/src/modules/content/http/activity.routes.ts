import type { ActivityItemDto, ContentAuthorDto } from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { decodeCursor, encodeCursor, ok, page } from '../../../shared/http/respond.js';
import type { ActivityItem, ActivityService } from '../application/activity.service.js';

// GET /users/:id/activity and GET /users/mention-search (PP1.8-S10, PRF-05, NET-07). Members only;
// never indexed. Suggestions have their own rate limit (typing sends a request per pause).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE = 20;
const listQuery = z.object({ cursor: z.string().max(200).optional() });
const searchQuery = z.object({ q: z.string().max(60) });

export function activityRoutes(deps: {
  activity: ActivityService;
  searchLimit: RequestHandler[];
  present: (viewerId: string, items: ActivityItem[]) => Promise<ActivityItemDto[]>;
  publicUrl: (key: string) => string;
}): Router {
  const router = Router();
  router.get(
    '/users/mention-search',
    requireAuth,
    ...deps.searchLimit,
    validate({ query: searchQuery }),
    async (req, res) => {
      const { q } = req.valid.query as z.infer<typeof searchQuery>;
      const people = await deps.activity.mentionSuggestions(req.actor, q);
      ok(
        res,
        people.map((p): ContentAuthorDto => ({
          id: p.id,
          displayName: p.displayName,
          avatarUrl: p.avatarKey ? deps.publicUrl(p.avatarKey) : null,
        })),
      );
    },
  );
  router.get(
    '/users/:id/activity',
    requireAuth,
    validate({ query: listQuery }),
    async (req, res) => {
      res.setHeader('X-Robots-Tag', 'noindex');
      const id = String(req.params.id);
      if (!UUID.test(id)) throw new NotFoundError('PROFILE_NOT_FOUND');
      const { cursor } = req.valid.query as z.infer<typeof listQuery>;
      const after = cursor ? decodeCursor(cursor) : null;
      const { items, next } = await deps.activity.forProfile(req.actor, id.toLowerCase(), {
        after,
        limit: PAGE,
      });
      page(res, await deps.present(req.actor.userId!, items), next && encodeCursor(next));
    },
  );
  return router;
}
