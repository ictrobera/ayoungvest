import { ChevronDownIcon } from 'lucide-react';
import { lazy, Suspense, useId } from 'react';
import { useTranslation } from 'react-i18next';

import { PSEUDO_LOCALE } from '@/shared/i18n/languages';
import { cn } from '@/shared/lib/cn';
import { OPEN_KEYS, useLoadOnIntent } from '@/shared/lib/use-load-on-intent';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';

// Switch language at any time (PM0.3-S03, L10N-01). Names are endonyms with their own `lang`, so
// screen readers pronounce them and the Ethiopic font loads only for Amharic.
// M0.3 bundle follow-up: the Radix select is a lazy chunk. Until it's needed, a look-alike combobox with the
// same name stands in; it preloads the chunk on idle or first intent and opens it when activated.

const loadSelect = () => import('./LanguageSelect');
const LanguageSelect = lazy(loadSelect);

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation(['common', 'vocab']);
  const labelId = useId();
  const current = i18n.resolvedLanguage === PSEUDO_LOCALE ? 'en' : (i18n.resolvedLanguage ?? 'en');
  const { active, activate, preload } = useLoadOnIntent(loadSelect);

  const standIn = (
    <button
      type="button"
      role="combobox"
      aria-labelledby={labelId}
      aria-expanded={false}
      aria-haspopup="listbox"
      data-slot="select-trigger"
      data-size="default"
      className={cn(SELECT_TRIGGER_CLASS, 'h-11 min-w-32 sm:min-w-44')}
      onPointerEnter={preload}
      onFocus={preload}
      onTouchStart={preload}
      onClick={activate}
      onKeyDown={(event) => {
        if (!OPEN_KEYS.has(event.key)) return;
        event.preventDefault();
        activate();
      }}
    >
      <span data-slot="select-value" lang={current}>
        {t(`vocab:language.${current}`)}
      </span>
      <ChevronDownIcon className="size-4 opacity-50" />
    </button>
  );

  return (
    <div className="flex items-center gap-2">
      {/* Visible from 640 px; on phones the label stays for screen readers, so headers fit. */}
      <span id={labelId} className="sr-only text-sm text-muted-foreground sm:not-sr-only">
        {t('common:language.label')}
      </span>
      {active ? (
        <Suspense fallback={standIn}>
          <LanguageSelect labelId={labelId} current={current} openOnMount />
        </Suspense>
      ) : (
        standIn
      )}
    </div>
  );
}
