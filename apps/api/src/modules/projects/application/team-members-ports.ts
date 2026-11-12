import type { InvitationStatus } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import type { Permission } from '../domain/project.policy.js';

// Invitations, members and the invite lookup in storage (PP1.7-S05). Writes run in the caller's
// transaction after the project row is locked.

export type Person = { id: string; displayName: string; avatarKey: string | null };

export type InvitationRow = {
  id: string;
  projectId: string;
  inviteeId: string;
  invitedBy: string;
  permission: Exclude<Permission, 'owner'>;
  roleTitle: string | null;
  status: InvitationStatus;
  createdAt: Date;
  respondedAt: Date | null;
};

export type MemberRow = {
  userId: string;
  permission: Permission;
  roleTitle: string | null;
  contribution: string | null;
  joinedAt: Date;
};

export type HistoryWindow = { since: Date; historyFrom: Date; expiredSince: Date };

export interface TeamMembersRepository {
  findInvitation(tx: Tx | null, id: string): Promise<InvitationRow | null>;
  invitationsFor(tx: Tx, projectId: string, inviteeId: string): Promise<InvitationRow[]>;
  releaseExpiredKey(tx: Tx, activeKey: string, createdBefore: Date): Promise<void>;
  insertInvitation(tx: Tx, row: InvitationRow & { activeKey: string }): Promise<void>;
  answerInvitation(
    tx: Tx,
    id: string,
    status: Exclude<InvitationStatus, 'pending'>,
    at: Date,
  ): Promise<void>;
  /** Pending (sent after `since`) or the history, as for join requests. */
  projectInvitations(
    projectId: string,
    kind: 'pending' | 'history',
    window: HistoryWindow,
  ): Promise<(InvitationRow & { invitee: Person })[]>;
  /** The invitee's invitations on projects that aren't deleted (pending and history). */
  myInvitations(
    userId: string,
    window: HistoryWindow,
  ): Promise<(InvitationRow & { project: { id: string; title: string } })[]>;
  /** Pending invitations sent at or before `before` whose invitee wasn't told yet. */
  invitationsExpiredUnnotified(before: Date, limit: number): Promise<InvitationRow[]>;
  markInvitationExpired(tx: Tx, id: string, at: Date): Promise<boolean>;
  deleteInvitationHistory(answeredBefore: Date, sentBefore: Date, limit: number): Promise<number>;

  member(tx: Tx | null, projectId: string, userId: string): Promise<MemberRow | null>;
  /** Owner first, then by joining date. */
  members(projectId: string): Promise<(MemberRow & { person: Person })[]>;
  updateMember(
    tx: Tx,
    projectId: string,
    userId: string,
    patch: Partial<Pick<MemberRow, 'permission' | 'roleTitle' | 'contribution'>>,
  ): Promise<void>;
  removeMember(tx: Tx, projectId: string, userId: string): Promise<void>;
  /** PP1.7-S07: pending invitations where one of the two invited the other. */
  pendingInvitationsBetween(tx: Tx, a: string, b: string): Promise<InvitationRow[]>;
  /** D-i: the member's own "hide from my profile"; false when they aren't on the team. */
  setHiddenOnProfile(projectId: string, userId: string, hidden: boolean): Promise<boolean>;
  /** Verified, active members only (A-10). */
  verifiedByEmail(emailNormalized: string): Promise<Person | null>;
  connectionsNamed(userId: string, name: string, limit: number): Promise<Person[]>;
  isInvitable(userId: string): Promise<boolean>;
}
