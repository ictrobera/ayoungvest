import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import i18next from 'i18next';
import type { ReactNode } from 'react';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';

import admin from '../../../../packages/shared/locales/en/admin.json';
import auth from '../../../../packages/shared/locales/en/auth.json';
import common from '../../../../packages/shared/locales/en/common.json';
import errors from '../../../../packages/shared/locales/en/errors.json';
import feed from '../../../../packages/shared/locales/en/feed.json';
import legal from '../../../../packages/shared/locales/en/legal.json';
import moderation from '../../../../packages/shared/locales/en/moderation.json';
import network from '../../../../packages/shared/locales/en/network.json';
import notifications from '../../../../packages/shared/locales/en/notifications.json';
import onboarding from '../../../../packages/shared/locales/en/onboarding.json';
import opportunities from '../../../../packages/shared/locales/en/opportunities.json';
import privacy from '../../../../packages/shared/locales/en/privacy.json';
import profile from '../../../../packages/shared/locales/en/profile.json';
import projects from '../../../../packages/shared/locales/en/projects.json';
import search from '../../../../packages/shared/locales/en/search.json';
import vocab from '../../../../packages/shared/locales/en/vocab.json';
import { ThemeProvider } from '../shared/theme/ThemeProvider';

// Test helper (PM0.3-S05): renders UI with the real English strings, the theme provider, a
// MemoryRouter and a query client, and fills the jsdom gaps Radix and the theme provider need.

export async function setupAppTest(): Promise<void> {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
  // Radix Checkbox measures itself (PP1.1-S11); jsdom has no ResizeObserver.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
  if (!i18next.isInitialized) {
    await i18next.use(initReactI18next).init({
      lng: 'en',
      resources: {
        en: {
          common,
          vocab,
          feed,
          legal,
          errors,
          auth,
          admin,
          profile,
          projects,
          onboarding,
          notifications,
          network,
          search,
          opportunities,
          moderation,
          privacy,
        },
      },
      defaultNS: 'common',
      interpolation: { escapeValue: false },
      react: { useSuspense: false },
    });
  }
}

export function renderApp(ui: ReactNode, { path = '/home' }: { path?: string } = {}) {
  // A fresh query client per render (PP1.1-S10: nav uses the sign-out mutation).
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <I18nextProvider i18n={i18next}>
          <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
        </I18nextProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}
