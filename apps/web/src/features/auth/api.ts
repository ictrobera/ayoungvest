import type { SignInRequest, SignInResponse, SignUpResponse } from '@ayoungvest/shared';

import { apiFetch } from '@/shared/api/client';

// Auth calls (PP1.1-S10). The session itself is in `useSession.ts`, which the app shell loads;
// these are used only by the lazy auth pages and the account menu. Type-only imports (D-200).

export function signIn(body: SignInRequest): Promise<SignInResponse> {
  return apiFetch<SignInResponse>('/auth/sign-in', { method: 'POST', body });
}

export function signOut(): Promise<void> {
  return apiFetch<void>('/auth/sign-out', { method: 'POST' });
}

/** Always 202 "check your email", whether or not the email has an unverified account. */
export function resendVerification(email: string): Promise<SignUpResponse> {
  return apiFetch<SignUpResponse>('/auth/verification/resend', {
    method: 'POST',
    body: { email },
  });
}
