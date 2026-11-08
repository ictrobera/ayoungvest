import type { Router } from 'express';

import type { Container } from '../../container.js';

import { CachedBlockQuery } from './application/block-query.js';
import { BlockService } from './application/block.service.js';
import { blockRoutes } from './http/blocks.routes.js';
import { PrismaBlockRepository } from './infrastructure/prisma-block.repository.js';

// Network module (PP1.5): blocks (S01); connections and follows follow in S02–S03. Other modules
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
}
