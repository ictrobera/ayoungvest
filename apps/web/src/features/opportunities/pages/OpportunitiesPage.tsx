import {
  SEARCH_PAGE_SIZE,
  SEARCH_RESULT_CAP,
  type OpportunitySummaryDto,
  type SearchPageDto,
} from '@ayoungvest/shared';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { BookmarkIcon, CompassIcon, ListFilterIcon, SearchIcon, SearchXIcon } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { searchOpportunities, viewerTimeZone } from '../api';
import { IncludeUnverifiedToggle } from '../components/IncludeUnverifiedToggle';
import { OpportunityCard } from '../components/OpportunityCard';
import { OpportunityFilterChips, OpportunityFilters } from '../components/OpportunityFilters';
import {
  clearedOpportunities,
  countOpportunityFilters,
  DEADLINE_WINDOWS,
  ON,
  OPPORTUNITY_PARAMS,
  toApiParams,
} from '../opportunity-filters';

import { ROUTES } from '@/app/routes';
import { useSession } from '@/features/auth/useSession';
import { ShowMore } from '@/features/network/components/ShowMore';
import { FilterSheet } from '@/features/search/components/FilterSheet';
import { useDebounced, useSearchState } from '@/features/search/useSearchState';
import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { ToggleChip } from '@/shared/components/TagPicker';
import { cn } from '@/shared/lib/cn';
import { Button, buttonVariants } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';

// The Opportunity Hub (PP1.10-S06a; OPP-03, OPP-05, UI-03): visitors and members browse open
// listings, verified first. A keyword (applied 300 ms after typing stops), filters in a panel with
// chips, "Include closed", "Verified only" and "Closes within", all in the URL. Deadline labels
// count the viewer's own days (the browser's time zone). "Show more" loads the next 20, at most 500.

type Page = SearchPageDto<OpportunitySummaryDto>;

const nextOf = (last: Page): number | undefined => {
  if (last.data.length < SEARCH_PAGE_SIZE) return undefined;
  const total = last.total === '500+' ? SEARCH_RESULT_CAP : last.total;
  return last.page * SEARCH_PAGE_SIZE < Math.min(total, SEARCH_RESULT_CAP)
    ? last.page + 1
    : undefined;
};

export function OpportunitiesPage() {
  const { t } = useTranslation(['opportunities', 'common', 'search']);
  const inputId = useId();
  const windowId = useId();
  const filtersId = useId();
  const [state, update] = useSearchState(OPPORTUNITY_PARAMS);
  const [panelOpen, setPanelOpen] = useState(false);
  const filters = countOpportunityFilters(state);
  const [text, setText] = useState(state.q);
  const keyword = useDebounced(text.trim());
  useEffect(() => {
    if (keyword !== state.q) update({ q: keyword });
  }, [keyword, state.q, update]);
  const [timeZone] = useState(viewerTimeZone);
  const signedIn = !!useSession().data?.user;

  const query = useInfiniteQuery({
    queryKey: keys.opportunities.list({ ...state, tz: timeZone }),
    queryFn: ({ pageParam, signal }) =>
      searchOpportunities(toApiParams(state, pageParam, timeZone), signal),
    initialPageParam: 1,
    getNextPageParam: nextOf,
    placeholderData: keepPreviousData,
  });
  const toggleVerified = () => update({ verifiedOnly: state.verifiedOnly === ON ? '' : ON });
  const toggleClosed = () => update({ includeClosed: state.includeClosed === ON ? '' : ON });
  const searching = filters > 0 || state.q !== '';

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageMeta title={t('common:nav.opportunities')} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('common:nav.opportunities')}</h1>
        {signedIn && (
          <Link to={ROUTES.savedOpportunities} className={buttonVariants({ variant: 'outline' })}>
            <BookmarkIcon aria-hidden />
            {t('opportunities:savedPage.link')}
          </Link>
        )}
      </div>
      <form role="search" className="relative" onSubmit={(event) => event.preventDefault()}>
        <label htmlFor={inputId} className="sr-only">
          {t('opportunities:hub.label')}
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
          placeholder={t('opportunities:hub.placeholder')}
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
        <ToggleChip pressed={state.verifiedOnly === ON} onToggle={toggleVerified}>
          {t('opportunities:filters.verifiedOnly')}
        </ToggleChip>
        <ToggleChip pressed={state.includeClosed === ON} onToggle={toggleClosed}>
          {t('opportunities:includeClosed')}
        </ToggleChip>
        <div className="ms-auto flex items-center gap-2">
          <label htmlFor={windowId} className="text-sm text-muted-foreground">
            {t('opportunities:filters.within')}
          </label>
          <select
            id={windowId}
            value={state.within}
            onChange={(event) => update({ within: event.target.value })}
            data-size="default"
            className={cn(SELECT_TRIGGER_CLASS, 'bg-background')}
          >
            <option value="">{t('opportunities:filters.anyTime')}</option>
            {DEADLINE_WINDOWS.map((days) => (
              <option key={days} value={days}>
                {t('opportunities:filters.days', { count: Number(days) })}
              </option>
            ))}
          </select>
        </div>
      </div>
      <OpportunityFilterChips state={state} update={update} />
      <IncludeUnverifiedToggle />
      <FilterSheet
        returnFocusTo={filtersId}
        open={panelOpen}
        onOpenChange={setPanelOpen}
        description={t('opportunities:hub.filtersDescription')}
        count={filters}
        onClear={() => update(clearedOpportunities())}
      >
        <OpportunityFilters state={state} update={update} />
      </FilterSheet>
      <QueryBoundary
        query={query}
        isEmpty={(data) => data.pages.every((p) => p.data.length === 0)}
        empty={
          searching
            ? {
                icon: SearchXIcon,
                title: t('common:empty.search.title'),
                description: t('common:empty.search.text'),
                ...(filters > 0
                  ? {
                      action: (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => update(clearedOpportunities())}
                        >
                          {t('common:search.clearFilters')}
                        </Button>
                      ),
                    }
                  : {}),
              }
            : {
                icon: CompassIcon,
                title: t('opportunities:empty.hub.title'),
                description: t('opportunities:empty.hub.text'),
              }
        }
      >
        {(data) => {
          const total = data.pages[0]?.total ?? 0;
          return (
            <div className="flex flex-col gap-3" aria-busy={query.isFetching}>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {total === '500+'
                  ? t('opportunities:hub.countMany')
                  : t('opportunities:hub.count', { count: total })}
              </p>
              <ul className="flex flex-col gap-3">
                {data.pages.flatMap((p) =>
                  p.data.map((listing) => <OpportunityCard key={listing.id} listing={listing} />),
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
