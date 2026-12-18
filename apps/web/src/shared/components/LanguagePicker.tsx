import { ALL_LANGUAGES, COMMON_LANGUAGES, LANGUAGE_PROFICIENCY } from '@ayoungvest/shared/vocab';
import type { LanguageProficiency } from '@ayoungvest/shared/vocab';
import { XIcon } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ToggleChip } from './TagPicker';

import { useDisplayNames } from '@/shared/hooks/useDisplayNames';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';

export type SpokenLanguage = { code: string; proficiency: LanguageProficiency | null };

/**
 * Spoken languages (PP1.3-S08, D-256, D-260): the common ones as chips, any other one through a
 * search over the full list (the browser's own suggestion list), and an optional level for each
 * chosen language. Separate from the interface language.
 */
export function LanguagePicker({
  legend,
  value,
  onChange,
  max,
  levels = true,
}: {
  legend: string;
  value: readonly SpokenLanguage[];
  onChange: (languages: SpokenLanguage[]) => void;
  max: number;
  /** False in search filters (PP1.9-S08): one minimum level applies to all, chosen separately. */
  levels?: boolean;
}) {
  const { t } = useTranslation(['profile', 'vocab']);
  const names = useDisplayNames();
  const listId = useId();
  const searchId = useId();
  const [search, setSearch] = useState('');
  const full = value.length >= max;
  const chosen = (code: string) => value.some((l) => l.code === code);
  const byName = useMemo(
    () => new Map(ALL_LANGUAGES.map((code) => [names.language(code).toLowerCase(), code])),
    [names],
  );

  const add = (code: string) => {
    if (!chosen(code) && !full) onChange([...value, { code, proficiency: null }]);
  };
  const remove = (code: string) => onChange(value.filter((l) => l.code !== code));
  const addSearched = () => {
    const code = byName.get(search.trim().toLowerCase());
    if (code) {
      add(code);
      setSearch('');
    }
  };

  return (
    <fieldset>
      <legend className="text-sm font-medium">{legend}</legend>
      <p className="mt-2 text-sm text-muted-foreground">{t('profile:picker.languages.common')}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {COMMON_LANGUAGES.map((code) => (
          <ToggleChip
            key={code}
            pressed={chosen(code)}
            disabled={!chosen(code) && full}
            onToggle={() => (chosen(code) ? remove(code) : add(code))}
          >
            {names.language(code)}
          </ToggleChip>
        ))}
      </div>
      <label htmlFor={searchId} className="mt-4 block text-sm font-medium">
        {t('profile:picker.languages.other')}
      </label>
      <div className="mt-1.5 flex gap-2">
        <Input
          id={searchId}
          list={listId}
          value={search}
          disabled={full}
          aria-describedby={`${searchId}-hint`}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              addSearched();
            }
          }}
        />
        <Button type="button" variant="outline" disabled={full} onClick={addSearched}>
          {t('profile:picker.add')}
        </Button>
      </div>
      <p id={`${searchId}-hint`} className="mt-1 text-xs text-muted-foreground">
        {t('profile:picker.languages.otherHint')}
      </p>
      <datalist id={listId}>
        {[...byName.keys()].map((name) => (
          <option key={name} value={names.language(byName.get(name)!)} />
        ))}
      </datalist>
      {value.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {value.map(({ code, proficiency }) => {
            const name = names.language(code);
            return (
              <li key={code} className="flex flex-wrap items-center gap-2">
                <span className="min-w-32 font-medium">{name}</span>
                {levels && (
                  <select
                    aria-label={t('profile:picker.languages.proficiency', { name })}
                    value={proficiency ?? ''}
                    onChange={(event) =>
                      onChange(
                        value.map((l) =>
                          l.code === code
                            ? {
                                code,
                                proficiency: (event.target.value ||
                                  null) as LanguageProficiency | null,
                              }
                            : l,
                        ),
                      )
                    }
                    data-size="default"
                    className={cn(SELECT_TRIGGER_CLASS, 'bg-background')}
                  >
                    <option value="">{t('profile:picker.languages.proficiencyNone')}</option>
                    {LANGUAGE_PROFICIENCY.map((level) => (
                      <option key={level} value={level}>
                        {t(`vocab:proficiency.${level}`)}
                      </option>
                    ))}
                  </select>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('profile:picker.remove', { name })}
                  onClick={() => remove(code)}
                >
                  <XIcon aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <p role="status" className="mt-2 text-sm text-muted-foreground empty:hidden">
        {full ? t('profile:picker.languages.capReached', { count: max }) : null}
      </p>
    </fieldset>
  );
}
