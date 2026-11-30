import { useQuery } from '@tanstack/react-query';

import { getDeletionPreview } from './api';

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
