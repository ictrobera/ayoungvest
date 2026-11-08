import {
  followParamsSchema,
  pageQuerySchema,
  userIdParamsSchema,
  type FollowerDto,
  type MemberSummaryDto,
  type MutualConnectionsDto,
  type NetworkCountsDto,
} from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { decodeCursor, encodeCursor, noContent, ok, page } from '../../../shared/http/respond.js';
import type { MemberSummary, Page } from '../application/connection-ports.js';
import type { NetworkListService } from '../application/network-list.service.js';
import type { Listed } from '../application/network-ports.js';

// Network list and follow routes (PP1.5-S04, NET-02, NET-04, A-5, A-6): counts for anyone who can
// see the profile, the connections list for the member and their connections, mutual connections
// for members, follows, and my following and followers (lists rate-limited).

const PAGE = 20;
type UserParams = z.infer<typeof userIdParamsSchema>;
type FollowParams = z.infer<typeof followParamsSchema>;

export function networkRoutes(deps: {
  network: NetworkListService;
  listLimit: RequestHandler[];
  publicUrl: (key: string) => string;
}): Router {
  const router = Router();
  const { network } = deps;
  const summary = (m: MemberSummary): MemberSummaryDto => ({
    id: m.id,
    displayName: m.displayName,
    avatarUrl: m.avatarKey ? deps.publicUrl(m.avatarKey) : null,
  });
  const pageOf = (cursor: string | undefined): Page => {
    const after = cursor ? decodeCursor(cursor) : null;
    return { after: after && { at: after.createdAt, id: after.id }, limit: PAGE + 1 };
  };
  const nextCursor = (rows: Listed[]) => {
    const last = rows.length > PAGE ? rows[PAGE - 1] : undefined;
    return last ? encodeCursor({ createdAt: last.at, id: last.cursorId }) : null;
  };
  const list = [
    requireAuth,
    ...deps.listLimit,
    validate({ params: userIdParamsSchema, query: pageQuerySchema }),
  ];

  router.get(
    '/users/:userId/network-counts',
    validate({ params: userIdParamsSchema }),
    async (req, res) => {
      const counts: NetworkCountsDto = await network.counts(
        req.actor,
        (req.valid.params as UserParams).userId,
      );
      ok(res, counts);
    },
  );

  router.get('/users/:userId/connections', ...list, async (req, res) => {
    const { cursor } = req.valid.query as z.infer<typeof pageQuerySchema>;
    const rows = await network.connections(
      req.actor,
      (req.valid.params as UserParams).userId,
      pageOf(cursor),
    );
    page(res, rows.slice(0, PAGE).map(summary), nextCursor(rows));
  });

  router.get('/users/:userId/mutual-connections', ...list, async (req, res) => {
    const { total, members } = await network.mutuals(
      req.actor,
      (req.valid.params as UserParams).userId,
    );
    const body: MutualConnectionsDto = { total, members: members.map(summary) };
    ok(res, body);
  });

  router.put(
    '/follows/:targetType/:targetId',
    socialAction,
    validate({ params: followParamsSchema }),
    async (req, res) => {
      const { targetType, targetId } = req.valid.params as FollowParams;
      await network.follow(req.actor, targetType, targetId);
      noContent(res);
    },
  );

  router.delete(
    '/follows/:targetType/:targetId',
    socialAction,
    validate({ params: followParamsSchema }),
    async (req, res) => {
      const { targetType, targetId } = req.valid.params as FollowParams;
      await network.unfollow(req.actor, targetType, targetId);
      noContent(res);
    },
  );

  router.get(
    '/me/following',
    requireAuth,
    ...deps.listLimit,
    validate({ query: pageQuerySchema }),
    async (req, res) => {
      const { cursor } = req.valid.query as z.infer<typeof pageQuerySchema>;
      const rows = await network.following(req.actor.userId!, pageOf(cursor));
      page(res, rows.slice(0, PAGE).map(summary), nextCursor(rows));
    },
  );

  router.get(
    '/me/followers',
    requireAuth,
    ...deps.listLimit,
    validate({ query: pageQuerySchema }),
    async (req, res) => {
      const { cursor } = req.valid.query as z.infer<typeof pageQuerySchema>;
      const rows = await network.followers(req.actor.userId!, pageOf(cursor));
      const items: FollowerDto[] = rows
        .slice(0, PAGE)
        .map((r) => ({ ...summary(r), following: r.following, connected: r.connected }));
      page(res, items, nextCursor(rows));
    },
  );

  router.delete(
    '/me/followers/:userId',
    socialAction,
    validate({ params: userIdParamsSchema }),
    async (req, res) => {
      await network.removeFollower(req.actor.userId!, (req.valid.params as UserParams).userId);
      noContent(res);
    },
  );

  return router;
}
