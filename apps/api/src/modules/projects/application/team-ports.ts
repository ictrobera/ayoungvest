import type { JoinRequestStatus } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import type { Permission } from '../domain/project.policy.js';

// What the team services need from storage (PP1.7). Writes run inside the caller's transaction,
// after the project row is locked, so cap counts and "one pending per key" hold under load.

export type JoinRequestRow = {
  id: string;
  projectId: string;
  userId: string;
  roleTitle: string;
  message: string | null;
  status: JoinRequestStatus;
  declineNote: string | null;
  /** Set by moderation (PP1.11-S02c): a hidden or removed note is no longer shown (D-455). */
  messageStatus?: 'visible' | 'hidden' | 'removed';
  declineNoteStatus?: 'visible' | 'hidden' | 'removed';
  createdAt: Date;
  respondedAt: Date | null;
};

export type JoinRequestListRow = JoinRequestRow & {
  member: { id: string; displayName: string; avatarKey: string | null };
};

export interface TeamRepository {
  findRequest(tx: Tx, id: string): Promise<JoinRequestRow | null>;
  /** The member's requests on a project, newest first (for the pending one and the cooldown). */
  requestsBy(tx: Tx | null, projectId: string, userId: string): Promise<JoinRequestRow[]>;
  /** A-2: an expired pending row gives its key up before a new one is written. */
  releaseExpiredKey(tx: Tx, activeKey: string, createdBefore: Date): Promise<void>;
  insertRequest(tx: Tx, row: JoinRequestRow & { activeKey: string }): Promise<void>;
  answerRequest(
    tx: Tx,
    id: string,
    answer: {
      status: Exclude<JoinRequestStatus, 'pending'>;
      at: Date;
      by: string | null;
      declineNote?: string | null;
    },
  ): Promise<void>;
  /**
   * Pending requests (sent after `since`) or the history: answered after `historyFrom`, or expired
   * (sent at or before `since` and after `expiredSince`, so they ended within the window).
   */
  listRequests(
    projectId: string,
    kind: 'pending' | 'history',
    window: { since: Date; historyFrom: Date; expiredSince: Date },
  ): Promise<JoinRequestListRow[]>;
  /** D-h: members (owner included) and pending invitations sent after `invitationsSince`. */
  usage(
    tx: Tx | null,
    projectId: string,
    invitationsSince: Date,
  ): Promise<{ members: number; pendingInvitations: number }>;
  addMember(
    tx: Tx,
    member: {
      projectId: string;
      userId: string;
      permission: Permission;
      roleTitle: string | null;
      at: Date;
    },
  ): Promise<void>;
  // PP1.7-S04: the accepting switch, closures and the daily job.
  /** Open requests on a project: pending and sent after `since`. */
  openRequests(tx: Tx, projectId: string, since: Date): Promise<JoinRequestRow[]>;
  /** D-g: closed with the neutral "no longer accepting" reason; keys released. */
  closeRequests(
    tx: Tx,
    ids: readonly string[],
    at: Date,
    reason?: 'no_longer_accepting' | 'blocked',
  ): Promise<void>;
  /** PP1.7-S07: `userId`'s pending requests on projects `ownerId` owns. */
  pendingRequestsToOwner(tx: Tx, ownerId: string, userId: string): Promise<JoinRequestRow[]>;
  setAccepting(tx: Tx, projectId: string, accepting: boolean): Promise<void>;
  /** Open requests sent within [from, to) that haven't had the owner's reminder yet. */
  reminderDue(from: Date, to: Date, limit: number): Promise<JoinRequestRow[]>;
  markReminded(tx: Tx, id: string, at: Date): Promise<boolean>;
  /** Pending requests sent at or before `before` whose requester wasn't told yet. */
  expiredUnnotified(before: Date, limit: number): Promise<JoinRequestRow[]>;
  /** Marks the expiry notice sent and releases the key (A-2); false if someone got there first. */
  markExpired(tx: Tx, id: string, at: Date): Promise<boolean>;
  /** D-e: answered before `answeredBefore`, or pending and sent before `sentBefore`. */
  deleteHistory(answeredBefore: Date, sentBefore: Date, limit: number): Promise<number>;
  /** The owner and admins: who decides join requests. */
  deciders(tx: Tx | null, projectId: string): Promise<string[]>;
}
