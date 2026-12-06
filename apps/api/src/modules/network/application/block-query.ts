import type { Cache } from '../../../shared/application/ports.js';

import type { BlockRepository } from './ports.js';

// Who is blocked from whom (PP1.5-S01, TRS-02, A-2). Each member's block relationships (both
// directions) are cached for a minute and dropped for both people on every block and unblock. The
// cache fails open on errors, so a cache failure reads the database: blocks never fail open.

// Short: a read that overlaps a block could re-cache the old list just after it was dropped.
const TTL_SEC = 60;
export const blockCacheKey = (userId: string) => `blocks:${userId}`;

export class CachedBlockQuery {
  constructor(private readonly deps: { blocks: BlockRepository; cache: Cache }) {}

  async blockedIdsFor(userId: string): Promise<ReadonlySet<string>> {
    const { cache, blocks } = this.deps;
    const cached = await cache.get<string[]>(blockCacheKey(userId));
    if (cached) return new Set(cached);
    const ids = await blocks.relatedIds(userId);
    await cache.set(blockCacheKey(userId), ids, TTL_SEC);
    return new Set(ids);
  }

  /** Either blocks the other. */
  async blockedEither(userA: string, userB: string): Promise<boolean> {
    if (userA === userB) return false;
    return (await this.blockedIdsFor(userA)).has(userB);
  }

  async forget(...userIds: string[]): Promise<void> {
    for (const id of userIds) await this.deps.cache.del(blockCacheKey(id));
  }
}
