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
  /** The owner and admins: who decides join requests. */
  deciders(tx: Tx | null, projectId: string): Promise<string[]>;
}
