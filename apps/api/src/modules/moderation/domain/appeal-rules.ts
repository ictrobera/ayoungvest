import type { ModerationAction, PlatformRole } from '@ayoungvest/shared';

import { highestRole } from './roles.js';

// Appeals (PP1.11-S01b; TRS-05, D-e, D-449 answers 5 and 6). One per action, within
// APPEAL_WINDOW_DAYS of the action, also after a suspension has ended. The person who acted never
// decides it: a moderator's action → another moderator or an admin; an admin's action → another
// admin. Only when nobody else is eligible may the actor decide, as a "self-review", which the
// services mark in the case and record in the audit log.

const DAY_MS = 86_400_000;
const APPEALABLE: readonly ModerationAction[] = [
  'hide_content',
  'remove_content',
  'warn_user',
  'suspend_user',
  'ban_user',
];

export const isAppealable = (action: ModerationAction): boolean => APPEALABLE.includes(action);

export type AppealRefusal =
  'NOT_APPEALABLE' | 'NOT_YOURS' | 'ALREADY_APPEALED' | 'REVERSED' | 'WINDOW_CLOSED';

export function canAppeal(input: {
  action: ModerationAction;
  actionAt: Date;
  /** The person the action affected. */
  subjectUserId: string | null;
  appellantId: string;
  alreadyAppealed: boolean;
  reversed: boolean;
  now: Date;
  windowDays: number;
}): { ok: true } | { ok: false; reason: AppealRefusal } {
  if (!isAppealable(input.action)) return { ok: false, reason: 'NOT_APPEALABLE' };
  if (input.subjectUserId !== input.appellantId) return { ok: false, reason: 'NOT_YOURS' };
  if (input.alreadyAppealed) return { ok: false, reason: 'ALREADY_APPEALED' };
  if (input.reversed) return { ok: false, reason: 'REVERSED' };
  if (input.now.getTime() > input.actionAt.getTime() + input.windowDays * DAY_MS) {
    return { ok: false, reason: 'WINDOW_CLOSED' };
  }
  return { ok: true };
}

export const appealReviewDue = (createdAt: Date, reviewTargetDays: number): Date =>
  new Date(createdAt.getTime() + reviewTargetDays * DAY_MS);

/** The roles that may decide an appeal against an action by someone of `actorRole`. */
export const reviewerRoles = (actorRole: PlatformRole): readonly PlatformRole[] =>
  actorRole === 'admin' ? ['admin'] : ['moderator', 'admin'];

export type StaffMember = { id: string; roles: readonly string[] };

/**
 * May `reviewer` decide the appeal? `staff` is everyone who now holds a staff role, to know
 * whether anyone other than the actor is eligible. Nobody decides their own appeal.
 */
export function canReview(input: {
  reviewer: StaffMember;
  actorId: string;
  actorRole: PlatformRole;
  appellantId: string;
  staff: readonly StaffMember[];
}): { ok: true; selfReview: boolean } | { ok: false } {
  const eligible = (person: StaffMember) =>
    person.id !== input.appellantId &&
    reviewerRoles(input.actorRole).includes(highestRole(person.roles));
  if (!eligible(input.reviewer)) return { ok: false };
  if (input.reviewer.id !== input.actorId) return { ok: true, selfReview: false };
  // Only an admin may review their own action, and only when nobody else can (D-491).
  if (highestRole(input.reviewer.roles) !== 'admin') return { ok: false };
  const someoneElse = input.staff.some((p) => p.id !== input.actorId && eligible(p));
  return someoneElse ? { ok: false } : { ok: true, selfReview: true };
}
