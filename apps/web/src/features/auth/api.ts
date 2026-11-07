import type {
  LegalDocumentSummary,
  SignInRequest,
  SignInResponse,
  SignUpRequest,
  SignUpResponse,
  VerifyEmailResponse,
} from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Auth calls (PP1.1-S10). The session itself is in `useSession.ts`, which the app shell loads;
// these are used only by the lazy auth pages and the account menu. Type-only imports (D-200).

export function signIn(body: SignInRequest): Promise<SignInResponse> {
  return apiFetch<SignInResponse>('/auth/sign-in', { method: 'POST', body });
}

export function signOut(): Promise<void> {
  return apiFetch<void>('/auth/sign-out', { method: 'POST' });
}

/** Always 202 "check your email", whatever the email's account state (S11, D-245). */
export function signUp(body: SignUpRequest): Promise<SignUpResponse> {
  return apiFetch<SignUpResponse>('/auth/sign-up', { method: 'POST', body });
}

/** Verifies the email behind a link and signs the user in (S11, ACC-02). */
export function verifyEmail(token: string): Promise<VerifyEmailResponse> {
  return apiFetch<VerifyEmailResponse>('/auth/verify-email', { method: 'POST', body: { token } });
}

/** The current version of each legal document (S01, LEG-04). */
export function getLegalCurrent(locale: string): Promise<LegalDocumentSummary[]> {
  return apiFetch<LegalDocumentSummary[]>(`/legal/current?locale=${encodeURIComponent(locale)}`);
}

/** Always 202 "check your email", whether or not the email has an account (S12, ACC-05). */
export function forgotPassword(email: string): Promise<SignUpResponse> {
  return apiFetch<SignUpResponse>('/auth/password/forgot', { method: 'POST', body: { email } });
}

/** Sets the new password; every session ends (S12, ACC-05). */
export function resetPassword(token: string, newPassword: string): Promise<void> {
  return apiFetch<void>('/auth/password/reset', { method: 'POST', body: { token, newPassword } });
}

/** Re-enters the password: opens a 10-minute window for sensitive actions (S13, SEC-03). */
export function reauthenticate(password: string): Promise<void> {
  return apiFetch<void>('/auth/reauthenticate', { method: 'POST', body: { password } });
}

/** Needs a recent re-authentication; other sessions end, this one stays (S13, SEC-03). */
export function changePassword(newPassword: string): Promise<void> {
  return apiFetch<void>('/auth/password/change', { method: 'POST', body: { newPassword } });
}

/** Always 202 "check your email", whether or not the email has an unverified account. */
export function resendVerification(email: string): Promise<SignUpResponse> {
  return apiFetch<SignUpResponse>('/auth/verification/resend', {
    method: 'POST',
    body: { email },
  });
}
