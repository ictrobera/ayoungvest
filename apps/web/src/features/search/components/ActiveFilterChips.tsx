import { XIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import {
  cleared,
  joinList,
  LIST_FILTERS,
  listOf,
  ON,
  type ListFilter,
  type PeopleState,
} from '../people-filters';

import { useDisplayNames } from '@/shared/hooks/useDisplayNames';
import { Button } from '@/shared/ui/button';

// The chosen filters as chips under the search box (PP1.9-S08, NET-09; the Marketplace reuses the
// list, S10). Each chip removes its own value; "Clear filters" removes them all and keeps the
// keyword. Chips wrap, so long translations never widen the page.

const VOCAB: Partial<Record<ListFilter, string>> = {
  sectors: 'sectors',
  interests: 'sectors',
  roles: 'roles',
  lookingFor: 'lookingFor',
  canHelpWith: 'canHelpWith',
};

export type FilterChip<S> = { key: string; label: string; remove: Partial<S> };

export function ActiveFilterChips({
  state,
  update,
}: {
  state: PeopleState;
  update: (patch: Partial<PeopleState>) => void;
}) {
  const { t } = useTranslation(['search', 'common', 'vocab']);
  const names = useDisplayNames();
  const label = (name: ListFilter, value: string) =>
    name === 'skills'
      ? value
      : name === 'languages'
        ? names.language(value)
        : t(`vocab:${VOCAB[name]}.${value}`);

  const chips: FilterChip<PeopleState>[] = [
    ...(state.openToCofound === ON
      ? [
          {
            key: 'cofound',
            label: t('search:filters.openToCofound'),
            remove: { openToCofound: '' },
          },
        ]
      : []),
    ...LIST_FILTERS.flatMap((name) => {
      const values = listOf(state[name]);
      return values.map((value) => {
        const rest = values.filter((v) => v !== value);
        return {
          key: `${name}:${value}`,
          label: label(name, value),
          remove: {
            [name]: joinList(rest),
            ...(name === 'languages' && rest.length === 0 ? { languageMinLevel: '' } : {}),
          },
        };
      });
    }),
    ...(state.languageMinLevel
      ? [
          {
            key: 'level',
            label: t('search:filters.minLevelChip', {
              level: t(`vocab:proficiency.${state.languageMinLevel}`),
            }),
            remove: { languageMinLevel: '' },
          },
        ]
      : []),
    ...(state.country
      ? [{ key: 'country', label: names.country(state.country), remove: { country: '' } }]
      : []),
    ...(state.city ? [{ key: 'city', label: state.city, remove: { city: '' } }] : []),
  ];
  return <FilterChipList chips={chips} update={update} onClear={() => update(cleared())} />;
}

export function FilterChipList<S>({
  chips,
  update,
  onClear,
}: {
  chips: FilterChip<S>[];
  update: (patch: Partial<S>) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation(['search', 'common']);
  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <ul className="flex flex-wrap gap-2">
        {chips.map((chip) => (
          <li key={chip.key}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-auto min-h-8 max-w-full whitespace-normal text-left"
              aria-label={t('search:filters.remove', { label: chip.label })}
              onClick={() => update(chip.remove)}
            >
              <span className="break-words">{chip.label}</span>
              <XIcon aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <Button type="button" variant="link" size="sm" onClick={onClear}>
        {t('common:search.clearFilters')}
      </Button>
    </div>
  );
}
