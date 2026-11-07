import { QueryClient } from '@tanstack/react-query';

import { isApiError } from './api-error';

// TanStack Query defaults (PM0.3-S07): client errors (4xx) are final, so they're never retried;
// server and network errors are retried up to twice, except while the device is offline (the
// retries can't succeed and only keep pages on their skeleton, PR #63). Mutations never retry.
/** Whether a failed query is worth another try. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (
    isApiError(error) &&
    (error.code === 'OFFLINE' || (error.status >= 400 && error.status < 500))
  ) {
    return false;
  }
  return failureCount < 2;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        staleTime: 30_000,
        refetchOnWindowFocus: true,
      },
      mutations: { retry: false },
    },
  });
}

/** The app's single client; the API client reads the session (CSRF token) from it. */
export const queryClient = createQueryClient();
