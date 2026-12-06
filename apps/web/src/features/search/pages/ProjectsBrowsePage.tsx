import {
  PROJECT_SORTS,
  SEARCH_PAGE_SIZE,
  SEARCH_RESULT_CAP,
  type ProjectSearchPageDto,
} from '@ayoungvest/shared';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { ListFilterIcon, SearchIcon, SearchXIcon } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { searchProjects } from '../api';
import { FilterSheet } from '../components/FilterSheet';
import { ProjectFilterChips, ProjectFilters } from '../components/ProjectFilters';
import { ProjectResultCard } from '../components/ProjectResultCard';
import {
  clearedProjects,
  countProjectFilters,
  ON,
  PROJECT_PARAMS,
  shownSort,
} from '../project-filters';
import { useDebounced, useSearchState } from '../useSearchState';

import { useSession } from '@/features/auth/useSession';
import { ShowMore } from '@/features/network/components/ShowMore';
import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { ToggleChip } from '@/shared/components/TagPicker';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';

// The Marketplace (PP1.9-S10, PRJ-09, PRJ-06, UI-03; D-b, D-c, D-398): members and visitors browse
// and search published projects. A keyword (applied 300 ms after typing stops), filters in a
// panel with chips, "Include archived" and a sort, all in the URL. The API decides what each
// viewer gets: visitors see Public summary projects by their summary only. "Show more" loads the
// next 20 (by page for relevance, by cursor for the other sorts; at most 500).

type Next = { cursor: string } | { page: number } | undefined;

const nextOf = (last: ProjectSearchPageDto): Next => {
  if (last.nextCursor) return { cursor: last.nextCursor };
  if (last.page === null || last.data.length < SEARCH_PAGE_SIZE) return undefined;
  const shown = last.page * SEARCH_PAGE_SIZE;
  const total = last.total === '500+' ? SEARCH_RESULT_CAP : last.total;
  return shown < Math.min(total, SEARCH_RESULT_CAP) ? { page: last.page + 1 } : undefined;
};

export function ProjectsBrowsePage() {
  const { t } = useTranslation(['search', 'common']);
  const visitor = !useSession().data?.user;
  const inputId = useId();
  const sortId = useId();
  const filtersId = useId();
  const [state, update] = useSearchState(PROJECT_PARAMS);
  const [panelOpen, setPanelOpen] = useState(false);
  const filters = countProjectFilters(state);
  const [text, setText] = useState(state.q);
  const keyword = useDebounced(text.trim());
  useEffect(() => {
    if (keyword !== state.q) update({ q: keyword });
  }, [keyword, state.q, update]);
  const sort = shownSort(state);
  const sorts = PROJECT_SORTS.filter((s) => s !== 'relevance' || state.q);

  const query = useInfiniteQuery({
    queryKey: keys.search.projects(state),
    queryFn: ({ pageParam, signal }) =>
      searchProjects(
        {
          ...state,
          ...(pageParam && 'cursor' in pageParam ? { cursor: pageParam.cursor } : {}),
          ...(pageParam && 'page' in pageParam ? { page: String(pageParam.page) } : {}),
        },
        signal,
      ),
    initialPageParam: undefined as Next,
    getNextPageParam: nextOf,
    placeholderData: keepPreviousData,
  });

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageMeta title={t('common:nav.marketplace')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('common:nav.marketplace')}</h1>
      <form role="search" className="relative" onSubmit={(event) => event.preventDefault()}>
        <label htmlFor={inputId} className="sr-only">
          {t('search:projects.label')}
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
          placeholder={t('search:projects.placeholder')}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </form>
      <div className="flex flex-wrap items-center gap-2">
        <Button id={filtersId} type="button" variant="outline" onClick={() => setPanelOpen(true)}>
          <ListFilterIcon aria-hidden />
          {filters > 0
            ? t('search:filters.buttonCount', { count: filters })
            : t('search:filters.button')}
        </Button>
        <ToggleChip
          pressed={state.includeArchived === ON}
          onToggle={() => update({ includeArchived: state.includeArchived === ON ? '' : ON })}
        >
          {t('search:projects.includeArchived')}
        </ToggleChip>
        <div className="ms-auto flex items-center gap-2">
          <label htmlFor={sortId} className="text-sm text-muted-foreground">
            {t('search:projects.sort')}
          </label>
          <select
            id={sortId}
            value={sort}
            onChange={(event) => update({ sort: event.target.value })}
            data-size="default"
            className={cn(SELECT_TRIGGER_CLASS, 'bg-background')}
          >
            {sorts.map((s) => (
              <option key={s} value={s}>
                {t(`search:projects.sorts.${s}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <ProjectFilterChips state={state} update={update} />
      <FilterSheet
        returnFocusTo={filtersId}
        open={panelOpen}
        onOpenChange={setPanelOpen}
        description={t('search:projects.filtersDescription')}
        count={filters}
        onClear={() => update(clearedProjects())}
      >
        <ProjectFilters state={state} update={update} />
      </FilterSheet>
      <QueryBoundary
        query={query}
        isEmpty={(data) => data.pages.every((p) => p.data.length === 0)}
        empty={{
          icon: SearchXIcon,
          title: t('common:empty.search.title'),
          description: t('common:empty.search.text'),
          ...(filters > 0
            ? {
                action: (
                  <Button type="button" variant="outline" onClick={() => update(clearedProjects())}>
                    {t('common:search.clearFilters')}
                  </Button>
                ),
              }
            : {}),
        }}
      >
        {(data) => {
          const total = data.pages[0]?.total ?? 0;
          return (
            <div className="flex flex-col gap-3" aria-busy={query.isFetching}>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {total === '500+'
                  ? t('search:projects.countMany')
                  : t('search:projects.count', { count: total })}
              </p>
              <ul className="flex flex-col gap-3">
                {data.pages.flatMap((p) =>
                  p.data.map((project) => (
                    <ProjectResultCard
                      key={project.id}
                      project={project}
                      keyword={state.q}
                      visitor={visitor}
                    />
                  )),
                )}
              </ul>
              <ShowMore query={query} />
            </div>
          );
        }}
      </QueryBoundary>
    </div>
  );
}
