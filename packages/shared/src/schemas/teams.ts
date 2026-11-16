import { z } from 'zod';

import { limits } from '../constants/limits.js';

// Project team contracts (PP1.7-S01, PRJ-10–12, PRF-03, your P1.7 decisions D-b–D-i, D-321).
// Join requests, invitations and ownership offers; who is on the team and with which permission.

const t = limits.team;
const id = z.string().min(1).max(64);
const required = (max: number) => z.string().trim().min(1, 'REQUIRED').max(max, 'TOO_LONG');
/** Optional text: trimmed; empty means none (null). */
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, 'TOO_LONG')
    .transform((value) => value || null)
    .nullable()
    .default(null);

/** What a teammate may do (D-f). The owner is one person; ownership moves only by an offer (D-c). */
export const TEAM_PERMISSIONS = ['owner', 'admin', 'editor', 'member'] as const;
export type TeamPermission = (typeof TEAM_PERMISSIONS)[number];
/** The permissions an invitation or a permission change can give. */
export const GRANTABLE_PERMISSIONS = ['admin', 'editor', 'member'] as const;
export type GrantablePermission = (typeof GRANTABLE_PERMISSIONS)[number];

export const JOIN_REQUEST_STATUSES = [
  'pending',
  'accepted',
  'declined',
  'withdrawn',
  'closed',
] as const;
export type JoinRequestStatus = (typeof JOIN_REQUEST_STATUSES)[number];
export const INVITATION_STATUSES = ['pending', 'accepted', 'declined', 'revoked'] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];
export const OWNERSHIP_OFFER_STATUSES = ['pending', 'accepted', 'cancelled', 'expired'] as const;
export type OwnershipOfferStatus = (typeof OWNERSHIP_OFFER_STATUSES)[number];

/** PRJ-10: ask to join with the role you'd take, and an optional message. */
export const joinRequestSchema = z.object({
  roleTitle: required(t.roleTitleMax),
  message: optional(t.joinMessageMax),
});
export type JoinRequestInput = z.input<typeof joinRequestSchema>;

/** D-b, A-1: the decline is neutral; the team may add a short, polite note. */
export const declineJoinSchema = z.object({ note: optional(t.declineNoteMax) });

/** D-g: switching requests off can close the pending ones (neutral notice) or keep them. */
export const acceptingJoinSchema = z.object({
  accepting: z.boolean(),
  closePending: z.boolean().default(false),
});

/** PRJ-12: invite a member as admin (owner only, D-f), editor or member. */
export const invitationSchema = z.object({
  inviteeId: id,
  permission: z.enum(GRANTABLE_PERMISSIONS),
  roleTitle: optional(t.roleTitleMax),
});
export type InvitationInput = z.input<typeof invitationSchema>;

/**
 * Inviting by exact email (PP1.9-S05, your decision D-d): the answer is always the same
 * ("Invitation sent if this address belongs to an eligible AyoungVest member"), so it never shows
 * whether the address is registered. A matching eligible member gets the normal invitation.
 */
export const emailInvitationSchema = z.object({
  email: z.string().trim().toLowerCase().max(254, 'EMAIL_INVALID').pipe(z.email('EMAIL_INVALID')),
  permission: z.enum(GRANTABLE_PERMISSIONS),
  roleTitle: optional(t.roleTitleMax),
});
export type EmailInvitationInput = z.input<typeof emailInvitationSchema>;
export type EmailInvitationResultDto = { status: 'sent_if_eligible' };

/**
 * Finding someone to invite until people search arrives in P1.9 (D-321, A-10): a full email
 * address finds any verified member; a name searches only the inviter's own connections.
 */
export const inviteLookupSchema = z.union([
  z.object({
    email: z.string().trim().toLowerCase().max(254, 'EMAIL_INVALID').pipe(z.email('EMAIL_INVALID')),
  }),
  z.object({ name: z.string().trim().min(2).max(80) }),
]);

export const changePermissionSchema = z.object({ permission: z.enum(GRANTABLE_PERMISSIONS) });
/** Each member writes their own role title and contribution (PRF-03). */
export const contributionSchema = z.object({
  roleTitle: optional(t.roleTitleMax),
  contribution: optional(t.contributionMax),
});
/** D-i: the member hides the project from their own profile. */
export const profileVisibilitySchema = z.object({ hiddenOnProfile: z.boolean() });
/** D-c: only verified, active teammates can be offered ownership. */
export const ownershipOfferSchema = z.object({ toUserId: id });
/** D-h, A-8: a platform admin's team cap for one project; null goes back to the default. */
export const teamCapSchema = z.object({
  cap: z.number().int().min(1).max(1000).nullable(),
  reason: z.string().trim().min(5).max(500),
});

export const projectMemberParamsSchema = z.object({ id, userId: id });
export const teamItemParamsSchema = z.object({ id, itemId: id });

/** A-9: what the Join button shows for this member. */
export type JoinStatusDto = {
  state: 'can_request' | 'pending' | 'cooldown' | 'not_accepting' | 'team_full' | 'member';
  requestId: string | null;
  /** While cooling down: when a new request is possible. */
  until: string | null;
  /** While cooling down: the team's optional note with the decline (A-1); never who declined. */
  declineNote: string | null;
};

export const joinRequestsQuerySchema = z.object({
  status: z.enum(['pending', 'history']).default('pending'),
});

/** One join request as the owner and admins see it (PP1.7-S02). */
export type JoinRequestDto = {
  id: string;
  member: { id: string; displayName: string; avatarUrl: string | null };
  roleTitle: string;
  message: string | null;
  status: JoinRequestStatus | 'expired';
  createdAt: string;
  expiresAt: string;
  respondedAt: string | null;
};

// Invitations and members (PP1.7-S05).
export const teamInvitationsQuerySchema = joinRequestsQuerySchema;
/** Left out: unchanged. Empty text: cleared. */
const edit = (max: number) =>
  z
    .string()
    .trim()
    .max(max, 'TOO_LONG')
    .transform((value) => value || null)
    .nullable()
    .optional();
export const memberUpdateSchema = z
  .object({
    permission: z.enum(GRANTABLE_PERMISSIONS).optional(),
    roleTitle: edit(t.roleTitleMax),
    contribution: edit(t.contributionMax),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), 'EMPTY');

type Person = { id: string; displayName: string; avatarUrl: string | null };

/** An invitation as the team sees it (pending, or answered within 90 days). */
export type TeamInvitationDto = {
  id: string;
  invitee: Person;
  permission: GrantablePermission;
  roleTitle: string | null;
  status: InvitationStatus | 'expired';
  createdAt: string;
  expiresAt: string;
};
/** An invitation as the invitee sees it under "Invitations". */
export type MyInvitationDto = {
  id: string;
  project: { id: string; title: string };
  permission: GrantablePermission;
  roleTitle: string | null;
  status: InvitationStatus | 'expired';
  createdAt: string;
  expiresAt: string;
};
/**
 * One teammate (D-d): with a block either way, `person` is null and `shownAs` says how to name
 * them ("A team member", "the project owner"), with no profile link.
 */
export type TeamMemberDto = {
  person: Person | null;
  shownAs: 'person' | 'a_team_member' | 'the_project_owner';
  permission: TeamPermission;
  roleTitle: string | null;
  contribution: string | null;
  joinedAt: string;
};
/** A-10, D-321: who an inviter may invite. */
export type InviteCandidateDto = Person & { onTeam: boolean; invited: boolean };

/** An open ownership offer (PP1.7-S06, D-c): for the owner's team page and the recipient's inbox. */
export type OwnershipOfferDto = {
  id: string;
  project: { id: string; title: string };
  from: Person;
  to: Person;
  createdAt: string;
  expiresAt: string;
};

/** PRF-03 (PP1.7-S07): a project on a member's profile. `hiddenOnProfile` only on their own view. */
export type ProfileProjectDto = {
  project: { id: string; title: string; summary: string };
  permission: TeamPermission;
  roleTitle: string | null;
  contribution: string | null;
  archived: boolean;
  hiddenOnProfile?: boolean;
};
