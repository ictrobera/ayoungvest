import { RUNTIME_LIMIT_GROUPS, type RuntimeLimit } from '@ayoungvest/shared';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { useRuntimeLimits } from '../api';
import { SettingsTabs } from '../components/SettingsTabs';

import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';

// Admin → Settings → Runtime limits (PP1.13-S05b; ADM-01; D-559 A-7, D-576 answer 5, D-584 answer
// 8): the values set when the platform is deployed, read-only, grouped. Each limit has a short
// description (a code the web app doesn't know shows as the code), its code and the phase that
// added it. A rate-limit policy is one row with a line per rule.

const SKELETON = 'list';
const MINUTE = 60;
const HOUR = 3_600;
const DAY = 86_400;

type Row = { code: string; source: string; values: string[] };

/** "1 hour", "15 minutes": the largest whole unit of a rate-limit window. */
function windowText(t: TFunction<'admin'>, seconds: number) {
  if (seconds % DAY === 0) return t('limits.units.days', { count: seconds / DAY });
  if (seconds % HOUR === 0) return t('limits.units.hours', { count: seconds / HOUR });
  if (seconds % MINUTE === 0) return t('limits.units.minutes', { count: seconds / MINUTE });
  return t('limits.units.seconds', { count: seconds });
}

function valueText(t: TFunction<'admin'>, limit: RuntimeLimit) {
  const { value, unit } = limit;
  if (unit === 'switch') return value ? t('limits.on') : t('limits.off');
  if (unit === 'requests') {
    return t(`limits.rate.${limit.per ?? 'ip'}`, {
      max: value,
      window: windowText(t, limit.windowSeconds ?? 0),
    });
  }
  if (unit === 'count') return String(value);
  return t(`limits.units.${unit}`, { count: Number(value) });
}

/** One row per code, in the API's order; a policy's rules become lines of the same row. */
function rowsOf(t: TFunction<'admin'>, limits: readonly RuntimeLimit[]) {
  const rows = new Map<string, Row>();
  for (const limit of limits) {
    const row = rows.get(limit.code) ?? { code: limit.code, source: limit.source, values: [] };
    row.values.push(valueText(t, limit));
    rows.set(limit.code, row);
  }
  return [...rows.values()];
}

export function RuntimeLimitsPage() {
  const { t, i18n } = useTranslation('admin');
  const query = useRuntimeLimits();
  const describe = (code: string) => {
    const key = `admin:limits.descriptions.${code}`;
    return i18n.exists(key) ? t(key) : code;
  };

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageMeta title={t('limits.title')} />
      <SettingsTabs />
      <h1 className="text-2xl font-semibold tracking-tight">{t('limits.title')}</h1>
      <p className="text-muted-foreground">{t('limits.intro')}</p>
      <QueryBoundary query={query} skeleton={SKELETON}>
        {(limits) => (
          <div className="flex flex-col gap-6">
            {RUNTIME_LIMIT_GROUPS.map((group) => {
              const rows = rowsOf(
                t,
                limits.filter((l) => l.group === group),
              );
              if (rows.length === 0) return null;
              return (
                <table key={group} className="w-full text-left text-sm">
                  <caption className="pb-2 text-left text-lg font-semibold">
                    {t(`limits.groups.${group}`)}
                  </caption>
                  <thead className="border-b text-muted-foreground">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-medium">
                        {t('limits.columns.limit')}
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        {t('limits.columns.value')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.code} className="border-b align-top last:border-0">
                        <th scope="row" className="py-2 pr-4 font-normal">
                          <span className="block">{describe(row.code)}</span>
                          <span className="block font-mono text-xs break-all text-muted-foreground">
                            {row.code}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {t('limits.since', { phase: row.source })}
                          </span>
                        </th>
                        <td className="py-2">
                          {/* A policy's rules differ in count, window or key, so each line is unique. */}
                          {row.values.map((value) => (
                            <span key={value} className="block not-first:mt-1">
                              {value}
                            </span>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              );
            })}
          </div>
        )}
      </QueryBoundary>
    </section>
  );
}
