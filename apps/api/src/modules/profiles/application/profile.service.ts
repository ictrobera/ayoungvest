import type { ProfilePatch, ReportReason } from '@ayoungvest/shared';

import type { Actor } from '../../../shared/application/actor.js';
import { NotFoundError } from '../../../shared/application/errors.js';
import type { EventPublisher, TransactionRunner } from '../../../shared/application/ports.js';
import type { Clock } from '../../../shared/domain/clock.js';
import { normalizeSkillName } from '../domain/profile.js';
import { canViewProfile } from '../domain/profile.policy.js';

import './events.js';
import type { BlockQuery, ProfileNotices, ProfileRecord, ProfileRepository } from './ports.js';

// Profile reads (PP1.3-S03, PRF-01, PRF-06, ACC-07). A profile the viewer may not see is "not
// found" (404 PROFILE_NOT_FOUND, no fields), so its existence isn't revealed.

/** `notice`: the owner's own hidden or removed profile, with the reason and action (S02c). */
export type ProfileView = {
  record: ProfileRecord;
  isOwner: boolean;
  notice?: { reasonCode: ReportReason | null; actionId: string } | null;
};

const SKILL_SUGGESTIONS = 10;

export class ProfileService {
  constructor(
    private readonly deps: {
      profiles: ProfileRepository;
      blocks: BlockQuery;
      clock: Clock;
      tx: TransactionRunner;
      events: EventPublisher;
      notices?: ProfileNotices;
    },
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
    if (record.moderation === 'visible' || !this.deps.notices) return { record, isOwner };
    // Only the owner gets here (D-465): with the reason and action of the latest hide or remove.
    const notice = (await this.deps.notices.latest('profile', [userId])).get(userId) ?? null;
    return { record, isOwner, notice };
  }

  /** The signed-in user's own profile (every account gets one at sign-up). */
  getMe(actor: Actor & { userId: string }): Promise<ProfileView> {
    return this.getProfile(actor, actor.userId);
  }

  /**
   * The owner edits their profile (PP1.3-S04, PRF-01): everything in one transaction. Skills are
   * normalized and de-duplicated (first spelling kept); a new visibility is recorded as consent, and
   * so is an unchanged one the onboarding step confirms (D-263).
   */
  async updateProfile(
    actor: Actor & { userId: string },
    patch: ProfilePatch,
  ): Promise<ProfileView> {
    const { skills, confirmVisibility, visibility, ...rest } = patch;
    const normalizedSkills = skills && uniqueSkills(skills);
    await this.deps.tx.run(async (tx) => {
      const current = await this.deps.profiles.visibilityOf(tx, actor.userId);
      if (current === null) throw new NotFoundError('PROFILE_NOT_FOUND');
      await this.deps.profiles.save(tx, actor.userId, {
        ...rest,
        ...(visibility ? { visibility } : {}),
        ...(normalizedSkills ? { skills: normalizedSkills } : {}),
      });
      await this.deps.events.publish(tx, {
        type: 'ProfileUpdated',
        payload: { userId: actor.userId },
      });
      const changed = visibility !== undefined && visibility !== current;
      if (visibility && (changed || confirmVisibility)) {
        await this.deps.profiles.recordVisibilityConsent(
          tx,
          actor.userId,
          visibility,
          this.deps.clock.now(),
        );
      }
      if (visibility && changed) {
        await this.deps.events.publish(tx, {
          type: 'ProfileVisibilityChanged',
          payload: { userId: actor.userId, visibility },
        });
      }
    });
    return this.getMe(actor);
  }

  /** ACC-07: done even when every step was skipped; repeating it changes nothing. */
  async completeOnboarding(userId: string): Promise<void> {
    await this.deps.profiles.markOnboardingComplete(userId, this.deps.clock.now());
  }

  searchSkills(query: string): Promise<string[]> {
    return this.deps.profiles.searchSkills(normalizeSkillName(query), SKILL_SUGGESTIONS);
  }
}

function uniqueSkills(names: string[]): { name: string; normalized: string }[] {
  const seen = new Map<string, string>();
  for (const name of names) {
    const normalized = normalizeSkillName(name);
    if (!seen.has(normalized)) seen.set(normalized, name.trim().replace(/\s+/gu, ' '));
  }
  return [...seen].map(([normalized, name]) => ({ name, normalized }));
}
