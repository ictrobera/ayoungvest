import type {
  CaseActionInput,
  DecideAppealInput,
  ModerationAppealDto,
  ModerationCaseDetailDto,
  ModerationCaseDto,
  ModerationQueue,
  UserModerationDto,
} from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Moderation console calls (PP1.11-S08a; the API is S04b). Type-only imports (D-200).

export type CaseFilters = { queue: ModerationQueue; status: 'open' | 'resolved' };
export type CasePage = { data: ModerationCaseDto[]; nextCursor: string | null };

export function listCases(filters: CaseFilters, cursor?: string): Promise<CasePage> {
  const params = new URLSearchParams({ queue: filters.queue, status: filters.status });
  if (cursor) params.set('cursor', cursor);
  return apiFetch<CasePage>(`/moderation/cases?${params.toString()}`);
}

export function getCase(id: string): Promise<ModerationCaseDetailDto> {
  return apiFetch<ModerationCaseDetailDto>(`/moderation/cases/${encodeURIComponent(id)}`);
}

/** One kept version of a post, update or comment (P1.8 revisions API). */
export type RevisionDto = { id: string; body: string; createdAt: string; frozen: boolean };

/** `href` is the case's `revisionsHref` (`/api/v1/…`); reading it is audited. */
export function listRevisions(href: string): Promise<RevisionDto[]> {
  return apiFetch<RevisionDto[]>(href.replace(/^\/api\/v1/, ''));
}

/** An action on an open case (S04a); the case closes. */
export function actOnCase(id: string, body: CaseActionInput): Promise<{ actionIds: string[] }> {
  return apiFetch<{ actionIds: string[] }>(`/moderation/cases/${encodeURIComponent(id)}/actions`, {
    method: 'POST',
    body,
  });
}

/** Appeals for reviewers (S09a): open ones the viewer may decide, or decided ones. */
export function listAppeals(status: 'open' | 'decided'): Promise<ModerationAppealDto[]> {
  return apiFetch<ModerationAppealDto[]>(`/moderation/appeals?status=${status}`);
}

export function listSelfReviews(): Promise<ModerationAppealDto[]> {
  return apiFetch<ModerationAppealDto[]>('/admin/appeals/self-reviews');
}

export function decideAppeal(id: string, body: DecideAppealInput) {
  return apiFetch<{ selfReview: boolean }>(`/moderation/appeals/${encodeURIComponent(id)}/decide`, {
    method: 'POST',
    body,
  });
}

/** A person's moderation overview for the admin user page (S09b). */
export function getUserModeration(userId: string): Promise<UserModerationDto> {
  return apiFetch<UserModerationDto>(`/moderation/users/${encodeURIComponent(userId)}`);
}

/** Warn, suspend, ban or lift a suspension without a case (S05a). */
export function actOnUser(userId: string, body: CaseActionInput) {
  return apiFetch<{ actionIds: string[] }>(
    `/moderation/users/${encodeURIComponent(userId)}/actions`,
    { method: 'POST', body },
  );
}

const restriction = (userId: string) =>
  `/admin/users/${encodeURIComponent(userId)}/search-restriction`;
/** An account's search restriction, admins only (S05c). */
export const restrictSearch = (userId: string, body: { until: string; reason: string }) =>
  apiFetch<void>(restriction(userId), { method: 'POST', body });
export const liftSearchRestriction = (userId: string, reason: string) =>
  apiFetch<void>(restriction(userId), { method: 'DELETE', body: { reason } });

/** What is in force on the search-abuse page (S05c, S09c). */
export type BlocksDto = {
  ipBlocks: { ipHash: string; until: string; reason: string; createdAt: string }[];
  restrictions: {
    userId: string;
    displayName: string | null;
    until: string;
    reason: string;
    createdAt: string;
  }[];
};
export const listBlocks = () => apiFetch<BlocksDto>('/admin/search-abuse/blocks');
export const blockIp = (body: { ipHash: string; hours: number; reason: string }) =>
  apiFetch<{ until: string }>('/admin/search-abuse/ip-blocks', { method: 'POST', body });
export const liftIpBlock = (ipHash: string, reason: string) =>
  apiFetch<void>(`/admin/search-abuse/ip-blocks/${encodeURIComponent(ipHash)}`, {
    method: 'DELETE',
    body: { reason },
  });
