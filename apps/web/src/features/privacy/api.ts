import type { DeletionPreviewDto, DeletionRequestInput } from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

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
