import {
  CAN_HELP_WITH,
  LANGUAGE_PROFICIENCY,
  LOOKING_FOR,
  ROLES,
  SECTORS,
} from '@ayoungvest/shared/vocab';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { joinList, listOf, type PeopleState } from '../people-filters';
import { useDebounced } from '../useSearchState';

import { CountrySelect } from '@/shared/components/CountrySelect';
import { LanguagePicker } from '@/shared/components/LanguagePicker';
import { SkillAutocomplete } from '@/shared/components/SkillAutocomplete';
import { TagPicker } from '@/shared/components/TagPicker';
import { cn } from '@/shared/lib/cn';
import { Input } from '@/shared/ui/input';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';

// The people search filters (PP1.9-S08, NET-09; FD-5c), inside the filter panel. Each change
// applies at once (the URL, then the results); the city applies after typing stops. The minimum
// language level appears only once a language is chosen, and goes when the last one is removed.
// Labels are the approved profile ones.

const MAX = 20; // the API's limit per filter

const TAGS = [
  ['sectors', SECTORS, 'sectors', 'profile:page.tags.sector'],
  ['interests', SECTORS, 'sectors', 'profile:page.tags.interest'],
  ['roles', ROLES, 'roles', 'profile:page.tags.role'],
  ['lookingFor', LOOKING_FOR, 'lookingFor', 'profile:page.tags.lookingFor'],
  ['canHelpWith', CAN_HELP_WITH, 'canHelpWith', 'profile:page.tags.canHelpWith'],
] as const;

export function PeopleFilters({
  state,
  update,
}: {
  state: PeopleState;
  update: (patch: Partial<PeopleState>) => void;
}) {
  const { t } = useTranslation(['search', 'profile', 'vocab']);
  const skillsId = useId();
  const countryId = useId();
  const cityId = useId();
  const levelId = useId();
  const [city, setCity] = useState(state.city);
  const settledCity = useDebounced(city.trim());
  useEffect(() => {
    if (settledCity !== state.city) update({ city: settledCity });
  }, [settledCity, state.city, update]);
  const languages = listOf(state.languages);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <label htmlFor={skillsId} className="text-sm font-medium">
          {t('profile:page.skills')}
        </label>
        <div className="mt-1.5">
          <SkillAutocomplete
            id={skillsId}
            value={listOf(state.skills)}
            onChange={(skills) => update({ skills: joinList(skills) })}
            max={MAX}
          />
        </div>
      </div>
      {TAGS.map(([name, options, vocab, legend]) => (
        <TagPicker
          key={name}
          legend={t(legend)}
          options={options}
          label={(code) => t(`vocab:${vocab}.${code}`)}
          value={listOf(state[name])}
          onChange={(codes) => update({ [name]: joinList(codes) })}
          max={MAX}
        />
      ))}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={countryId} className="text-sm font-medium">
            {t('profile:entry.experiences.countryCode')}
          </label>
          <CountrySelect
            id={countryId}
            className="mt-1.5"
            value={state.country || null}
            onChange={(code) => update({ country: code ?? '' })}
          />
        </div>
        <div>
          <label htmlFor={cityId} className="text-sm font-medium">
            {t('profile:edit.city')}
          </label>
          <Input
            id={cityId}
            className="mt-1.5"
            maxLength={100}
            value={city}
            onChange={(event) => setCity(event.target.value)}
          />
        </div>
      </div>
      <LanguagePicker
        legend={t('profile:page.languages')}
        levels={false}
        value={languages.map((code) => ({ code, proficiency: null }))}
        onChange={(chosen) =>
          update({
            languages: joinList(chosen.map((l) => l.code)),
            ...(chosen.length === 0 ? { languageMinLevel: '' } : {}),
          })
        }
        max={MAX}
      />
      {languages.length > 0 && (
        <div>
          <label htmlFor={levelId} className="text-sm font-medium">
            {t('search:filters.minLevel')}
          </label>
          <select
            id={levelId}
            value={state.languageMinLevel}
            onChange={(event) => update({ languageMinLevel: event.target.value })}
            data-size="default"
            className={cn(SELECT_TRIGGER_CLASS, 'mt-1.5 w-full bg-background')}
          >
            <option value="">{t('search:filters.anyLevel')}</option>
            {LANGUAGE_PROFICIENCY.map((level) => (
              <option key={level} value={level}>
                {t(`vocab:proficiency.${level}`)}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
