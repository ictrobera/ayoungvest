import { countryName, languageName } from '@ayoungvest/shared/vocab';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { PSEUDO_LOCALE } from '@/shared/i18n/languages';

/** Language and country names in the interface language (PP1.3-S08, D-256), never a raw code. */
export function useDisplayNames() {
  const { i18n } = useTranslation();
  const resolved = i18n.resolvedLanguage ?? 'en';
  const locale = resolved === PSEUDO_LOCALE ? 'en' : resolved;
  return useMemo(
    () => ({
      language: (code: string) => languageName(code, locale),
      country: (code: string) => countryName(code, locale),
      locale,
    }),
    [locale],
  );
}
