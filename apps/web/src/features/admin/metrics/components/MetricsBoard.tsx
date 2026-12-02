import type { AdminMetricsResponse } from '@ayoungvest/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { METRIC_BREAKDOWNS, breakdownOf, type MetricsView } from '../range';

import { BreakdownTable } from './BreakdownTable';
import { LineChart } from './LineChart';
import { StatTile } from './StatTile';

import { ToggleChip } from '@/shared/components/TagPicker';
import { cn } from '@/shared/lib/cn';
import { useFormat } from '@/shared/lib/useFormat';

// The metrics of one answer (PP1.13-S04a, S04b): the zone line, a tile per metric, the selected
// metric's chart and, where it allows one, its breakdown. Used by Admin → Metrics and by the
// moderators' Metrics tab.

/** Weekly and monthly active members: the total is the value on the range's last day (D-570). */
const LAST_DAY = new Set(['wau', 'mau']);
const NONE = 'none';

/** "East Africa Time", in the page's language; the zone ID if the browser can't name it. */
function zoneName(tz: string, locale: string): string {
  try {
    const parts = new Intl.DateTimeFormat(locale, { timeZone: tz, timeZoneName: 'long' });
    return parts.formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? tz;
  } catch {
    return tz;
  }
}

export function MetricsBoard({
  data,
  view,
  faded,
  onChange,
  actions,
  extraTiles,
}: {
  data: AdminMetricsResponse;
  view: MetricsView;
  /** A new range is loading: the old numbers stay, faded. */
  faded: boolean;
  onChange: (change: Partial<Pick<MetricsView, 'metric' | 'breakdown'>>) => void;
  /** Beside the zone line (the CSV download). */
  actions?: ReactNode;
  /** Tiles after the metrics' own (moderation: median time, overdue cases). */
  extraTiles?: ReactNode;
}) {
  const { t, i18n } = useTranslation('admin');
  const { formatNumber } = useFormat();
  const selected = data.metrics.find((m) => m.key === view.metric) ?? data.metrics[0];
  const options = selected ? (METRIC_BREAKDOWNS[selected.key] ?? []) : [];
  const breakdown = selected ? breakdownOf({ ...view, metric: selected.key }) : NONE;

  return (
    <div className={cn('flex flex-col gap-4', faded && 'opacity-60')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {t('metrics.zone', {
            zone: zoneName(data.reportingTz, i18n.language),
            offset: data.utcOffset,
          })}
        </p>
        {actions}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {data.metrics.map((m) => (
          <StatTile
            key={m.key}
            label={t(`metrics.names.${m.key}`)}
            value={formatNumber(m.total)}
            note={LAST_DAY.has(m.key) ? t('metrics.lastDay') : undefined}
            selected={m.key === selected?.key}
            onSelect={() => onChange({ metric: m.key })}
          />
        ))}
        {extraTiles}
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
      {selected && options.length > 0 && (
        <div className="flex flex-col gap-3">
          <div
            role="group"
            aria-label={t('metrics.breakdown.label')}
            className="flex flex-wrap gap-2"
          >
            {[NONE, ...options].map((b) => (
              <ToggleChip
                key={b}
                pressed={breakdown === b}
                onToggle={() => onChange({ breakdown: b as MetricsView['breakdown'] })}
              >
                {t(`metrics.breakdown.${b}`)}
              </ToggleChip>
            ))}
          </div>
          {breakdown !== NONE &&
            (selected.breakdown?.length ? (
              <BreakdownTable
                metric={selected.key}
                breakdown={breakdown}
                rows={selected.breakdown}
              />
            ) : (
              <p className="text-sm text-muted-foreground">{t('metrics.breakdown.empty')}</p>
            ))}
        </div>
      )}
    </div>
  );
}
