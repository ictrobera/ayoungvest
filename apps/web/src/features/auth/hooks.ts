import type { SignInRequest } from '@ayoungvest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';

import { resendVerification, signIn, signOut } from './api';
import { fetchSession, VISITOR } from './useSession';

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

export function useResendVerification() {
  return useMutation({ mutationFn: (email: string) => resendVerification(email) });
}
