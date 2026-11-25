import type { ModerationAction, ModerationQueue, PlatformRole } from '@ayoungvest/shared';

import { highestRole, isModeratorOrAdmin } from './roles.js';

// Who may act on whom (PP1.11-S01b; D-f, D-449 answers 2, 3 and 7). Moderators act on members and
// curators; only admins act on moderators; an action against an admin needs another admin; nobody
// acts on themselves. The admin queue is for admins; the curation queue for curators and admins,
// who may only dismiss, hide or restore there (opportunities have no owner to act on, A-3).
// With only one admin, actions against them go through the audited server CLI, not this rule.

export type ActRefusal =
  'SELF' | 'NOT_MODERATOR' | 'QUEUE' | 'ACTION_NOT_IN_QUEUE' | 'NO_SUBJECT' | 'SUBJECT_ROLE';
export type ActDecision = { ok: true } | { ok: false; reason: ActRefusal };

export type ActRequest = {
  actorId: string;
  actorRoles: readonly string[];
  action: ModerationAction;
  /** The case's queue; null for a direct action on an account (S05). */
  queue: ModerationQueue | null;
  /** The person affected: the content's owner, or the account. */
  subject: { id: string; roles: readonly string[] } | null;
};

const CURATION_ACTIONS: readonly ModerationAction[] = [
  'dismiss',
  'hide_content',
  'restore_content',
];
const ACCOUNT_ACTIONS: readonly ModerationAction[] = [
  'warn_user',
  'suspend_user',
  'unsuspend_user',
  'ban_user',
];
const QUEUE_ROLES: Readonly<Record<ModerationQueue, readonly PlatformRole[]>> = {
  moderation: ['moderator', 'admin'],
  curation: ['curator', 'admin'], // not moderators (D-449 answer 3)
  admin: ['admin'],
};
/** Who may act on someone of each role. */
const ACTS_ON: Readonly<Record<PlatformRole, readonly PlatformRole[]>> = {
  member: ['moderator', 'admin'],
  curator: ['moderator', 'admin'],
  moderator: ['admin'],
  admin: ['admin'],
};

const refuse = (reason: ActRefusal): ActDecision => ({ ok: false, reason });

export function canAct({ actorId, actorRoles, action, queue, subject }: ActRequest): ActDecision {
  const actorRole = highestRole(actorRoles);
  if (subject?.id === actorId) return refuse('SELF');
  if (queue === null) {
    if (!isModeratorOrAdmin(actorRole)) return refuse('NOT_MODERATOR');
  } else {
    if (!QUEUE_ROLES[queue].includes(actorRole)) return refuse('QUEUE');
    if (queue === 'curation' && !CURATION_ACTIONS.includes(action)) {
      return refuse('ACTION_NOT_IN_QUEUE');
    }
  }
  if (subject === null) {
    return ACCOUNT_ACTIONS.includes(action) ? refuse('NO_SUBJECT') : { ok: true };
  }
  return ACTS_ON[highestRole(subject.roles)].includes(actorRole)
    ? { ok: true }
    : refuse('SUBJECT_ROLE');
}
