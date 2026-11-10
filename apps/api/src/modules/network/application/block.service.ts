import type { EventPublisher, TransactionRunner } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { NotFoundError, ValidationError } from '../../../shared/domain/errors.js';

import type { CachedBlockQuery } from './block-query.js';
import type { BlockedMember, BlockRepository } from './ports.js';

// Blocking (PP1.5-S01, TRS-02, A-1). One transaction: the block, and the pair's connection or
// request and follows both ways are deleted. Nobody is notified. Unblocking restores visibility
// only; nothing deleted comes back. Hidden profiles can be blocked: the account must just exist.

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    UserBlocked: { blockerId: string; blockedId: string };
    UserUnblocked: { blockerId: string; blockedId: string };
  }
}

export class BlockService {
  constructor(
    private readonly deps: {
      blocks: BlockRepository;
      query: CachedBlockQuery;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
    },
  ) {}

  async block(blockerId: string, blockedId: string): Promise<void> {
    const { blocks, tx, events, clock, query } = this.deps;
    if (blockerId === blockedId) throw new ValidationError({ userId: ['SELF'] });
    if (!(await blocks.userExists(blockedId))) throw new NotFoundError('PROFILE_NOT_FOUND');
    await tx.run(async (t) => {
      if (!(await blocks.insert(t, blockerId, blockedId, clock.now()))) return;
      await blocks.deletePairLinks(t, blockerId, blockedId);
      await events.publish(t, { type: 'UserBlocked', payload: { blockerId, blockedId } });
    });
    await query.forget(blockerId, blockedId);
  }

  async unblock(blockerId: string, blockedId: string): Promise<void> {
    const { blocks, tx, events, query } = this.deps;
    await tx.run(async (t) => {
      if (!(await blocks.delete(t, blockerId, blockedId))) return;
      await events.publish(t, { type: 'UserUnblocked', payload: { blockerId, blockedId } });
    });
    await query.forget(blockerId, blockedId);
  }

  listMine(
    userId: string,
    after: { at: Date; id: string } | null,
    limit: number,
  ): Promise<BlockedMember[]> {
    return this.deps.blocks.listBlockedBy(userId, after, limit);
  }
}
