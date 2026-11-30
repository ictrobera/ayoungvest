import type {
  AdminDataRequestDto,
  DataRequestDto,
  DecideDataRequestInput,
  ProcessingRestrictionDto,
  RetentionReviewDto,
} from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Admin privacy calls (PP1.12-S07b): the data-request queue, the retention review and an account's
// processing restriction. Type-only imports from shared (D-200).

export type RequestsPage = { data: AdminDataRequestDto[]; nextCursor: string | null };

export function listDataRequests(filters: { status?: string; overdue?: boolean }, cursor?: string) {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.overdue) params.set('overdue', 'true');
  if (cursor) params.set('cursor', cursor);
  return apiFetch<RequestsPage>(`/admin/data-requests?${params.toString()}`);
}

export const decideDataRequest = (id: string, body: DecideDataRequestInput) =>
  apiFetch<DataRequestDto>(`/admin/data-requests/${id}`, { method: 'PATCH', body });

export const getRetentionReview = () => apiFetch<RetentionReviewDto>('/admin/retention-review');

export const getProcessingRestriction = (userId: string) =>
  apiFetch<ProcessingRestrictionDto>(`/admin/users/${userId}/processing-restriction`);

/** Both need a recent re-authentication: the caller wraps them in `withReauth`. */
export const applyProcessingRestriction = (userId: string, reason: string) =>
  apiFetch<void>(`/admin/users/${userId}/processing-restriction`, {
    method: 'PUT',
    body: { reason },
  });
export const liftProcessingRestriction = (userId: string) =>
  apiFetch<void>(`/admin/users/${userId}/processing-restriction`, { method: 'DELETE' });
