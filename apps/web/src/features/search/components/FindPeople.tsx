import { SEARCH_PAGE_SIZE, SEARCH_RESULT_CAP } from '@ayoungvest/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ListFilterIcon, SearchIcon, SearchXIcon } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { searchPeople } from '../api';
import { cleared, countFilters, ON, PEOPLE_PARAMS } from '../people-filters';
import { useDebounced, useSearchState } from '../useSearchState';

import { ActiveFilterChips } from './ActiveFilterChips';
import { PeopleFilters } from './PeopleFilters';
import { PersonResultCard } from './PersonResultCard';

import { keys } from '@/shared/api/keys';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { ToggleChip } from '@/shared/components/TagPicker';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/shared/ui/sheet';

// Network › Find people (PP1.9-S07, NET-09, UI-03; D-393, D-394). A keyword (applied 300 ms after
// typing stops) and pages of 20, both in the URL. Without a keyword the API orders people by what
// you share (D-g). A search rate limit shows the search wording with the wait time, through the
// standard error state. Filters (S08): "Open to co-found" beside the box, the rest in a panel;
// the chosen ones show as chips. Every filter is in the URL too.

export function FindPeople() {
  const { t } = useTranslation(['search', 'common']);
  const inputId = useId();
  const [state, update] = useSearchState(PEOPLE_PARAMS);
  const [panelOpen, setPanelOpen] = useState(false);
  // Clearing inside the panel also resets its own fields (the city box keeps typed text).
  const [panelKey, setPanelKey] = useState(0);
  const filters = countFilters(state);
  const [text, setText] = useState(state.q);
  const keyword = useDebounced(text.trim());
  useEffect(() => {
    if (keyword !== state.q) update({ q: keyword });
  }, [keyword, state.q, update]);

  const page = Math.max(1, Number(state.page) || 1);
  const params = { ...state, page: page > 1 ? String(page) : '' };
  const query = useQuery({
    queryKey: keys.search.people(params),
    queryFn: ({ signal }) => searchPeople(params, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="flex flex-col gap-4">
      <form role="search" className="relative" onSubmit={(event) => event.preventDefault()}>
        <label htmlFor={inputId} className="sr-only">
          {t('search:people.label')}
        </label>
        <SearchIcon
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id={inputId}
          type="search"
          className="pl-9"
          maxLength={100}
          placeholder={t('search:people.placeholder')}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </form>
      <div className="flex flex-wrap items-center gap-2">
        <ToggleChip
          pressed={state.openToCofound === ON}
          onToggle={() => update({ openToCofound: state.openToCofound === ON ? '' : ON })}
        >
          {t('search:filters.openToCofound')}
        </ToggleChip>
        <Button type="button" variant="outline" onClick={() => setPanelOpen(true)}>
          <ListFilterIcon aria-hidden />
          {filters > 0
            ? t('search:filters.buttonCount', { count: filters })
            : t('search:filters.button')}
        </Button>
      </div>
      <ActiveFilterChips state={state} update={update} />
      <Sheet open={panelOpen} onOpenChange={setPanelOpen}>
        <SheetContent className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{t('search:filters.title')}</SheetTitle>
            <SheetDescription className="sr-only">
              {t('search:filters.description')}
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-4">
            <PeopleFilters key={panelKey} state={state} update={update} />
          </div>
          <SheetFooter className="flex-row flex-wrap justify-between">
            <Button
              type="button"
              variant="ghost"
              disabled={filters === 0}
              onClick={() => {
                update(cleared());
                setPanelKey((key) => key + 1);
              }}
            >
              {t('common:search.clearFilters')}
            </Button>
            <Button type="button" onClick={() => setPanelOpen(false)}>
              {t('search:filters.show')}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      <QueryBoundary
        query={query}
        isEmpty={(data) => data.data.length === 0}
        empty={{
          icon: SearchXIcon,
          title: t('common:empty.search.title'),
          description: t('common:empty.search.text'),
          ...(filters > 0
            ? {
                action: (
                  <Button type="button" variant="outline" onClick={() => update(cleared())}>
                    {t('common:search.clearFilters')}
                  </Button>
                ),
              }
            : {}),
        }}
      >
        {(data) => {
          const pages = Math.ceil(
            Math.min(data.total === '500+' ? SEARCH_RESULT_CAP : data.total, SEARCH_RESULT_CAP) /
              SEARCH_PAGE_SIZE,
          );
          return (
            <div className="flex flex-col gap-3" aria-busy={query.isFetching}>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {data.total === '500+'
                  ? t('search:people.countMany')
                  : t('search:people.count', { count: data.total })}
              </p>
              <ul className="flex flex-col gap-2">
                {data.data.map((person) => (
                  <PersonResultCard key={person.userId} person={person} />
                ))}
              </ul>
              {pages > 1 && (
                <nav
                  aria-label={t('search:pagination.label')}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <Button
                    type="button"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => update({ page: page > 2 ? String(page - 1) : '' })}
                  >
                    {t('search:pagination.previous')}
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    {t('search:pagination.page', { page, pages })}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={page >= pages}
                    onClick={() => update({ page: String(page + 1) })}
                  >
                    {t('search:pagination.next')}
                  </Button>
                </nav>
              )}
            </div>
          );
        }}
      </QueryBoundary>
    </div>
  );
}
