import type {
  OpportunityDto,
  OpportunityPreferencesDto,
  OpportunitySummaryDto,
  SavedOpportunityDto,
  SearchPageDto,
} from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Opportunity Hub calls (PP1.10-S06a; the API is PP1.10-S04). Type-only imports from shared
// (D-200). Empty parameters are left out.

const queryString = (params: Record<string, string>) => {
  const filled = Object.entries(params).filter(([, value]) => value !== '');
  return filled.length > 0 ? `?${new URLSearchParams(filled).toString()}` : '';
};

export const searchOpportunities = (params: Record<string, string>, signal?: AbortSignal) =>
  apiFetch<SearchPageDto<OpportunitySummaryDto>>(
    `/opportunities${queryString(params)}`,
    signal ? { signal } : {},
  );

/** The browser's time zone, for deadline labels ("3 days left" counts the viewer's days). */
export const viewerTimeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const getOpportunityPreferences = () =>
  apiFetch<OpportunityPreferencesDto>('/me/preferences/opportunities');

export const setOpportunityPreferences = (body: OpportunityPreferencesDto) =>
  apiFetch<OpportunityPreferencesDto>('/me/preferences/opportunities', { method: 'PUT', body });

export const getOpportunity = (id: string) =>
  apiFetch<OpportunityDto>(
    `/opportunities/${encodeURIComponent(id)}${queryString({ tz: viewerTimeZone() })}`,
  );

export const getSavedOpportunities = () =>
  apiFetch<SavedOpportunityDto[]>(
    `/me/saved-opportunities${queryString({ tz: viewerTimeZone() })}`,
  );

export const saveOpportunity = (id: string) =>
  apiFetch<void>(`/me/saved-opportunities/${encodeURIComponent(id)}`, { method: 'PUT' });

export const unsaveOpportunity = (id: string) =>
  apiFetch<void>(`/me/saved-opportunities/${encodeURIComponent(id)}`, { method: 'DELETE' });
