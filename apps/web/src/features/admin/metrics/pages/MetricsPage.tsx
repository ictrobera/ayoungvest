import type { AdminMetricsResponse } from '@ayoungvest/shared';
import { DownloadIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { metricsCsvUrl, useMetrics } from '../api';
import { LineChart } from '../components/LineChart';
import { RangeControls } from '../components/RangeControls';
import { StatTile } from '../components/StatTile';
import { readView, writeView, type MetricsView } from '../range';

import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { cn } from '@/shared/lib/cn';
import { useFormat } from '@/shared/lib/useFormat';

// Admin → Metrics (PP1.13-S04a; ADM-02; D-559, D-577): a tile per metric with its range total and
// the chart of the selected one. Range, grouping and the selected metric live in the URL; a new
// range keeps the old numbers on screen, faded, until it arrives. Aggregates only.

/** Weekly and monthly active members: the total is the value on the range's last day (D-570). */
const LAST_DAY = new Set(['wau', 'mau']);
const SKELETON = 'list';

/** "East Africa Time", in the page's language; the zone ID if the browser can't name it. */
function zoneName(tz: string, locale: string): string {
  try {
    const parts = new Intl.DateTimeFormat(locale, { timeZone: tz, timeZoneName: 'long' });
    return parts.formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? tz;
  } catch {
    return tz;
  }
}

export function MetricsPage() {
  const { t, i18n } = useTranslation('admin');
  const { formatNumber } = useFormat();
  const [params, setParams] = useSearchParams();
  const [today] = useState(() => new Date());
  const view = readView(params, today);
  const range = { from: view.from, to: view.to, granularity: view.granularity };
  const query = useMetrics(range);
  const update = (change: Partial<MetricsView>) =>
    setParams(writeView({ ...view, ...change }), { replace: true });

  const content = (data: AdminMetricsResponse) => {
    const selected = data.metrics.find((m) => m.key === view.metric) ?? data.metrics[0];
    return (
      <div className={cn('flex flex-col gap-4', query.isPlaceholderData && 'opacity-60')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            {t('metrics.zone', {
              zone: zoneName(data.reportingTz, i18n.language),
              offset: data.utcOffset,
            })}
          </p>
          <a
            href={metricsCsvUrl(range)}
            download
            className="inline-flex min-h-11 items-center gap-2 rounded-md border px-4 text-sm font-medium hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <DownloadIcon className="size-4" aria-hidden />
            {t('metrics.download')}
          </a>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {data.metrics.map((m) => (
            <StatTile
              key={m.key}
              label={t(`metrics.names.${m.key}`)}
              value={formatNumber(m.total)}
              note={LAST_DAY.has(m.key) ? t('metrics.lastDay') : undefined}
              selected={m.key === selected?.key}
              onSelect={() => update({ metric: m.key })}
            />
          ))}
        </div>
        {selected && (
          <LineChart
            key={`${selected.key}-${data.granularity}`}
            title={t(`metrics.names.${selected.key}`)}
            granularity={data.granularity}
            points={selected.series.map((p) => ({
              ...p,
              value: typeof p.value === 'number' ? p.value : 0, // never "<5" outside breakdowns
            }))}
          />
        )}
      </div>
    );
  };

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
        {content}
      </QueryBoundary>
    </section>
  );
}
