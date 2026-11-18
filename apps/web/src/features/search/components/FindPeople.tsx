import { SEARCH_PAGE_SIZE, SEARCH_RESULT_CAP } from '@ayoungvest/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { SearchIcon, SearchXIcon } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { searchPeople } from '../api';
import { useDebounced, useSearchState } from '../useSearchState';

import { PersonResultCard } from './PersonResultCard';

import { keys } from '@/shared/api/keys';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

// Network › Find people (PP1.9-S07, NET-09, UI-03; D-393, D-394). A keyword (applied 300 ms after
// typing stops) and pages of 20, both in the URL. Without a keyword the API orders people by what
// you share (D-g). Filters come with S08. A search rate limit shows the search wording with the
// wait time, through the standard error state.

const NAMES = ['q', 'page'] as const;

export function FindPeople() {
  const { t } = useTranslation(['search', 'common']);
  const inputId = useId();
  const [state, update] = useSearchState(NAMES);
  const [text, setText] = useState(state.q);
  const keyword = useDebounced(text.trim());
  useEffect(() => {
    if (keyword !== state.q) update({ q: keyword });
  }, [keyword, state.q, update]);

  const page = Math.max(1, Number(state.page) || 1);
  const params = { q: state.q, page: page > 1 ? String(page) : '' };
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
      <QueryBoundary
        query={query}
        isEmpty={(data) => data.data.length === 0}
        empty={{
          icon: SearchXIcon,
          title: t('common:empty.search.title'),
          description: t('common:empty.search.text'),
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
