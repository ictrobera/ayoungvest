import type {
  CurationOpportunityDto,
  CurationSaveInput,
  OpportunitySourceDto,
  VerificationRowDto,
} from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Curation calls (PP1.10-S08; the API is PP1.10-S02 and S03). Type-only imports (D-200).

const queryString = (params: Record<string, string>) => {
  const filled = Object.entries(params).filter(([, value]) => value !== '');
  return filled.length > 0 ? `?${new URLSearchParams(filled).toString()}` : '';
};

export type CurationPage = { data: CurationOpportunityDto[]; nextCursor: string | null };

export const listCuration = (filters: Record<string, string>, cursor?: string) =>
  apiFetch<CurationPage>(
    `/curation/opportunities${queryString({ ...filters, ...(cursor ? { cursor } : {}) })}`,
  );

export const getCuration = (id: string) =>
  apiFetch<CurationOpportunityDto>(`/curation/opportunities/${encodeURIComponent(id)}`);

export const createListing = (body: CurationSaveInput) =>
  apiFetch<CurationOpportunityDto>('/curation/opportunities', { method: 'POST', body });

export const updateListing = (id: string, body: CurationSaveInput) =>
  apiFetch<CurationOpportunityDto>(`/curation/opportunities/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body,
  });

export const listSources = (q = '') =>
  apiFetch<OpportunitySourceDto[]>(`/curation/sources${queryString({ q })}`);

// The listing's states (PP1.10-S08c; the API is PP1.10-S02b).
export type ListingChange = 'publish' | 'close' | 'archive' | 'mark-checked';

export const changeListing = (id: string, change: ListingChange) =>
  apiFetch<CurationOpportunityDto | undefined>(
    `/curation/opportunities/${encodeURIComponent(id)}/${change}`,
    { method: 'POST' },
  );

export const setListingHidden = (id: string, hidden: boolean, reason: string) =>
  apiFetch<CurationOpportunityDto>(
    `/curation/opportunities/${encodeURIComponent(id)}/${hidden ? 'hide' : 'unhide'}`,
    { method: 'POST', body: { reason } },
  );

export const registerSource = (body: Record<string, unknown>) =>
  apiFetch<OpportunitySourceDto>('/curation/sources', { method: 'POST', body });

export const updateSource = (id: string, body: Record<string, unknown>) =>
  apiFetch<OpportunitySourceDto>(`/curation/sources/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body,
  });

// Verification (PP1.10-S09b; the API is PP1.10-S03b).
export const verifyListing = (id: string, body: { method: string; note: string }) =>
  apiFetch<CurationOpportunityDto>(`/curation/opportunities/${encodeURIComponent(id)}/verify`, {
    method: 'POST',
    body,
  });

export const unverifyListing = (id: string, reason: string) =>
  apiFetch<CurationOpportunityDto>(`/curation/opportunities/${encodeURIComponent(id)}/unverify`, {
    method: 'POST',
    body: { reason },
  });

// Admin verifications and spot checks (PP1.10-S09c; the API is PP1.10-S03b).
export type VerificationPage = { data: VerificationRowDto[]; nextCursor: string | null };

export const listVerifications = (curatorId: string, cursor?: string) =>
  apiFetch<VerificationPage>(
    `/admin/opportunity-verifications${queryString({ curatorId, ...(cursor ? { cursor } : {}) })}`,
  );

export const spotCheck = (id: string, body: { result: 'pass' | 'fail'; note?: string }) =>
  apiFetch<void>(`/admin/opportunity-verifications/${encodeURIComponent(id)}/spot-check`, {
    method: 'POST',
    body,
  });
