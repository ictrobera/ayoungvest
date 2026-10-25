import { DEFAULT_LANGUAGE, isEnabledLanguage, PSEUDO_LOCALE, type LanguageCode } from './languages';

// Language detection (PM0.3-S03): user setting > stored choice > browser languages > English.
// Only enabled languages count, so a stored "am" or a browser in "am-ET" falls back to English
// until Amharic is enabled (P2.11).

/** localStorage key for an explicit choice; P1.3 syncs it with the server-side setting. */
export const LANGUAGE_STORAGE_KEY = 'av:lang';

export type DetectInput = {
  /** The signed-in user's saved locale (from the session, once P1.1 provides it). */
  userLocale?: string | null | undefined;
  stored?: string | null | undefined;
  browser?: readonly string[] | undefined;
  /** `location.search`; `?lng=en-XA` selects the pseudo-locale outside production. */
  search?: string | undefined;
  allowPseudo?: boolean | undefined;
};

const primary = (tag: string) => tag.toLowerCase().split('-')[0] ?? '';

export function detectLanguage(input: DetectInput): LanguageCode | typeof PSEUDO_LOCALE {
  if (input.allowPseudo && new URLSearchParams(input.search ?? '').get('lng') === PSEUDO_LOCALE) {
    return PSEUDO_LOCALE;
  }
  for (const candidate of [input.userLocale, input.stored]) {
    if (candidate && isEnabledLanguage(candidate)) return candidate;
  }
  for (const tag of input.browser ?? []) {
    const code = primary(tag);
    if (isEnabledLanguage(code)) return code;
  }
  return DEFAULT_LANGUAGE;
}

// Storage can be blocked (private mode, some in-app browsers): never let that throw.
export function readStoredLanguage(): string | null {
  try {
    return window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeLanguage(code: string): void {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
  } catch {
    // Not persisted; the choice still applies for this visit.
  }
}
