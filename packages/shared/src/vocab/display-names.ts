// Display names for profile languages and countries (PP1.3-S01, D-256): from Intl.DisplayNames in
// the interface language, then English, then the override map, so a raw code is never shown.

/** English names where Intl has none, or where the app uses a different name. */
export const LANGUAGE_NAME_OVERRIDES: Readonly<Record<string, string>> = Object.freeze({
  om: 'Afaan Oromoo', // as in the interface-language switcher (vocab.json)
  sid: 'Sidamo',
  wal: 'Wolaytta',
});

type Kind = 'language' | 'region';

function intlName(kind: Kind, code: string, locale: string): string | null {
  try {
    const name = new Intl.DisplayNames([locale], { type: kind, fallback: 'none' }).of(code);
    return name && name.toLowerCase() !== code.toLowerCase() ? name : null;
  } catch {
    return null; // an unknown locale, or no Intl.DisplayNames (old WebViews)
  }
}

/** The language's name in `uiLocale`; in English the override map wins. */
export function languageName(code: string, uiLocale = 'en'): string {
  const override = LANGUAGE_NAME_OVERRIDES[code];
  if (override && uiLocale === 'en') return override;
  return (
    intlName('language', code, uiLocale) ?? override ?? intlName('language', code, 'en') ?? code
  );
}

/** The country's name in `uiLocale`, falling back to English. */
export function countryName(code: string, uiLocale = 'en'): string {
  return intlName('region', code, uiLocale) ?? intlName('region', code, 'en') ?? code;
}
