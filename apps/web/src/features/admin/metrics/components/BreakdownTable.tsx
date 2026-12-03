import type { MetricValue } from '@ayoungvest/shared';
import { useTranslation } from 'react-i18next';

import type { Breakdown } from '../range';

import { useDisplayNames } from '@/shared/hooks/useDisplayNames';
import { useFormat } from '@/shared/lib/useFormat';

// A metric's range totals by sector, country, action or type (PP1.13-S04b; D-559 A-4, D-578
// answer 6): largest first, "<5" for small cells, "Not set" last. Per-day values are in the CSV.

const NOT_SET = 'not_set';
const SMALL = '<5';
const ROW = 'border-b last:border-0';

export type BreakdownRow = { value: string; total: MetricValue };

/** Numbers first, largest first; then "<5"; "Not set" last. */
export function sortRows(rows: readonly BreakdownRow[]): BreakdownRow[] {
  const rank = (r: BreakdownRow) =>
    r.value === NOT_SET ? -2 : r.total === SMALL ? -1 : (r.total as number);
  return [...rows].sort((a, b) => rank(b) - rank(a) || a.value.localeCompare(b.value));
}

export function BreakdownTable({
  metric,
  breakdown,
  rows,
}: {
  metric: string;
  breakdown: Exclude<Breakdown, 'none'>;
  rows: readonly BreakdownRow[];
}) {
  const { t } = useTranslation(['admin', 'vocab', 'moderation', 'privacy']);
  const { formatNumber } = useFormat();
  const names = useDisplayNames();
  const label = (value: string) => {
    if (value === NOT_SET) return t('admin:metrics.values.notSet');
    if (breakdown === 'sector') return t(`vocab:sectors.${value}`);
    if (breakdown === 'country') return names.country(value);
    if (breakdown === 'action') return t(`admin:metrics.values.actions.${value}`);
    if (metric === 'moderation_actions') return t(`moderation:actions.${value}`);
    if (metric === 'account_deletions') return t(`admin:metrics.values.deletions.${value}`);
    return t(`privacy:requests.types.${value}`);
  };
  const title = t(`admin:metrics.breakdown.${breakdown}`);

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <caption className="sr-only">
            {t('admin:metrics.breakdown.caption', {
              metric: t(`admin:metrics.names.${metric}`),
              breakdown: title,
            })}
          </caption>
          <thead>
            <tr className="border-b text-left">
              <th scope="col" className="px-3 py-2 font-medium">
                {title}
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                {t('admin:metrics.chart.count')}
              </th>
            </tr>
          </thead>
          <tbody>
            {sortRows(rows).map((r) => (
              <tr key={r.value} className={ROW}>
                <th scope="row" className="px-3 py-2 text-left font-normal">
                  {label(r.value)}
                </th>
                <td className="px-3 py-2 text-right tabular-nums">
                  {r.total === SMALL ? SMALL : formatNumber(r.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted-foreground">{t('admin:metrics.breakdown.small')}</p>
      {breakdown === 'sector' && metric !== 'projects_published' && (
        <p className="text-sm text-muted-foreground">{t('admin:metrics.breakdown.sectors')}</p>
      )}
    </div>
  );
}
