import { PROJECT_STAGES, PROJECT_TYPES, SECTORS, SUPPORT_NEEDED } from '@ayoungvest/shared/vocab';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { joinList, listOf } from '../people-filters';
import {
  clearedProjects,
  ON,
  PROJECT_LIST_FILTERS,
  type ProjectListFilter,
  type ProjectState,
} from '../project-filters';
import { useDebounced } from '../useSearchState';

import { FilterChipList, type FilterChip } from './ActiveFilterChips';

import { CountrySelect } from '@/shared/components/CountrySelect';
import { SkillAutocomplete } from '@/shared/components/SkillAutocomplete';
import { TagPicker } from '@/shared/components/TagPicker';
import { useDisplayNames } from '@/shared/hooks/useDisplayNames';
import { Input } from '@/shared/ui/input';

// The Marketplace filters (PP1.9-S10, PRJ-09), inside the filter panel, and their chips. The same
// pickers and approved labels as the project form; each change applies at once, the city after
// typing stops.

const MAX = 20; // the API's limit per filter

const TAGS = [
  ['types', PROJECT_TYPES, 'projectTypes', 'projects:form.type'],
  ['stages', PROJECT_STAGES, 'projectStages', 'projects:form.stage'],
  ['sectors', SECTORS, 'sectors', 'projects:page.sectors'],
  ['supportNeeded', SUPPORT_NEEDED, 'supportNeeded', 'projects:form.supportNeeded'],
] as const;

const VOCAB: Partial<Record<ProjectListFilter, string>> = {
  types: 'projectTypes',
  stages: 'projectStages',
  sectors: 'sectors',
  supportNeeded: 'supportNeeded',
};

type Props = { state: ProjectState; update: (patch: Partial<ProjectState>) => void };

export function ProjectFilters({ state, update }: Props) {
  const { t } = useTranslation(['projects', 'profile', 'vocab']);
  const skillsId = useId();
  const countryId = useId();
  const cityId = useId();
  const [city, setCity] = useState(state.city);
  const settledCity = useDebounced(city.trim());
  useEffect(() => {
    if (settledCity !== state.city) update({ city: settledCity });
  }, [settledCity, state.city, update]);

  return (
    <div className="flex flex-col gap-6">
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
      <div>
        <label htmlFor={skillsId} className="text-sm font-medium">
          {t('projects:form.skills')}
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
    </div>
  );
}

export function ProjectFilterChips({ state, update }: Props) {
  const { t } = useTranslation(['search', 'vocab']);
  const names = useDisplayNames();
  const chips: FilterChip<ProjectState>[] = [
    ...(state.includeArchived === ON
      ? [
          {
            key: 'archived',
            label: t('search:projects.includeArchived'),
            remove: { includeArchived: '' },
          },
        ]
      : []),
    ...PROJECT_LIST_FILTERS.flatMap((name) => {
      const values = listOf(state[name]);
      return values.map((value) => ({
        key: `${name}:${value}`,
        label: name === 'skills' ? value : t(`vocab:${VOCAB[name]}.${value}`),
        remove: { [name]: joinList(values.filter((v) => v !== value)) },
      }));
    }),
    ...(state.country
      ? [{ key: 'country', label: names.country(state.country), remove: { country: '' } }]
      : []),
    ...(state.city ? [{ key: 'city', label: state.city, remove: { city: '' } }] : []),
  ];
  return <FilterChipList chips={chips} update={update} onClear={() => update(clearedProjects())} />;
}
