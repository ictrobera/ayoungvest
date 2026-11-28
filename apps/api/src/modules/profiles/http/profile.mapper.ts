import type { Profile } from '@ayoungvest/shared';

import type { ProfileView } from '../application/profile.service.js';

// The profile as sent (PP1.3-S03): everyone allowed to see it gets the same fields; only the owner
// also gets `visibility` and `onboardingCompleted`, and the moderation notice on their own hidden or
// removed profile (PP1.11-S02c; D-465, D-466). Avatar keys become public URLs.

const TAG_KEYS = {
  role: 'role',
  interest: 'interest',
  sector: 'sector',
  looking_for: 'lookingFor',
  can_help_with: 'canHelpWith',
} as const;

export function toProfileDto(
  { record, isOwner, notice }: ProfileView,
  publicUrl: (key: string) => string,
): Profile {
  const tags: Profile['tags'] = {
    role: [],
    interest: [],
    sector: [],
    lookingFor: [],
    canHelpWith: [],
  };
  for (const { kind, code } of record.tags) tags[TAG_KEYS[kind]].push(code);
  const profile: Profile = {
    userId: record.userId,
    displayName: record.displayName,
    headline: record.headline,
    bio: record.bio,
    statusLine: record.statusLine,
    countryCode: record.countryCode,
    city: record.city,
    avatarUrl: record.avatarKey ? publicUrl(record.avatarKey) : null,
    tags,
    languages: record.languages,
    skills: record.skills,
    links: record.links,
    experiences: record.experiences,
    educations: record.educations,
    publications: record.publications,
    projects: [],
  };
  if (isOwner) {
    profile.visibility = record.visibility;
    profile.onboardingCompleted = record.onboardingCompletedAt !== null;
  }
  if (record.moderation === 'visible') return profile;
  // Only the owner gets a hidden or removed profile (S02c); a removed one keeps only the name.
  const moderation = {
    state: record.moderation,
    reasonCode: notice?.reasonCode ?? null,
    actionId: notice?.actionId ?? null,
  };
  if (record.moderation === 'hidden') return { ...profile, moderation };
  return {
    ...profile,
    headline: null,
    bio: null,
    statusLine: null,
    countryCode: null,
    city: null,
    avatarUrl: null,
    tags: { role: [], interest: [], sector: [], lookingFor: [], canHelpWith: [] },
    languages: [],
    skills: [],
    links: [],
    experiences: [],
    educations: [],
    publications: [],
    moderation,
  };
}
