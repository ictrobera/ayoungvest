import { Suspense, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';

import { i18next } from '@/shared/i18n';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';
import { Skeleton } from '@/shared/ui/skeleton';
import { Toaster } from '@/shared/ui/sonner';
import { TooltipProvider } from '@/shared/ui/tooltip';

/** App-wide providers (PM0.3-S01, S03). Later slices add theirs here (data, auth). */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <I18nextProvider i18n={i18next}>
        {/* Translations load lazily per namespace; show a neutral skeleton meanwhile. */}
        <Suspense fallback={<Skeleton className="mx-auto mt-10 h-8 w-48" />}>
          <TooltipProvider>
            {children}
            <Toaster />
          </TooltipProvider>
        </Suspense>
      </I18nextProvider>
    </ThemeProvider>
  );
}
