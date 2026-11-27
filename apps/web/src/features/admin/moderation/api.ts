import type { ModerationCaseDto, ModerationQueue } from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Moderation console calls (PP1.11-S08a; the API is S04b). Type-only imports (D-200).

export type CaseFilters = { queue: ModerationQueue; status: 'open' | 'resolved' };
export type CasePage = { data: ModerationCaseDto[]; nextCursor: string | null };

export function listCases(filters: CaseFilters, cursor?: string): Promise<CasePage> {
  const params = new URLSearchParams({ queue: filters.queue, status: filters.status });
  if (cursor) params.set('cursor', cursor);
  return apiFetch<CasePage>(`/moderation/cases?${params.toString()}`);
}
