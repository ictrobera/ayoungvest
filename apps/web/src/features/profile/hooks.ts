import type { ProfilePatchInput } from '@ayoungvest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { completeOnboarding, getMyProfile, getProfile, updateMyProfile } from './api';

import { analytics } from '@/features/analytics/analytics';
import { keys } from '@/shared/api/keys';

// Own-profile queries (PP1.3-S09 onwards).

/** Someone's profile by ID; a 404 is an answer, not worth retrying. */
export function useProfile(userId: string) {
  return useQuery({
    queryKey: keys.profile(userId),
    queryFn: () => getProfile(userId),
    retry: false,
  });
}

export function useMyProfile() {
  return useQuery({ queryKey: keys.myProfile(), queryFn: getMyProfile });
}

export function useUpdateMyProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: ProfilePatchInput) => updateMyProfile(patch),
    onSuccess: (profile) => {
      queryClient.setQueryData(keys.myProfile(), profile);
      // The profile page reads /profiles/:id; refetch it when next shown.
      void queryClient.invalidateQueries({ queryKey: keys.profile(profile.userId) });
    },
  });
}

/** Completes onboarding and reloads the session, so the redirect stops (D-261). */
export function useCompleteOnboarding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: completeOnboarding,
    onSuccess: () => {
      void analytics.event('onboarding_completed'); // PP1.14-S07
      return queryClient.invalidateQueries({ queryKey: keys.session() });
    },
  });
}

/** Saves, deletes and reorders entries; the profile is fetched again afterwards (PP1.3-S14). */
export function useEntryMutation<T>(run: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['profile'] }),
  });
}
