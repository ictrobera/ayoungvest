import type { Actor } from '../../../shared/application/actor.js';
import { NotFoundError } from '../../../shared/application/errors.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { normalizeSkillName } from '../domain/profile.js';
import { canViewProfile } from '../domain/profile.policy.js';

import type { BlockQuery, ProfileRecord, ProfileRepository } from './ports.js';

// Profile reads (PP1.3-S03, PRF-01, PRF-06, ACC-07). A profile the viewer may not see is "not
// found" (404 PROFILE_NOT_FOUND, no fields), so its existence isn't revealed.

export type ProfileView = { record: ProfileRecord; isOwner: boolean };

const SKILL_SUGGESTIONS = 10;

export class ProfileService {
  constructor(
    private readonly deps: { profiles: ProfileRepository; blocks: BlockQuery; clock: Clock },
  ) {}

  async getProfile(viewer: Actor, userId: string): Promise<ProfileView> {
    const record = await this.deps.profiles.load(userId);
    if (!record) throw new NotFoundError('PROFILE_NOT_FOUND');
    const isOwner = viewer.userId === userId;
    const blocked =
      !isOwner && viewer.userId !== null
        ? await this.deps.blocks.blockedEither(viewer.userId, userId)
        : false;
    if (!canViewProfile(viewer, { ...record, ownerId: record.userId }, blocked)) {
      throw new NotFoundError('PROFILE_NOT_FOUND');
    }
    return { record, isOwner };
  }

  /** The signed-in user's own profile (every account gets one at sign-up). */
  getMe(actor: Actor & { userId: string }): Promise<ProfileView> {
    return this.getProfile(actor, actor.userId);
  }

  /** ACC-07: done even when every step was skipped; repeating it changes nothing. */
  async completeOnboarding(userId: string): Promise<void> {
    await this.deps.profiles.markOnboardingComplete(userId, this.deps.clock.now());
  }

  searchSkills(query: string): Promise<string[]> {
    return this.deps.profiles.searchSkills(normalizeSkillName(query), SKILL_SUGGESTIONS);
  }
}
