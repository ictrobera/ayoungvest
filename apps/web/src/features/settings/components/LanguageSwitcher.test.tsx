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
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
  await i18next.use(initReactI18next).init({
    lng: 'en',
    resources: { en: { common, vocab } },
    defaultNS: 'common',
    interpolation: { escapeValue: false },
  });
});
afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const renderSwitcher = () =>
  render(
    <I18nextProvider i18n={i18next}>
      <LanguageSwitcher />
    </I18nextProvider>,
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
    const options = screen.getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual([
      'English',
      'አማርኛcoming soon',
      'Afaan Oromoocoming soon',
    ]);
    expect(options.map((o) => o.getAttribute('aria-disabled'))).toEqual([null, 'true', 'true']);
    expect(screen.getByText('አማርኛ').getAttribute('lang')).toBe('am');
    expect(screen.getByText('Afaan Oromoo').getAttribute('lang')).toBe('om');
  });

  it('cannot select a disabled language; selecting English stores the choice', async () => {
    renderSwitcher();
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('combobox', { name: 'Language' }), { key: 'Enter' });
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('option', { name: /አማርኛ/ }));
    });
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
    expect(i18next.language).toBe('en');

    await act(async () => {
      fireEvent.click(screen.getByRole('option', { name: 'English' }));
    });
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
  });
});
