import type { AdminMetricsResponse, ModerationMetricsResponse } from '@ayoungvest/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { apiFetch, apiUrl } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';

// Admin metrics calls (PP1.13-S04a; ADM-02): the series and the CSV download (audited by the
// server). Type-only imports from shared (D-200).

export type MetricsRange = {
  from: string;
  to: string;
  granularity: 'day' | 'week';
  breakdown: string;
};

const search = (range: MetricsRange) => new URLSearchParams(range).toString();

export const getMetrics = (range: MetricsRange) =>
  apiFetch<AdminMetricsResponse>(`/admin/metrics?${search(range)}`);

/** A plain link: the session cookie goes with it and the server sends the file. */
export const metricsCsvUrl = (range: MetricsRange) =>
  apiUrl(`/admin/metrics/export.csv?${search(range)}`);

/** Keeps the previous numbers on screen while a new range loads. */
export function useMetrics(range: MetricsRange) {
  return useQuery({
    queryKey: keys.admin.metrics(range),
    queryFn: () => getMetrics(range),
    placeholderData: keepPreviousData,
  });
}

/** The moderation metrics of the viewer's queues (PP1.13-S04b; S02c): moderators and admins. */
export function useModerationMetrics(range: MetricsRange) {
  return useQuery({
    queryKey: keys.admin.moderationMetrics(range),
    queryFn: () => apiFetch<ModerationMetricsResponse>(`/moderation/metrics?${search(range)}`),
    placeholderData: keepPreviousData,
  });
}
