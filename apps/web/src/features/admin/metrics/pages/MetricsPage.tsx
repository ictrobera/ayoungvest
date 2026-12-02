import { DownloadIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { metricsCsvUrl, useMetrics } from '../api';
import { MetricsBoard } from '../components/MetricsBoard';
import { RangeControls } from '../components/RangeControls';
import { breakdownOf, readView, writeView, type MetricsView } from '../range';

import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';

// Admin → Metrics (PP1.13-S04a, S04b; ADM-02; D-559, D-578): a tile per metric with its range
// total, the selected metric's chart and breakdown, and the CSV of what is shown. Range, grouping,
// metric and breakdown live in the URL. Aggregates only.

const SKELETON = 'list';

export function MetricsPage() {
  const { t } = useTranslation('admin');
  const [params, setParams] = useSearchParams();
  const [today] = useState(() => new Date());
  const view = readView(params, today);
  const range = {
    from: view.from,
    to: view.to,
    granularity: view.granularity,
    breakdown: breakdownOf(view),
  };
  const query = useMetrics(range);
  const update = (change: Partial<MetricsView>) =>
    setParams(writeView({ ...view, ...change }), { replace: true });

  return (
    <section className="flex flex-col gap-4">
      <PageMeta title={t('metrics.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('metrics.title')}</h1>
      <p className="text-muted-foreground">{t('metrics.intro')}</p>
      <RangeControls
        view={view}
        weeksOnly={query.data?.granularity === 'week' && view.granularity === 'day'}
        onChange={update}
      />
      <QueryBoundary query={query} skeleton={SKELETON}>
        {(data) => (
          <MetricsBoard
            data={data}
            view={view}
            faded={query.isPlaceholderData}
            onChange={update}
            actions={
              <a
                href={metricsCsvUrl(range)}
                download
                className="inline-flex min-h-11 items-center gap-2 rounded-md border px-4 text-sm font-medium hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <DownloadIcon className="size-4" aria-hidden />
                {t('metrics.download')}
              </a>
            }
          />
        )}
      </QueryBoundary>
    </section>
  );
}
