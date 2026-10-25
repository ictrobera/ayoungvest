import type { ReactNode } from 'react';

import { ThemeProvider } from '@/shared/theme/ThemeProvider';
import { Toaster } from '@/shared/ui/sonner';
import { TooltipProvider } from '@/shared/ui/tooltip';

/** App-wide providers (PM0.3-S01). Later slices add theirs here (i18n, data, auth). */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <TooltipProvider>
        {children}
        <Toaster />
      </TooltipProvider>
    </ThemeProvider>
  );
}
