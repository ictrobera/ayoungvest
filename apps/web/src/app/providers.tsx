import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';

import { serviceWorkerAllowed } from './pwa/sw-policy';

import { SessionLocale } from '@/features/auth/SessionLocale';
import { SessionTheme } from '@/features/auth/SessionTheme';
import { queryClient } from '@/shared/api/query-client';
import { i18next } from '@/shared/i18n';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';
import { Skeleton } from '@/shared/ui/skeleton';
import { ToastHost } from '@/shared/ui/toast';
import { TooltipProvider } from '@/shared/ui/tooltip';

// The service worker registers only where allowed (PM0.3-S09); its code loads lazily.
const ReloadPrompt = serviceWorkerAllowed() ? lazy(() => import('./pwa/ReloadPrompt')) : null;

/** App-wide providers (PM0.3-S01, S03, S06, S09). Later slices add theirs here. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <I18nextProvider i18n={i18next}>
          <SessionLocale />
          <SessionTheme />
          {/* Translations load lazily per namespace; show a neutral skeleton meanwhile. */}
          <Suspense fallback={<Skeleton className="mx-auto mt-10 h-8 w-48" />}>
            <TooltipProvider>
              {children}
              <ToastHost />
              {ReloadPrompt && <ReloadPrompt />}
            </TooltipProvider>
          </Suspense>
        </I18nextProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
