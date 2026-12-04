import type { SignInRequest, SignUpRequest } from '@ayoungvest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';

import {
  changePassword,
  forgotPassword,
  getLegalCurrent,
  reauthenticate,
  resendVerification,
  resetPassword,
  signIn,
  signOut,
  signUp,
  verifyEmail,
} from './api';
import { fetchSession, VISITOR } from './useSession';

import { analytics } from '@/features/analytics/analytics';
import { keys } from '@/shared/api/keys';

// Auth mutations (PP1.1-S10). Sign-in answers with the user but not the CSRF token, so the
// session is fetched again before the caller navigates; requests that change something need it.

export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SignInRequest) => signIn(body),
    onSuccess: async () => {
      // staleTime 0: the cached visitor answer is still "fresh" by the app default (30 s).
      await queryClient.fetchQuery({
        queryKey: keys.session(),
        queryFn: fetchSession,
        staleTime: 0,
      });
    },
  });
}

/** Ends the session, forgets every cached query (they belonged to the member) and goes home. */
export function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: signOut,
    onSettled: () => {
      queryClient.clear();
      queryClient.setQueryData(keys.session(), VISITOR);
      void navigate('/');
    },
  });
}

export function useSignUp() {
  return useMutation({ mutationFn: (body: SignUpRequest) => signUp(body) });
}

/** The link signs the user in; the session is fetched fresh for its CSRF token (as in sign-in). */
export function useVerifyEmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => verifyEmail(token),
    onSuccess: async () => {
      void analytics.event('signup_completed'); // PP1.14-S07: the sign-up funnel's first step
      await queryClient.fetchQuery({
        queryKey: keys.session(),
        queryFn: fetchSession,
        staleTime: 0,
      });
    },
  });
}

/** The documents to accept at sign-up (English for now, as the API falls back). */
export function useLegalCurrent(locale = 'en') {
  return useQuery({
    queryKey: keys.legalCurrent(locale),
    queryFn: () => getLegalCurrent(locale),
  });
}

export function useForgotPassword() {
  return useMutation({ mutationFn: (email: string) => forgotPassword(email) });
}

/** After a reset every session has ended server-side, so the client forgets its own too. */
export function useResetPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { token: string; newPassword: string }) =>
      resetPassword(v.token, v.newPassword),
    onSuccess: () => {
      queryClient.clear();
      queryClient.setQueryData(keys.session(), VISITOR);
    },
  });
}

export function useReauthenticate() {
  return useMutation({ mutationFn: (password: string) => reauthenticate(password) });
}

export function useChangePassword() {
  return useMutation({ mutationFn: (newPassword: string) => changePassword(newPassword) });
}

export function useResendVerification() {
  return useMutation({ mutationFn: (email: string) => resendVerification(email) });
}
