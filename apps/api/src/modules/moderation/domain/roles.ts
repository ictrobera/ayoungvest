import type { PlatformRole } from '@ayoungvest/shared';

// A person with several roles counts as their highest (PP1.11-S01b, D-449 answer 7), as in the
// audit log: admin > moderator > curator > member.

const ORDER: readonly PlatformRole[] = ['admin', 'moderator', 'curator', 'member'];

export function highestRole(roles: readonly string[]): PlatformRole {
  return ORDER.find((role) => roles.includes(role)) ?? 'member';
}

export const isModeratorOrAdmin = (role: PlatformRole): boolean =>
  role === 'moderator' || role === 'admin';
