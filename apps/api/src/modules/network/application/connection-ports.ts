import type { Tx } from '../../../shared/application/ports.js';
import type { ConnectionRow, ConnectionStatus } from '../domain/connection.js';

// Connection persistence (PP1.5-S02).

export type NewRequest = {
  id: string;
  requesterId: string;
  addresseeId: string;
  note: string | null;
  held: boolean;
  at: Date;
};

export interface ConnectionRepository {
  /** An active member with a live profile (requesters are verified members, so members-only shows). */
  canBeAsked(userId: string): Promise<boolean>;
  /** Serializes one member's requests (an update takes a row lock), for race-safe limits. */
  lockMember(tx: Tx, userId: string): Promise<void>;
  findPair(tx: Tx, a: string, b: string): Promise<ConnectionRow | null>;
  findById(tx: Tx, id: string): Promise<ConnectionRow | null>;
  /** Inserts the pair row unless another request created it meanwhile; true when inserted. */
  insert(tx: Tx, request: NewRequest): Promise<boolean>;
  /** Reuses the pair row for a new request from `requesterId`. */
  reopen(tx: Tx, id: string, request: NewRequest): Promise<void>;
  setStatus(
    tx: Tx,
    id: string,
    status: ConnectionStatus,
    at: Date,
    extra?: { declinedAt?: Date },
  ): Promise<void>;
  countLivePending(tx: Tx, requesterId: string, since: Date): Promise<number>;
  logRequest(tx: Tx, id: string, requesterId: string, at: Date): Promise<void>;
  sentSince(
    tx: Tx,
    requesterId: string,
    since: Date,
  ): Promise<{ count: number; oldest: Date | null }>;
  /** Follows of the other person, `source: connection`, unless one exists (kept as it is). */
  followEachOther(
    tx: Tx,
    follows: { followerId: string; targetId: string }[],
    at: Date,
  ): Promise<void>;
}
