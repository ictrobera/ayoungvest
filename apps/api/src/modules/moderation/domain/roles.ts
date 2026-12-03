import type { ModerationQueue, PlatformRole } from '@ayoungvest/shared';

// A person with several roles counts as their highest (PP1.11-S01b, D-449 answer 7), as in the
// audit log: admin > moderator > curator > member.

const ORDER: readonly PlatformRole[] = ['admin', 'moderator', 'curator', 'member'];

export function highestRole(roles: readonly string[]): PlatformRole {
  return ORDER.find((role) => roles.includes(role)) ?? 'member';
}

export const isModeratorOrAdmin = (role: PlatformRole): boolean =>
  role === 'moderator' || role === 'admin';

/** The queues each role may open (PP1.11-S04b, D-480); members none. */
const QUEUES_OF: Readonly<Partial<Record<PlatformRole, readonly ModerationQueue[]>>> = {
  admin: ['moderation', 'curation', 'admin'],
  moderator: ['moderation'],
  curator: ['curation'],
};

export const queuesOf = (role: PlatformRole): readonly ModerationQueue[] => QUEUES_OF[role] ?? [];
