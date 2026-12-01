import type {
  ConsentDto,
  DataExportDto,
  DataRequestCreateInput,
  DataRequestDto,
  DeletionPreviewDto,
  DeletionRequestInput,
  PrivacySettingsDto,
  PrivacySettingsInput,
} from '@ayoungvest/shared';

import { apiFetch, apiUrl } from '@/shared/api/client';

// Account deletion calls (PP1.12-S06a). Type-only imports from shared (D-200).

export function getDeletionPreview(): Promise<DeletionPreviewDto> {
  return apiFetch<DeletionPreviewDto>('/me/account/deletion-preview');
}

/** Needs a recent re-authentication: the caller wraps it in `withReauth`. */
export function requestDeletion(body: DeletionRequestInput): Promise<{ emailSent: boolean }> {
  return apiFetch<{ emailSent: boolean }>('/me/account/delete-request', { method: 'POST', body });
}

/** The email link (S06b): signed out; the account is hidden at once. */
export function confirmDeletion(token: string): Promise<{ purgeAfter: string }> {
  return apiFetch<{ purgeAfter: string }>('/account/delete-confirm', {
    method: 'POST',
    body: { token },
  });
}

/** The cancel link from the email or the sign-in answer (S06b). */
export function cancelDeletion(token: string): Promise<void> {
  return apiFetch<void>('/account/delete-cancel', { method: 'POST', body: { token } });
}

// Privacy settings, exports and data requests (S07a).

export const getPrivacySettings = () => apiFetch<PrivacySettingsDto>('/me/privacy');
export const setPrivacySettings = (body: PrivacySettingsInput) =>
  apiFetch<PrivacySettingsDto>('/me/privacy', { method: 'PATCH', body });
export const getConsents = () => apiFetch<ConsentDto[]>('/me/consents');

export const listExports = () => apiFetch<DataExportDto[]>('/me/data-exports');
/** Needs a recent re-authentication: the caller wraps it in `withReauth`. */
export const requestExport = () =>
  apiFetch<DataExportDto>('/me/data-exports', { method: 'POST', body: {} });
/** The browser follows this itself: the API answers with a short-lived download link. */
export const exportDownloadUrl = (id: string) => apiUrl(`/me/data-exports/${id}/download`);

export const listDataRequests = () => apiFetch<DataRequestDto[]>('/me/data-requests');
export const createDataRequest = (body: DataRequestCreateInput) =>
  apiFetch<DataRequestDto>('/me/data-requests', { method: 'POST', body });
