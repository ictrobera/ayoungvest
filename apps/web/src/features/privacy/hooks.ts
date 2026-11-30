import { useQuery } from '@tanstack/react-query';

import {
  getConsents,
  getDeletionPreview,
  getPrivacySettings,
  listDataRequests,
  listExports,
} from './api';

import { keys } from '@/shared/api/keys';

// Account deletion hooks (PP1.12-S06a). The preview is never cached across visits: it reflects the
// account as it is now.

export function useDeletionPreview() {
  return useQuery({
    queryKey: keys.privacy.deletionPreview(),
    queryFn: getDeletionPreview,
    staleTime: 0,
  });
}

export function usePrivacySettings() {
  return useQuery({ queryKey: keys.privacy.settings(), queryFn: getPrivacySettings });
}

export function useConsents() {
  return useQuery({ queryKey: keys.privacy.consents(), queryFn: getConsents });
}

/** Refreshes every 5 seconds while a copy is being prepared. */
export function useExports() {
  return useQuery({
    queryKey: keys.privacy.exports(),
    queryFn: listExports,
    refetchInterval: (query) =>
      query.state.data?.some((e) => e.status === 'queued' || e.status === 'running')
        ? 5_000
        : false,
  });
}

export function useDataRequests() {
  return useQuery({ queryKey: keys.privacy.requests(), queryFn: listDataRequests });
}
