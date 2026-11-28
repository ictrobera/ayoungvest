import type { ProfilePatch, ReportReason } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import type { OwnerStatus, ProfileVisibility } from '../domain/profile.js';

// Ports of the profiles module (PP1.3-S02 blocks; S03 read side; S04 adds the writes).

/** Whether either user blocks the other (NET-04). P1.5 implements it; until then nobody blocks. */
export interface BlockQuery {
  blockedEither(userA: string, userB: string): Promise<boolean>;
}

export const noBlocks: BlockQuery = { blockedEither: () => Promise.resolve(false) };

export type TagKind = 'role' | 'interest' | 'sector' | 'looking_for' | 'can_help_with';

/** A profile with everything shown on it, children in their saved order. */
export type ProfileRecord = {
  userId: string;
  displayName: string;
  headline: string | null;
  bio: string | null;
  statusLine: string | null;
  countryCode: string | null;
  city: string | null;
  avatarKey: string | null;
  visibility: ProfileVisibility;
  onboardingCompletedAt: Date | null;
  deletedAt: Date | null;
  /** Set by moderation (PP1.11-S02c, D-455): others never see a hidden or removed profile. */
  moderation: 'visible' | 'hidden' | 'removed';
  ownerStatus: OwnerStatus;
  tags: { kind: TagKind; code: string }[];
  languages: { code: string; proficiency: string | null }[];
  skills: string[];
  links: { label: string; url: string }[];
  experiences: {
    id: string;
    title: string;
    organization: string;
    countryCode: string | null;
    startDate: string;
    endDate: string | null;
    isCurrent: boolean;
    description: string | null;
  }[];
  educations: {
    id: string;
    kind: 'education' | 'training';
    institution: string;
    qualification: string;
    field: string | null;
    startDate: string | null;
    endDate: string | null;
    description: string | null;
  }[];
  publications: {
    id: string;
    kind: 'research' | 'publication';
    title: string;
    venue: string | null;
    year: number | null;
    url: string | null;
    description: string | null;
  }[];
};

export interface ProfileRepository {
  load(userId: string): Promise<ProfileRecord | null>;
  /** Sets the onboarding time once; a second call keeps the first time. */
  markOnboardingComplete(userId: string, at: Date): Promise<void>;
  /** Skill names whose normalized form starts with `prefix`, alphabetical. */
  searchSkills(prefix: string, limit: number): Promise<string[]>;
  /** The profile's visibility, read inside the write transaction. */
  visibilityOf(tx: Tx, userId: string): Promise<ProfileVisibility | null>;
  /**
   * Writes the given parts (PP1.3-S04): scalars; each tag kind present replaced; languages, skills
   * (each { name, normalized }, upserted into the shared list) and links replaced, in order.
   */
  save(
    tx: Tx,
    userId: string,
    patch: Omit<ProfilePatch, 'skills'> & { skills?: { name: string; normalized: string }[] },
  ): Promise<void>;
  /** LEG-01 (D-257 A-2): closes the open visibility consent and records the new choice. */
  recordVisibilityConsent(
    tx: Tx,
    userId: string,
    visibility: ProfileVisibility,
    at: Date,
  ): Promise<void>;
}

/** Turns an uploaded image into the stored avatar (PP1.3-S06, PRF-07, PRIV-01). */
export interface ImageProcessor {
  /**
   * EXIF orientation applied, centre-cropped square, 512×512 WebP of at most `maxBytes`, all
   * metadata (incl. GPS) removed. Throws ValidationError IMAGE_TOO_COMPLEX when it can't fit, and
   * UnsupportedMediaTypeError when the bytes aren't a readable image.
   */
  processAvatar(input: Buffer, maxBytes: number): Promise<Buffer>;
}

export interface AvatarStore {
  /** Sets the profile's avatar key in `tx`; returns the previous key. */
  setAvatarKey(tx: Tx, userId: string, key: string | null): Promise<string | null>;
}

/** The reason and action behind the owner's notice (PP1.11-S02c); provided by moderation. */
export interface ProfileNotices {
  latest(
    targetType: 'profile',
    ids: readonly string[],
  ): Promise<Map<string, { reasonCode: ReportReason | null; actionId: string }>>;
}
