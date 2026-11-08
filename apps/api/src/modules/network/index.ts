import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';

import { CachedBlockQuery } from './application/block-query.js';
import { BlockService } from './application/block.service.js';
import { ConnectionService } from './application/connection.service.js';
import { NetworkQueryService } from './application/network-query.service.js';
import { blockRoutes } from './http/blocks.routes.js';
import { connectionRoutes } from './http/connections.routes.js';
import { PrismaBlockRepository } from './infrastructure/prisma-block.repository.js';
import { PrismaConnectionReader } from './infrastructure/prisma-connection.reader.js';
import { PrismaConnectionRepository } from './infrastructure/prisma-connection.repository.js';

// Network module (PP1.5): blocks (S01) and connection requests (S02); lists, follows next. Others
// ask `blockQuery(container)` whether two members are blocked (profiles, notifications, later
// posts, search and messages).
export { blockCacheKey } from './application/block-query.js';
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
      }),
      requestLimit: container.rateLimit('connectionRequest'),
      publicUrl: (key) => container.storage.publicUrl(key),
    }),
  );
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
