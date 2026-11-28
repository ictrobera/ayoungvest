import type { SearchAbusePageDto } from '@ayoungvest/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ShieldCheckIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { InForce } from './InForce';
import { IpBlockDialog } from './IpBlockDialog';

import { SearchRestrictionDialog } from '@/features/admin/moderation/components/SearchRestrictionDialog';
import { ShowMore } from '@/features/network/components/ShowMore';
import { apiFetch } from '@/shared/api/client';
import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';

// Admin "Search abuse" (PP1.9-S11, D-e, D-i, D-398): who reached a search limit, newest first,
// one row per account (or hashed IP) and hour, 50 at a time. Accounts link to their admin page;
// visitors show only a short code from the IP hash (raw IPs are never stored). PP1.11-S09c (D-509):
// "In force" on top, "Block IP" on visitor rows and "Restrict search" on account rows; report-abuse
// entries (S03b) have their own label.

const TIERS = new Set(['searchVisitor', 'searchNewAccount', 'searchMember', 'report_abuse']);
type Acting = { ipHash: string } | { userId: string } | null;
const userPath = (id: string) => `/admin/users/${encodeURIComponent(id)}`;

export function SearchAbusePage() {
  const { t } = useTranslation(['admin']);
  const { formatDate, formatTime, formatNumber } = useFormat();
  const [acting, setActing] = useState<Acting>(null);
  const when = (iso: string) => {
    const date = new Date(iso);
    return `${formatDate(date)} ${formatTime(date)}`;
  };
  const query = useInfiniteQuery({
    queryKey: keys.admin.searchAbuse(),
    queryFn: ({ pageParam }) =>
      apiFetch<SearchAbusePageDto>(
        `/admin/search-abuse${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`,
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageMeta title={t('admin:searchAbuse.title')} />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t('admin:searchAbuse.title')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('admin:searchAbuse.intro')}</p>
      </div>
      <InForce />
      <QueryBoundary
        query={query}
        isEmpty={(data) => data.pages.every((p) => p.data.length === 0)}
        empty={{ icon: ShieldCheckIcon, title: t('admin:searchAbuse.empty') }}
      >
        {(data) => (
          <div className="flex flex-col gap-3">
            <ul className="flex flex-col gap-2">
              {data.pages.flatMap((p) =>
                p.data.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border p-3"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      {row.userId ? (
                        <Link
                          to={userPath(row.userId)}
                          className="font-medium break-words hover:underline"
                        >
                          {row.displayName ?? row.userId}
                        </Link>
                      ) : (
                        <span className="font-medium">
                          {t('admin:searchAbuse.visitor', {
                            code: (row.ipHash ?? '').slice(0, 8),
                          })}
                        </span>
                      )}
                      <p className="text-sm text-muted-foreground">
                        {t('admin:searchAbuse.hour', { time: when(row.windowStart) })} ·{' '}
                        {t('admin:searchAbuse.lastHit', { time: when(row.lastHitAt) })}
                      </p>
                    </div>
                    {TIERS.has(row.tier) && (
                      <Badge variant="outline">{t(`admin:searchAbuse.tiers.${row.tier}`)}</Badge>
                    )}
                    <span className="text-sm font-medium">
                      {t('admin:searchAbuse.hits', {
                        count: row.hits,
                        formattedCount: formatNumber(row.hits),
                      })}
                    </span>
                    {(row.userId ?? row.ipHash) && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          setActing(row.userId ? { userId: row.userId } : { ipHash: row.ipHash! })
                        }
                      >
                        {t(
                          row.userId
                            ? 'admin:moderation.user.restrictSearch'
                            : 'admin:searchAbuse.blockIp',
                        )}
                      </Button>
                    )}
                  </li>
                )),
              )}
            </ul>
            <ShowMore query={query} />
          </div>
        )}
      </QueryBoundary>
      {acting && 'ipHash' in acting && (
        <IpBlockDialog ipHash={acting.ipHash} onClose={() => setActing(null)} />
      )}
      {acting && 'userId' in acting && (
        <SearchRestrictionDialog
          userId={acting.userId}
          restricted={false}
          onClose={() => setActing(null)}
        />
      )}
    </section>
  );
}
