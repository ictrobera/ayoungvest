import {
  GEOGRAPHY_REGIONS,
  OPPORTUNITY_TYPES,
  PROJECT_STAGES,
  SECTORS,
} from '@ayoungvest/shared/vocab';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import {
  clearedOpportunities,
  DEADLINE_WINDOWS,
  ON,
  OPPORTUNITY_LIST_FILTERS,
  type OpportunityListFilter,
  type OpportunityState,
} from '../opportunity-filters';

import { FilterChipList, type FilterChip } from '@/features/search/components/ActiveFilterChips';
import { joinList, listOf } from '@/features/search/people-filters';
import { CountrySelect } from '@/shared/components/CountrySelect';
import { TagPicker } from '@/shared/components/TagPicker';
import { useDisplayNames } from '@/shared/hooks/useDisplayNames';

// The Hub filters (PP1.10-S06a, OPP-05), inside the filter panel, and their chips. The approved
// vocabulary labels; each change applies at once.

const MAX = 20; // the API's limit per filter

const TAGS = [
  ['types', OPPORTUNITY_TYPES, 'opportunityTypes', 'opportunities:filters.types'],
  ['sectors', SECTORS, 'sectors', 'opportunities:filters.sectors'],
  ['stages', PROJECT_STAGES, 'projectStages', 'opportunities:filters.stages'],
  ['regions', GEOGRAPHY_REGIONS, 'geographyRegions', 'opportunities:filters.regions'],
] as const;

const VOCAB: Record<OpportunityListFilter, string> = {
  types: 'opportunityTypes',
  sectors: 'sectors',
  stages: 'projectStages',
  regions: 'geographyRegions',
};

type Props = { state: OpportunityState; update: (patch: Partial<OpportunityState>) => void };

export function OpportunityFilters({ state, update }: Props) {
  const { t } = useTranslation(['opportunities', 'vocab']);
  const countryId = useId();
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
        <label htmlFor={countryId} className="text-sm font-medium">
          {t('opportunities:filters.country')}
        </label>
        <CountrySelect
          id={countryId}
          className="mt-1.5"
          value={state.country || null}
          onChange={(code) => update({ country: code ?? '' })}
        />
      </div>
    </div>
  );
}

export function OpportunityFilterChips({ state, update }: Props) {
  const { t } = useTranslation(['opportunities', 'vocab']);
  const names = useDisplayNames();
  const toggles = [
    ['includeClosed', 'opportunities:includeClosed'],
    ['verifiedOnly', 'opportunities:filters.verifiedOnly'],
  ] as const;
  const chips: FilterChip<OpportunityState>[] = [
    ...toggles.flatMap(([name, label]) =>
      state[name] === ON ? [{ key: name, label: t(label), remove: { [name]: '' } }] : [],
    ),
    ...(DEADLINE_WINDOWS.includes(state.within as (typeof DEADLINE_WINDOWS)[number])
      ? [
          {
            key: 'within',
            label: t('opportunities:filters.withinDays', { count: Number(state.within) }),
            remove: { within: '' },
          },
        ]
      : []),
    ...OPPORTUNITY_LIST_FILTERS.flatMap((name) => {
      const values = listOf(state[name]);
      return values.map((value) => ({
        key: `${name}:${value}`,
        label: t(`vocab:${VOCAB[name]}.${value}`),
        remove: { [name]: joinList(values.filter((v) => v !== value)) },
      }));
    }),
    ...(state.country
      ? [{ key: 'country', label: names.country(state.country), remove: { country: '' } }]
      : []),
  ];
  return (
    <FilterChipList chips={chips} update={update} onClear={() => update(clearedOpportunities())} />
  );
}
