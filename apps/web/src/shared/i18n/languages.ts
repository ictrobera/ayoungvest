// Supported languages (PM0.3-S03, L10N-01; SRS: English R1, Amharic R2, Afaan Oromoo R3).
// P2.11 and P3.9 enable Amharic and Afaan Oromoo; if either phase is dropped or postponed,
// remove its entry (D-194). All three are left-to-right.

export type LanguageCode = 'en' | 'am' | 'om';

export type Language = { code: LanguageCode; enabled: boolean; dir: 'ltr' };

export const LANGUAGES: readonly Language[] = [
  { code: 'en', enabled: true, dir: 'ltr' },
  { code: 'am', enabled: false, dir: 'ltr' },
  { code: 'om', enabled: false, dir: 'ltr' },
];

/** Pseudo-locale for layout checks (~40% longer strings); never in production builds. */
export const PSEUDO_LOCALE = 'en-XA';

export const DEFAULT_LANGUAGE: LanguageCode = 'en';

export const isEnabledLanguage = (code: string): code is LanguageCode =>
  LANGUAGES.some((language) => language.enabled && language.code === code);
