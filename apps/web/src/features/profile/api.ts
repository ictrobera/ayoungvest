import type { Profile, ProfilePatchInput } from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Profile calls (PP1.3-S08 onwards). Type-only imports from the shared package (D-200).

/** Up to 10 existing skill names starting like `q` (PP1.3-S03). */
export function searchSkills(q: string, signal?: AbortSignal): Promise<string[]> {
  return apiFetch<string[]>(`/skills?q=${encodeURIComponent(q)}`, signal ? { signal } : {});
}

/** A profile as the viewer may see it; 404 when hidden or unknown (PP1.3-S03, PRF-06). */
export function getProfile(userId: string): Promise<Profile> {
  return apiFetch<Profile>(`/profiles/${encodeURIComponent(userId)}`);
}

/** The signed-in user's own profile, with the owner fields (PP1.3-S03). */
export function getMyProfile(): Promise<Profile> {
  return apiFetch<Profile>('/me/profile');
}

/** Saves the fields given; answers with the updated profile (PP1.3-S04). */
export function updateMyProfile(patch: ProfilePatchInput): Promise<Profile> {
  return apiFetch<Profile>('/me/profile', { method: 'PATCH', body: patch });
}

/** Marks onboarding done; repeating it changes nothing (PP1.3-S03, ACC-07). */
export function completeOnboarding(): Promise<void> {
  return apiFetch<void>('/me/onboarding/complete', { method: 'POST' });
}
