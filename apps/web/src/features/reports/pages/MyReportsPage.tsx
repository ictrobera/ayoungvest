import { FlagIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useMyReports } from '../hooks';

import { ShowMore } from '@/features/network/components/ShowMore';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';

// Settings → My reports (PP1.11-S07a; D-469, D-473): what I reported in the last 90 days, the
// reason I chose, "Open" or "Reviewed", and a link while I can still see the item. Never the
// outcome beyond the generic notice, nor who else reported.

export function MyReportsPage() {
  const { t } = useTranslation(['moderation', 'common']);
  const { formatDate } = useFormat();
  const query = useMyReports();

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-4 py-6">
      <PageMeta title={t('moderation:myReports.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('moderation:myReports.title')}</h1>
      <p className="text-muted-foreground">{t('moderation:myReports.intro')}</p>
      <QueryBoundary
        query={query}
        isEmpty={(data) => data.pages.every((p) => p.data.length === 0)}
        empty={{
          icon: FlagIcon,
          title: t('moderation:myReports.emptyTitle'),
          description: t('moderation:myReports.emptyText'),
        }}
      >
        {(data) => (
          <>
            <ul className="flex flex-col divide-y rounded-md border">
              {data.pages
                .flatMap((p) => p.data)
                .map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium">
                        {t(`moderation:itemTypes.${r.targetType}`)}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {t(`moderation:reasons.${r.reason}.label`)} ·{' '}
                        <time dateTime={r.createdAt}>{formatDate(new Date(r.createdAt))}</time>
                      </span>
                    </span>
                    <Badge variant={r.status === 'open' ? 'outline' : 'secondary'}>
                      {t(`moderation:myReports.status.${r.status}`)}
                    </Badge>
                    {r.href && (
                      <Link to={r.href} className="inline-flex min-h-11 items-center underline">
                        {t('moderation:myReports.view')}
                      </Link>
                    )}
                  </li>
                ))}
            </ul>
            <ShowMore query={query} />
          </>
        )}
      </QueryBoundary>
    </section>
  );
}
