import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import common from '../../../../../../packages/shared/locales/en/common.json';
import vocab from '../../../../../../packages/shared/locales/en/vocab.json';

import { LanguageSwitcher } from './LanguageSwitcher';

import { LANGUAGE_STORAGE_KEY } from '@/shared/i18n/detect';

// jsdom lacks a few DOM APIs Radix Select uses.
beforeAll(async () => {
  // The real select is a lazy chunk (M0.3 bundle follow-up); load it up front so tests don't time the import.
  await import('./LanguageSelect');
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
  await i18next.use(initReactI18next).init({
    lng: 'en',
    resources: { en: { common, vocab } },
    defaultNS: 'common',
    interpolation: { escapeValue: false },
  });
  // The chunk import can take over 10 s when the whole suite runs on a busy machine (PP1.3-S06).
}, 30_000);
afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const renderSwitcher = () =>
  render(
    // The select reads the session (PP1.3-S12: signed-in members save their language).
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18next}>
        <LanguageSwitcher />
      </I18nextProvider>
    </QueryClientProvider>,
  );

describe('LanguageSwitcher (PM0.3-S03, D-194)', () => {
  it('has an accessible name and shows English', () => {
    renderSwitcher();
    const trigger = screen.getByRole('combobox', { name: 'Language' });
    expect(trigger.textContent).toContain('English');
  });

  it('lists three languages; Amharic and Afaan Oromoo are unavailable and marked "coming soon"', async () => {
    renderSwitcher();
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('combobox', { name: 'Language' }), { key: 'Enter' });
    });
    const options = await screen.findAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual([
      'English',
      'አማርኛcoming soon',
      'Afaan Oromoocoming soon',
    ]);
    expect(options.map((o) => o.getAttribute('aria-disabled'))).toEqual([null, 'true', 'true']);
    expect(screen.getByText('አማርኛ').getAttribute('lang')).toBe('am');
    expect(screen.getByText('Afaan Oromoo').getAttribute('lang')).toBe('om');
  });

  // Storing a real choice is covered in detect.test.ts; Radix doesn't report re-selecting the
  // current value, and English is the only enabled language in R1.
  it('cannot select a disabled language: nothing is stored and English stays selected', async () => {
    renderSwitcher();
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('combobox', { name: 'Language' }), { key: 'Enter' });
    });
    expect(
      (await screen.findByRole('option', { name: 'English' })).getAttribute('aria-selected'),
    ).toBe('true');
    await act(async () => {
      fireEvent.click(screen.getByRole('option', { name: /አማርኛ/ }));
    });
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
    expect(i18next.language).toBe('en');
    // The list stays open, and Radix hides the rest of the page from assistive tech meanwhile.
    expect(screen.getByRole('combobox', { name: 'Language', hidden: true }).textContent).toContain(
      'English',
    );
  });
});
