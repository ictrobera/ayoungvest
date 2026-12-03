import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { ModerationTabs } from '../components/ModerationTabs';

import { useModerationMetrics } from '@/features/admin/metrics/api';
import { MetricsBoard } from '@/features/admin/metrics/components/MetricsBoard';
import { RangeControls } from '@/features/admin/metrics/components/RangeControls';
import { StatTile } from '@/features/admin/metrics/components/StatTile';
import { breakdownOf, readView, writeView, type MetricsView } from '@/features/admin/metrics/range';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';

// Moderation → Metrics (PP1.13-S04b; ADM-02; D-572, D-578 answer 5): reports opened and closed and
// actions by type in the viewer's queues (moderators the moderation queue, admins every queue),
// the median time to resolution with its case count, and urgent cases past their target now.

const SKELETON = 'list';
const ADMIN = 'admin';
const NO_VALUE = '—';

export function ModerationMetricsPage() {
  const { t } = useTranslation('admin');
  const { formatNumber } = useFormat();
  const [params, setParams] = useSearchParams();
  const [today] = useState(() => new Date());
  const view = readView(params, today);
  const query = useModerationMetrics({
    from: view.from,
    to: view.to,
    granularity: view.granularity,
    breakdown: breakdownOf(view),
  });
  const update = (change: Partial<MetricsView>) =>
    setParams(writeView({ ...view, ...change }), { replace: true });

  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <PageMeta title={t('metrics.moderation.title')} />
      <ModerationTabs />
      <h1 className="text-2xl font-semibold tracking-tight">{t('metrics.moderation.title')}</h1>
      <RangeControls
        view={view}
        weeksOnly={query.data?.granularity === 'week' && view.granularity === 'day'}
        onChange={update}
      />
      <QueryBoundary query={query} skeleton={SKELETON}>
        {(data) => (
          <>
            <p className="text-muted-foreground">
              {data.queues.includes(ADMIN)
                ? t('metrics.moderation.allQueues')
                : t('metrics.moderation.ownQueue')}
            </p>
            <MetricsBoard
              data={data}
              view={view}
              faded={query.isPlaceholderData}
              onChange={update}
              extraTiles={
                <>
                  <StatTile
                    label={t('metrics.moderation.median')}
                    value={
                      data.resolution.medianHours === null
                        ? NO_VALUE
                        : t('metrics.moderation.hours', {
                            count: data.resolution.medianHours,
                            hours: formatNumber(data.resolution.medianHours),
                          })
                    }
                    note={t('metrics.moderation.cases', { count: data.resolution.cases })}
                  />
                  <StatTile
                    label={t('metrics.moderation.overdue')}
                    value={formatNumber(data.overdueUrgentCases)}
                    note={t('metrics.moderation.now')}
                  />
                </>
              }
            />
          </>
        )}
      </QueryBoundary>
    </section>
  );
}
