import type { Tx } from '../../../shared/application/ports.js';

// Ports of the network module (PP1.5-S01: blocks; S02–S03 add connections and follows).

export type BlockedMember = {
  id: string;
  displayName: string;
  avatarKey: string | null;
  blockedAt: Date;
};

export interface BlockRepository {
  userExists(userId: string): Promise<boolean>;
  /** Idempotent; true when the block is new. */
  insert(tx: Tx, blockerId: string, blockedId: string, at: Date): Promise<boolean>;
  /** True when a block was removed. */
  delete(tx: Tx, blockerId: string, blockedId: string): Promise<boolean>;
  /** The pair's connection row (any status) and every follow between them, both ways. */
  deletePairLinks(tx: Tx, a: string, b: string): Promise<void>;
  /** Everyone in a block relationship with the user, either direction. */
  relatedIds(userId: string): Promise<string[]>;
  /** People the user blocked, newest first (keyset on blocked-at, then id). */
  listBlockedBy(
    userId: string,
    after: { at: Date; id: string } | null,
    limit: number,
  ): Promise<BlockedMember[]>;
}
