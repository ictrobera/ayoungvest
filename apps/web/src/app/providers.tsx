import { QueryClientProvider } from '@tanstack/react-query';
import { Suspense, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';

import { SessionLocale } from '@/features/auth/SessionLocale';
import { queryClient } from '@/shared/api/query-client';
import { i18next } from '@/shared/i18n';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';
import { Skeleton } from '@/shared/ui/skeleton';
import { ToastHost } from '@/shared/ui/toast';
import { TooltipProvider } from '@/shared/ui/tooltip';

/** App-wide providers (PM0.3-S01, S03, S06). Later slices add theirs here. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <I18nextProvider i18n={i18next}>
          <SessionLocale />
          {/* Translations load lazily per namespace; show a neutral skeleton meanwhile. */}
          <Suspense fallback={<Skeleton className="mx-auto mt-10 h-8 w-48" />}>
            <TooltipProvider>
              {children}
              <ToastHost />
            </TooltipProvider>
          </Suspense>
        </I18nextProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
