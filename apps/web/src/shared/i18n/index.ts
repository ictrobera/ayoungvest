import i18next, { type BackendModule, type i18n as I18n } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { detectLanguage, readStoredLanguage, storeLanguage } from './detect';
import { DEFAULT_LANGUAGE, PSEUDO_LOCALE } from './languages';

// i18n setup (PM0.3-S03, C-7, UI-06). Strings live in packages/shared/locales/<lng>/<ns>.json and
// load lazily per language and namespace (each file is its own chunk). `en` is the fallback.

type LocaleModule = { default: Record<string, unknown> };

// Shipped languages; the pseudo-locale is generated (git-ignored) and loaded only in dev and
// test-mode builds (Playwright), never in a production-mode build. MODE is replaced at build time.
const LOCALES = import.meta.glob<LocaleModule>([
  '../../../../../packages/shared/locales/*/*.json',
  // Negative globs must use the same relative form; `!**/en-XA/**` doesn't match here.
  '!../../../../../packages/shared/locales/en-XA/*.json',
]);
const PSEUDO_ALLOWED = import.meta.env.MODE !== 'production';
const PSEUDO = !PSEUDO_ALLOWED
  ? {}
  : import.meta.glob<LocaleModule>('../../../../../packages/shared/locales/en-XA/*.json');

const localeFile = (lng: string, ns: string) =>
  (lng === PSEUDO_LOCALE ? PSEUDO : LOCALES)[
    `../../../../../packages/shared/locales/${lng}/${ns}.json`
  ];

export const lazyLocales: BackendModule = {
  type: 'backend',
  init() {},
  read(lng, ns, callback) {
    const load = localeFile(lng, ns);
    if (!load) {
      callback(null, {});
      return;
    }
    load().then(
      (module) => callback(null, module.default),
      (error: unknown) => callback(error instanceof Error ? error : new Error(String(error)), null),
    );
  },
};

let userLocale: string | null = null;

/** Called by the session wiring (PM0.3-S06, P1.1) with the signed-in user's saved locale. */
export function setUserLocale(locale: string | null): void {
  userLocale = locale;
  void i18next.changeLanguage(currentDetection());
}

const currentDetection = () =>
  detectLanguage({
    userLocale,
    stored: readStoredLanguage(),
    browser: navigator.languages,
    search: window.location.search,
    allowPseudo: PSEUDO_ALLOWED,
  });

/** Keeps `<html lang>` in sync and remembers explicit choices (not the pseudo-locale). */
export function onLanguageChanged(lng: string): void {
  document.documentElement.lang = lng === PSEUDO_LOCALE ? DEFAULT_LANGUAGE : lng;
}

export function initI18n(instance: I18n = i18next): Promise<unknown> {
  instance.on('languageChanged', onLanguageChanged);
  return instance
    .use(lazyLocales)
    .use(initReactI18next)
    .init({
      lng: currentDetection(),
      fallbackLng: DEFAULT_LANGUAGE,
      ns: ['common', 'vocab'],
      defaultNS: 'common',
      interpolation: { escapeValue: false }, // React escapes
      react: { useSuspense: true },
      returnNull: false,
    });
}

/** Switches language and stores the choice (the LanguageSwitcher's action). */
export function chooseLanguage(code: string): Promise<unknown> {
  storeLanguage(code);
  return i18next.changeLanguage(code);
}

export { i18next };
