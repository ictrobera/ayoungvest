import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { chooseLanguage } from '@/shared/i18n';
import { LANGUAGES, PSEUDO_LOCALE } from '@/shared/i18n/languages';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

// Switch language at any time (PM0.3-S03, L10N-01). Disabled languages are listed as "coming
// soon" (D-194): announced as unavailable and not selectable. Names are endonyms with their own
// `lang`, so screen readers pronounce them and the Ethiopic font loads only for Amharic.

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation(['common', 'vocab']);
  const labelId = useId();
  const current = i18n.resolvedLanguage === PSEUDO_LOCALE ? 'en' : (i18n.resolvedLanguage ?? 'en');

  return (
    <div className="flex items-center gap-2">
      {/* Visible from 640 px; on phones the label stays for screen readers, so headers fit. */}
      <span id={labelId} className="sr-only text-sm text-muted-foreground sm:not-sr-only">
        {t('common:language.label')}
      </span>
      <Select value={current} onValueChange={(code) => void chooseLanguage(code)}>
        <SelectTrigger aria-labelledby={labelId} className="h-11 min-w-32 sm:min-w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {LANGUAGES.map(({ code, enabled }) => (
            <SelectItem key={code} value={code} disabled={!enabled}>
              <span lang={code}>{t(`vocab:language.${code}`)}</span>
              {!enabled && (
                <span className="ml-2 text-xs text-muted-foreground">
                  {t('common:language.comingSoon')}
                </span>
              )}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
