import type { Actor } from '../../../shared/domain/actor.js';

import type { OwnerStatus, ProfileVisibility } from './profile.js';

// Who may see a profile (PP1.3-S02, PRF-06, C-1). The owner always sees their own. Others never
// see a profile whose owner is suspended, banned or leaving, a deleted profile, or one where a
// block exists either way (P1.5). Otherwise members see public and members-only profiles;
// visitors see public ones only. Callers answer "not visible" with 404, never 403.

export type ViewableProfile = {
  ownerId: string;
  visibility: ProfileVisibility;
  deletedAt: Date | null;
  ownerStatus: OwnerStatus;
  /** Hidden or removed by moderators: "not found" to everyone but the owner (PP1.11-S02c). */
  moderation: 'visible' | 'hidden' | 'removed';
};

export function canViewProfile(
  viewer: Actor,
  profile: ViewableProfile,
  blockedEither: boolean,
): boolean {
  if (viewer.userId !== null && viewer.userId === profile.ownerId) return true;
  if (profile.ownerStatus !== 'active' || profile.deletedAt !== null || blockedEither) return false;
  if (profile.moderation !== 'visible') return false;
  if (profile.visibility === 'public') return true;
  return viewer.userId !== null && viewer.status === 'active';
}
