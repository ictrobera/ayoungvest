import type { Tx } from '../../../shared/application/ports.js';
import type { ChainPosition, ChainedRow } from '../domain/audit-chain.js';

// Ports of the audit module (PP1.2-S01).

export type StoredAuditRow = ChainedRow & { id: string };

export type AuditFilters = {
  actorId?: string | undefined;
  targetType?: string | undefined;
  targetId?: string | undefined;
  action?: string | undefined;
};

export interface AuditRepository {
  /**
   * Locks the chain head for the rest of `tx` (a row lock: concurrent writers wait here) and
   * returns the newest entry's position. `at` is stored as the lock time.
   */
  lockHead(tx: Tx, at: Date): Promise<ChainPosition>;
  /** Inserts the row and moves the head to it, inside the caller's transaction. */
  append(tx: Tx, row: StoredAuditRow): Promise<void>;
  /** The head as stored, without locking. */
  head(): Promise<ChainPosition>;
  /** Up to `limit` rows with seq > afterSeq, oldest first. */
  readAfter(afterSeq: bigint, limit: number): Promise<StoredAuditRow[]>;
  /** Entries about a user (target) and by a user (actor), for the admin user detail (PP1.2-S02). */
  countsForUser(userId: string): Promise<{ onUser: number; byUser: number }>;
  /** Newest first; rows with seq < beforeSeq when given. */
  list(
    filters: AuditFilters,
    beforeSeq: bigint | undefined,
    limit: number,
  ): Promise<StoredAuditRow[]>;
}
