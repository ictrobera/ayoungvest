import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next, { type Resource } from 'i18next';
import { renderToString } from 'react-dom/server';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { MemoryRouter, Route, Routes } from 'react-router';

import { PublicLayout } from '@/app/layouts/PublicLayout';
import { LandingPage } from '@/features/landing/pages/LandingPage';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';
import { TooltipProvider } from '@/shared/ui/tooltip';

// The landing page as static HTML (PP1.14-S05b, D-598 Q-4, D-599), rendered at build time by
// scripts/prerender-landing.ts in English, as a visitor with the light theme. A Pages Function puts
// it into `/` for visitors (functions/index.ts), so crawlers and link previews see the content;
// the app renders over it once it is ready (main.tsx). Nothing here is user-specific.
export function renderLanding(resources: Resource): string {
  const i18n = i18next.createInstance();
  void i18n.use(initReactI18next).init({
    lng: 'en',
    fallbackLng: 'en',
    defaultNS: 'common',
    resources,
    initAsync: false,
    interpolation: { escapeValue: false },
  });
  return renderToString(
    <QueryClientProvider client={new QueryClient()}>
      <ThemeProvider>
        <I18nextProvider i18n={i18n}>
          <TooltipProvider>
            <MemoryRouter initialEntries={['/']}>
              <Routes>
                <Route element={<PublicLayout />}>
                  <Route index element={<LandingPage />} />
                </Route>
              </Routes>
            </MemoryRouter>
          </TooltipProvider>
        </I18nextProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}
