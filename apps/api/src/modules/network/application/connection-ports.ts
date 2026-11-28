import type { ReportReason } from '@ayoungvest/shared';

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
  /** S03: the connection-created follows between the pair; follows people added stay. */
  deleteConnectionFollows(tx: Tx, a: string, b: string): Promise<void>;
}

// Read side (PP1.5-S03).

export type MemberSummary = { id: string; displayName: string; avatarKey: string | null };
/** A note moderators hid or removed (PP1.11-S02c): the recipient no longer sees it (D-455). */
export type NoteStatus = 'visible' | 'hidden' | 'removed';
export type RequestListRow = ConnectionRow & {
  note: string | null;
  noteStatus: NoteStatus;
  other: MemberSummary;
};

/** The reason and action behind the writer's notice (S02c); provided by moderation. */
export interface NoteNotices {
  latest(
    targetType: 'connection_request_note',
    ids: readonly string[],
  ): Promise<Map<string, { reasonCode: ReportReason | null; actionId: string }>>;
}
export type Page = { after: { at: Date; id: string } | null; limit: number };

export interface ConnectionReader {
  /** Requests to the user that aren't held, declined or created before `since` (expired). */
  incoming(userId: string, since: Date, page: Page): Promise<RequestListRow[]>;
  /** The user's own requests that are still pending or declined (shown as pending or expired). */
  outgoing(userId: string, page: Page): Promise<RequestListRow[]>;
  pair(a: string, b: string): Promise<ConnectionRow | null>;
  /** Which of the two follows the other. */
  follows(a: string, b: string): Promise<{ aFollowsB: boolean; bFollowsA: boolean }>;
  /** Requests that still exist, for the notification links. */
  existingRequests(ids: readonly string[]): Promise<Set<string>>;
  /** Active members with a live profile, for the notification links. */
  activeMembers(ids: readonly string[]): Promise<Set<string>>;
}
