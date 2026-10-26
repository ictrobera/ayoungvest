import { QueryClient } from '@tanstack/react-query';

import { isApiError } from './api-error';

// TanStack Query defaults (PM0.3-S07): client errors (4xx) are final, so they're never retried;
// server and network errors are retried up to twice. Mutations never retry.
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) =>
          !(isApiError(error) && error.status >= 400 && error.status < 500) && failureCount < 2,
        staleTime: 30_000,
        refetchOnWindowFocus: true,
      },
      mutations: { retry: false },
    },
  });
}

/** The app's single client; the API client reads the session (CSRF token) from it. */
export const queryClient = createQueryClient();
