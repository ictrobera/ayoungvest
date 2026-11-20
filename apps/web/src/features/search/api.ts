import type { PersonResultDto, ProjectSearchPageDto, SearchPageDto } from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Search calls (PP1.9-S07; the API is PP1.9-S03 to S06). Type-only imports from shared (D-200).

/** Search parameters as they appear in the URL: plain strings, empty ones left out. */
export type SearchParams = Record<string, string>;

const queryString = (params: SearchParams) => {
  const filled = Object.entries(params).filter(([, value]) => value !== '');
  return filled.length > 0 ? `?${new URLSearchParams(filled).toString()}` : '';
};

export const searchPeople = (params: SearchParams, signal?: AbortSignal) =>
  apiFetch<SearchPageDto<PersonResultDto>>(
    `/search/people${queryString(params)}`,
    signal ? { signal } : {},
  );

export const searchProjects = (params: SearchParams, signal?: AbortSignal) =>
  apiFetch<ProjectSearchPageDto>(
    `/search/projects${queryString(params)}`,
    signal ? { signal } : {},
  );
