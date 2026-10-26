import { render } from '@testing-library/react';
import i18next from 'i18next';
import type { ReactNode } from 'react';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';

import common from '../../../../packages/shared/locales/en/common.json';
import errors from '../../../../packages/shared/locales/en/errors.json';
import legal from '../../../../packages/shared/locales/en/legal.json';
import vocab from '../../../../packages/shared/locales/en/vocab.json';
import { ThemeProvider } from '../shared/theme/ThemeProvider';

// Test helper (PM0.3-S05): renders UI with the real English strings, the theme provider and a
// MemoryRouter, and fills the jsdom gaps Radix and the theme provider need.

export async function setupAppTest(): Promise<void> {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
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
      resources: { en: { common, vocab, legal, errors } },
      defaultNS: 'common',
      interpolation: { escapeValue: false },
      react: { useSuspense: false },
    });
  }
}

export function renderApp(ui: ReactNode, { path = '/home' }: { path?: string } = {}) {
  return render(
    <ThemeProvider>
      <I18nextProvider i18n={i18next}>
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
      </I18nextProvider>
    </ThemeProvider>,
  );
}
