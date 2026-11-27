import type { CurationOpportunityDto } from '@ayoungvest/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ChevronRightIcon, CompassIcon, PlusIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { listCuration } from '../api';
import { CurationTabs } from '../components/CurationTabs';

import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { ToggleChip } from '@/shared/components/TagPicker';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';
import { Button, buttonVariants } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';

// /admin/opportunities (PP1.10-S08a; OPP-01, OPP-02, OPP-07 hooks): curators and admins list every
// listing, newest change first, by title or organization, state and verification, with "Not
// checked for 30 days", "Hidden" and "Under review". Filters live in the URL; the search waits
// 300 ms. Each row opens the listing in the editor (S08b).

const STATUSES = ['draft', 'open', 'closed', 'archived'] as const;
const VERIFICATION = ['verified', 'unverified'] as const;
const TOGGLES = ['stale', 'hidden', 'underReview'] as const;
const DEBOUNCE_MS = 300;
const ON = 'true';

type Toggle = (typeof TOGGLES)[number];

export function CurationListPage() {
  const { t } = useTranslation(['admin', 'opportunities']);
  const [params, setParams] = useSearchParams();
  const filters = {
    q: params.get('q') ?? '',
    status: params.get('status') ?? '',
    verification: params.get('verification') ?? '',
    stale: params.get('stale') ?? '',
    hidden: params.get('hidden') ?? '',
    underReview: params.get('underReview') ?? '',
  };
  const [text, setText] = useState(filters.q);
  const update = (name: keyof typeof filters, value: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    });
  useEffect(() => {
    if (text.trim() === filters.q) return;
    const timer = setTimeout(() => update('q', text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  });

  const api = {
    q: filters.q,
    status: filters.status,
    verification: filters.verification,
    stale: filters.stale,
    hidden: filters.hidden,
    reviewState: filters.underReview === ON ? 'under_review' : '',
  };
  const query = useInfiniteQuery({
    queryKey: keys.admin.curation(api),
    queryFn: ({ pageParam }) => listCuration(api, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const onStatus = (value: string) => update('status', value);
  const onVerification = (value: string) => update('verification', value);
  const toggle = (name: Toggle) => () => update(name, filters[name] === ON ? '' : ON);

  return (
    <section className="mx-auto w-full max-w-4xl">
      <PageMeta title={t('admin:curation.title')} />
      <CurationTabs />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('admin:curation.title')}</h1>
        <Link to="/admin/opportunities/new" className={buttonVariants()}>
          <PlusIcon aria-hidden />
          {t('admin:curation.new')}
        </Link>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{t('admin:curation.intro')}</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="curation-q">{t('admin:curation.search')}</Label>
          <Input
            id="curation-q"
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            autoComplete="off"
          />
        </div>
        <Choice
          id="curation-status"
          label={t('admin:curation.status')}
          value={filters.status}
          onChange={onStatus}
          options={[
            ['', t('admin:curation.any')],
            ...STATUSES.map((s) => [s, t(`admin:curation.statuses.${s}`)] as const),
          ]}
        />
        <Choice
          id="curation-verification"
          label={t('admin:curation.verification')}
          value={filters.verification}
          onChange={onVerification}
          options={[
            ['', t('admin:curation.any')],
            ...VERIFICATION.map((v) => [v, t(`admin:curation.verifications.${v}`)] as const),
          ]}
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {TOGGLES.map((name) => (
          <ToggleChip key={name} pressed={filters[name] === ON} onToggle={toggle(name)}>
            {t(`admin:curation.toggles.${name}`)}
          </ToggleChip>
        ))}
      </div>
      <div className="mt-6">
        <QueryBoundary
          query={query}
          isEmpty={(data) => data.pages.every((page) => page.data.length === 0)}
          empty={{
            icon: CompassIcon,
            title: t('admin:curation.empty.title'),
            description: t('admin:curation.empty.text'),
          }}
        >
          {(data) => (
            <>
              <ul className="flex flex-col divide-y rounded-md border">
                {data.pages
                  .flatMap((page) => page.data)
                  .map((listing) => (
                    <Row key={listing.id} listing={listing} />
                  ))}
              </ul>
              {query.hasNextPage && (
                <Button
                  variant="outline"
                  className="mt-4"
                  disabled={query.isFetchingNextPage}
                  onClick={() => void query.fetchNextPage()}
                >
                  {t('admin:users.loadMore')}
                </Button>
              )}
            </>
          )}
        </QueryBoundary>
      </div>
    </section>
  );
}

function Choice({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly (readonly [string, string])[];
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        data-size="default"
        className={`${SELECT_TRIGGER_CLASS} w-full bg-background`}
      >
        {options.map(([optionValue, text]) => (
          <option key={optionValue} value={optionValue}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

function Row({ listing }: { listing: CurationOpportunityDto }) {
  const { t } = useTranslation(['admin', 'opportunities']);
  const { formatDate } = useFormat();
  return (
    <li>
      <Link
        to={`/admin/opportunities/${listing.id}`}
        className="flex min-h-11 items-center justify-between gap-3 px-4 py-3 hover:bg-accent"
      >
        <span className="flex min-w-0 flex-col gap-1">
          <span className="font-medium break-words">{listing.title}</span>
          <span className="text-sm text-muted-foreground">{listing.organizationName}</span>
          <span className="flex flex-wrap gap-1">
            <Badge variant="secondary">{t(`admin:curation.statuses.${listing.status}`)}</Badge>
            <Badge variant="outline">
              {t(`admin:curation.verifications.${listing.verificationStatus}`)}
            </Badge>
            {listing.hidden && (
              <Badge variant="outline">{t('admin:curation.toggles.hidden')}</Badge>
            )}
            {listing.reviewState === 'under_review' && (
              <Badge variant="outline">{t('opportunities:labels.underReview')}</Badge>
            )}
          </span>
          <span className="text-xs text-muted-foreground">
            {t('opportunities:labels.lastChecked', {
              date: formatDate(new Date(listing.lastCheckedAt)),
            })}
          </span>
        </span>
        <ChevronRightIcon className="size-5 shrink-0" aria-hidden />
      </Link>
    </li>
  );
}
