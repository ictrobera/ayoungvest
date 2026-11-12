import type { Permission } from './project.policy.js';

// Who may do what on a team (PP1.7-S01, PRJ-10–12, D-f, D-c, D-h). The owner does everything;
// admins decide join requests, switch requests on or off and manage editors and members, but only
// the owner grants, changes or removes admin permission. Nobody removes the owner or changes their
// permission: ownership moves only when an offer is accepted. Editors and members may leave and
// write their own contribution.

type P = Permission | null;
const grantable = (to: Permission) => to !== 'owner';
/** The people an admin manages. */
const managedByAdmin = (target: Permission) => target === 'editor' || target === 'member';

export const team = {
  decideJoin: (p: P) => p === 'owner' || p === 'admin',
  toggleAccepting: (p: P) => p === 'owner' || p === 'admin',
  viewJoinRequests: (p: P) => p === 'owner' || p === 'admin',
  /** Inviting as admin is the owner's alone (D-f). */
  invite: (p: P, as: Permission) =>
    grantable(as) && (p === 'owner' || (p === 'admin' && managedByAdmin(as))),
  revokeInvite: (p: P, as: Permission) => team.invite(p, as),
  changePermission: (p: P, target: Permission, to: Permission) =>
    target !== 'owner' &&
    grantable(to) &&
    target !== to &&
    (p === 'owner' || (p === 'admin' && managedByAdmin(target) && managedByAdmin(to))),
  removeMember: (p: P, target: Permission) =>
    target !== 'owner' && (p === 'owner' || (p === 'admin' && managedByAdmin(target))),
  /** The owner transfers first (D-c); everyone else may leave at any time. */
  leave: (p: P) => p !== null && p !== 'owner',
  stepDown: (p: P) => p === 'admin',
  editOwnContribution: (p: P) => p !== null,
  offerOwnership: (p: P) => p === 'owner',
  cancelOffer: (p: P) => p === 'owner',
};

/** Who may receive an ownership offer (D-c): a verified, active teammate other than the owner. */
export const canReceiveOwnership = (target: {
  permission: Permission | null;
  emailVerified: boolean;
  active: boolean;
}) =>
  target.permission !== null &&
  target.permission !== 'owner' &&
  target.emailVerified &&
  target.active;

/** D-h: the cap counts members (owner included) and pending invitations, not join requests. */
export const teamCap = (project: { teamCapOverride: number | null }, defaultCap: number) =>
  project.teamCapOverride ?? defaultCap;
export const capReached = (usage: { members: number; pendingInvitations: number }, cap: number) =>
  usage.members + usage.pendingInvitations >= cap;

export type JoinFacts = {
  membership: P;
  /** The project is published and this member sees it (full view). */
  visible: boolean;
  accepting: boolean;
  /** The member and the owner block each other, either way (TRS-02). */
  blockedWithOwner: boolean;
  pendingRequestId: string | null;
  cooldownUntil: Date | null;
  teamFull: boolean;
};
export type JoinState =
  'member' | 'unavailable' | 'pending' | 'cooldown' | 'not_accepting' | 'team_full' | 'can_request';

/**
 * Whether a member may ask to join, in the order the Join button explains it (A-9). A project the
 * member can't see, or whose owner they block, is `unavailable`: the API answers it like a missing
 * project, so nothing is revealed.
 */
export function joinState(f: JoinFacts): JoinState {
  if (f.membership) return 'member';
  if (!f.visible || f.blockedWithOwner) return 'unavailable';
  if (f.pendingRequestId) return 'pending';
  if (f.cooldownUntil) return 'cooldown';
  if (!f.accepting) return 'not_accepting';
  if (f.teamFull) return 'team_full';
  return 'can_request';
}

export type TeammateDisplay = 'full' | 'a_team_member' | 'the_project_owner';

/**
 * How a viewer sees a teammate (D-d): with a block either way, as "A team member" (or "the project
 * owner") without a profile link. Shared work stays visible; only the person is hidden. Every list
 * of team members uses this one rule (R-2).
 */
export function teammateDisplay(
  viewerId: string | null,
  member: { userId: string; permission: Permission },
  blockedIds: ReadonlySet<string>,
): TeammateDisplay {
  if (!viewerId || member.userId === viewerId || !blockedIds.has(member.userId)) return 'full';
  return member.permission === 'owner' ? 'the_project_owner' : 'a_team_member';
}
