import type { LikerDto } from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { decodeCursor, encodeCursor, noContent, page } from '../../../shared/http/respond.js';
import type { LikeService, LikeTargetType } from '../application/like.service.js';

// Like routes (PP1.8-S08, NET-07; D-339 A-5). PUT likes, DELETE unlikes; both can be repeated. The
// likers list is limited to 60 reads an hour per member.

const TYPES: readonly LikeTargetType[] = ['post', 'project_update', 'comment'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE = 20;
const listQuery = z.object({ cursor: z.string().max(200).optional() });

export function likeRoutes(deps: {
  likes: LikeService;
  likersLimit: RequestHandler[];
  publicUrl: (key: string) => string;
  /** Whom the viewer follows and is connected with (PP1.8-S16: Follow and Connect per row). */
  relations: (viewerId: string) => Promise<{ following: Set<string>; connected: Set<string> }>;
}): Router {
  const router = Router();
  const target = (params: Record<string, unknown>) => {
    const type = String(params.targetType) as LikeTargetType;
    const id = String(params.targetId);
    if (!TYPES.includes(type) || !UUID.test(id)) throw new NotFoundError();
    return [type, id.toLowerCase()] as const;
  };

  router.put('/likes/:targetType/:targetId', socialAction, async (req, res) => {
    await deps.likes.like(req.actor, ...target(req.params));
    noContent(res);
  });
  router.delete('/likes/:targetType/:targetId', socialAction, async (req, res) => {
    await deps.likes.unlike(req.actor, ...target(req.params));
    noContent(res);
  });
  router.get(
    '/likes/:targetType/:targetId/users',
    requireAuth,
    ...deps.likersLimit,
    validate({ query: listQuery }),
    async (req, res) => {
      const { cursor } = req.valid.query as z.infer<typeof listQuery>;
      const c = cursor ? decodeCursor(cursor) : null;
      const rows = await deps.likes.likers(req.actor, ...target(req.params), {
        after: c && { at: c.createdAt, id: c.id },
        limit: PAGE + 1,
      });
      const last = rows.length > PAGE ? rows[PAGE - 1] : undefined;
      const { following, connected } = await deps.relations(req.actor.userId!);
      page(
        res,
        rows.slice(0, PAGE).map((r): LikerDto => ({
          id: r.id,
          displayName: r.displayName,
          avatarUrl: r.avatarKey ? deps.publicUrl(r.avatarKey) : null,
          following: following.has(r.id),
          connected: connected.has(r.id),
        })),
        last ? encodeCursor({ createdAt: last.at, id: last.id }) : null,
      );
    },
  );
  return router;
}
