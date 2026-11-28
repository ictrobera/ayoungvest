import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';
import { moderationNotices } from '../moderation/index.js';

import { CachedBlockQuery } from './application/block-query.js';
import { BlockService } from './application/block.service.js';
import { ConnectionService } from './application/connection.service.js';
import { NetworkListService } from './application/network-list.service.js';
import type { FollowTargetType } from './application/network-ports.js';
import { NetworkQueryService } from './application/network-query.service.js';
import { blockRoutes } from './http/blocks.routes.js';
import { connectionRoutes } from './http/connections.routes.js';
import { networkRoutes } from './http/network.routes.js';
import { PrismaBlockRepository } from './infrastructure/prisma-block.repository.js';
import { PrismaConnectionReader } from './infrastructure/prisma-connection.reader.js';
import { PrismaConnectionRepository } from './infrastructure/prisma-connection.repository.js';
import { PrismaNetworkReader } from './infrastructure/prisma-network.reader.js';

// Network module (PP1.5): blocks (S01), connection requests (S02, S03), lists and follows (S04). Others
// ask `blockQuery(container)` whether two members are blocked (profiles, notifications, later
// posts, search and messages).
export { blockCacheKey } from './application/block-query.js';
export { registerFollowTarget } from './application/follow-targets.js';
export type { CachedBlockQuery } from './application/block-query.js';

const queries = new WeakMap<Container, CachedBlockQuery>();

/** The shared block check: one per container, so every module drops the same cache entries. */
export function blockQuery(container: Container): CachedBlockQuery {
  let query = queries.get(container);
  if (!query) {
    query = new CachedBlockQuery({
      blocks: new PrismaBlockRepository(container.prisma),
      cache: container.cache,
    });
    queries.set(container, query);
  }
  return query;
}

export function register(container: Container, router: Router): void {
  const blocks = new BlockService({
    blocks: new PrismaBlockRepository(container.prisma),
    query: blockQuery(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
  });
  router.use(blockRoutes({ blocks, publicUrl: (key) => container.storage.publicUrl(key) }));
  router.use(
    connectionRoutes({
      connections: connectionService(container),
      queries: new NetworkQueryService({
        reader: new PrismaConnectionReader(container.prisma),
        blocks: blockQuery(container),
        clock: container.clock,
        rules: connectionRules(container),
        notices: moderationNotices(container),
      }),
      requestLimit: container.rateLimit('connectionRequest'),
      publicUrl: (key) => container.storage.publicUrl(key),
    }),
  );
  router.use(
    networkRoutes({
      network: networkListService(container),
      listLimit: container.rateLimit('connectionsList'),
      publicUrl: (key) => container.storage.publicUrl(key),
    }),
  );
}

export function networkListService(container: Container): NetworkListService {
  const reader = new PrismaNetworkReader(container.prisma, newId);
  return new NetworkListService({
    reader,
    follows: reader,
    blocks: blockQuery(container),
    clock: container.clock,
  });
}

/** Followers of a person or project, without anyone in a block with `ownerId` (PP1.6-S04). */
export function followQuery(container: Container) {
  const reader = new PrismaNetworkReader(container.prisma, newId);
  const blocks = blockQuery(container);
  return {
    followers: async (
      targetType: FollowTargetType,
      targetId: string,
      ownerId: string,
      page: { after: { at: Date; id: string } | null; limit: number },
    ) => reader.followers(targetId, [...(await blocks.blockedIdsFor(ownerId))], page, targetType),
    count: async (targetType: FollowTargetType, targetId: string, ownerId: string) =>
      reader.countFollowers(targetId, [...(await blocks.blockedIdsFor(ownerId))], targetType),
    isFollowing: (followerId: string, targetType: FollowTargetType, targetId: string) =>
      reader.isFollowing(followerId, targetType, targetId),
  };
}

/** For later phases (feed, messages, mentions): block-aware connection and follow questions. */
/** When a project or organization is purged, its follows go too (PP1.6-S06). */
export async function deleteFollowsOf(
  container: Container,
  targetType: FollowTargetType,
  targetId: string,
): Promise<void> {
  await container.prisma.follow.deleteMany({ where: { targetType, targetId } });
}

export function connectionQuery(container: Container) {
  const reader = new PrismaNetworkReader(container.prisma, newId);
  const blocks = blockQuery(container);
  return {
    areConnected: async (a: string, b: string) =>
      !(await blocks.blockedEither(a, b)) && (await reader.areConnected(a, b)),
    connectedIds: async (userId: string) => {
      const hidden = await blocks.blockedIdsFor(userId);
      return (await reader.connectedIds(userId)).filter((id) => !hidden.has(id));
    },
  };
}

const connectionRules = ({ config: c }: Container) => ({
  pendingLimit: c.CONNECTION_PENDING_LIMIT,
  dailyLimit: c.CONNECTION_DAILY_LIMIT,
  dailyWindowHours: c.CONNECTION_DAILY_WINDOW_HOURS,
  expiryDays: c.CONNECTION_REQUEST_EXPIRY_DAYS,
  cooldownDays: c.CONNECTION_DECLINE_COOLDOWN_DAYS,
});

export function connectionService(container: Container): ConnectionService {
  return new ConnectionService({
    connections: new PrismaConnectionRepository(container.prisma, newId),
    blocks: blockQuery(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    newId,
    rules: connectionRules(container),
  });
}
