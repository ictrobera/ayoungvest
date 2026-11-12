import type { EventPublisher, Tx, TransactionRunner } from '../../../shared/application/ports.js';
import type { Actor } from '../../../shared/domain/actor.js';
import type { Clock } from '../../../shared/domain/clock.js';

import type { AuthorRecord } from './ports.js';

// Likes (PP1.8-S08, NET-07, NOT-01, TRS-02; D-339 A-5; D-352). Verified members like posts,
// updates and comments they may see; liking twice or unliking something not liked changes
// nothing. The counter moves in the same transaction as the like. The likers list leaves out
// anyone in a block with the reader.

export type LikeTargetType = 'post' | 'project_update' | 'comment';

declare module '../../../shared/application/events.js' {
  interface DomainEventMap {
    LikeCreated: {
      targetType: LikeTargetType;
      targetId: string;
      likerId: string;
      authorId: string;
    };
    LikeRemoved: {
      targetType: LikeTargetType;
      targetId: string;
      likerId: string;
      authorId: string;
    };
  }
}

export interface LikeRepository {
  /** True when a like was added (false: it was already there). */
  add(tx: Tx, userId: string, type: LikeTargetType, id: string, at: Date): Promise<boolean>;
  /** True when a like was removed. */
  remove(tx: Tx, userId: string, type: LikeTargetType, id: string): Promise<boolean>;
  likers(
    type: LikeTargetType,
    id: string,
    exclude: readonly string[],
    page: { after: { at: Date; id: string } | null; limit: number },
  ): Promise<(AuthorRecord & { at: Date })[]>;
}

export class LikeService {
  constructor(
    private readonly deps: {
      likes: LikeRepository;
      /** The item's author when the reader may see it; throws the item's "not found" otherwise. */
      visible: (reader: Actor, type: LikeTargetType, id: string) => Promise<{ authorId: string }>;
      blockedIdsFor: (userId: string) => Promise<ReadonlySet<string>>;
      tx: TransactionRunner;
      events: EventPublisher;
      clock: Clock;
    },
  ) {}

  async like(actor: Actor, type: LikeTargetType, id: string): Promise<void> {
    const { authorId } = await this.deps.visible(actor, type, id);
    const likerId = actor.userId!;
    await this.deps.tx.run(async (t) => {
      if (!(await this.deps.likes.add(t, likerId, type, id, this.deps.clock.now()))) return;
      await this.deps.events.publish(t, {
        type: 'LikeCreated',
        payload: { targetType: type, targetId: id, likerId, authorId },
      });
    });
  }

  async unlike(actor: Actor, type: LikeTargetType, id: string): Promise<void> {
    const { authorId } = await this.deps.visible(actor, type, id);
    const likerId = actor.userId!;
    await this.deps.tx.run(async (t) => {
      if (!(await this.deps.likes.remove(t, likerId, type, id))) return;
      await this.deps.events.publish(t, {
        type: 'LikeRemoved',
        payload: { targetType: type, targetId: id, likerId, authorId },
      });
    });
  }

  /** Newest first; nobody in a block with the reader. */
  async likers(
    actor: Actor,
    type: LikeTargetType,
    id: string,
    page: { after: { at: Date; id: string } | null; limit: number },
  ) {
    await this.deps.visible(actor, type, id);
    const blocked = await this.deps.blockedIdsFor(actor.userId!);
    return this.deps.likes.likers(type, id, [...blocked], page);
  }
}
