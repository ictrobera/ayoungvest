import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PRESETS, validCustom, type MetricsView, type Preset } from '../range';

import { ToggleChip } from '@/shared/components/TagPicker';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

// The Metrics page's filters (PP1.13-S04a; D-577): one row above everything they scope. Presets
// first, then custom dates (checked before they apply), then day or week.

type Change = Partial<Pick<MetricsView, 'range' | 'from' | 'to' | 'granularity'>>;
const GRANULARITIES = ['day', 'week'] as const;
const ERROR_ID = 'metrics-range-error';

export function RangeControls({
  view,
  weeksOnly,
  onChange,
}: {
  view: MetricsView;
  /** The API switched to weeks (over 120 days). */
  weeksOnly: boolean;
  onChange: (change: Change) => void;
}) {
  const { t } = useTranslation('admin');
  const [from, setFrom] = useState(view.from);
  const [to, setTo] = useState(view.to);
  const valid = validCustom(from, to);
  const setDates = (nextFrom: string, nextTo: string) => {
    setFrom(nextFrom);
    setTo(nextTo);
    if (validCustom(nextFrom, nextTo)) onChange({ range: 'custom', from: nextFrom, to: nextTo });
  };

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={t('metrics.range.label')} className="flex flex-wrap gap-2">
        {(Object.keys(PRESETS) as Preset[]).map((preset) => (
          <ToggleChip
            key={preset}
            pressed={view.range === preset}
            onToggle={() => onChange({ range: preset })}
          >
            {t(`metrics.range.${preset}`)}
          </ToggleChip>
        ))}
        <ToggleChip pressed={view.range === 'custom'} onToggle={() => setDates(view.from, view.to)}>
          {t('metrics.range.custom')}
        </ToggleChip>
      </div>
      {view.range === 'custom' ? (
        <div className="flex flex-wrap items-end gap-3">
          {dateFields(from, to, setDates).map(([name, value, set]) => (
            <div key={name} className="flex flex-col gap-1">
              <Label htmlFor={`metrics-${name}`}>{t(`metrics.range.${name}`)}</Label>
              <Input
                id={`metrics-${name}`}
                type="date"
                value={value}
                aria-invalid={!valid}
                aria-describedby={valid ? undefined : ERROR_ID}
                onChange={(e) => set(e.target.value)}
                className="w-44"
              />
            </div>
          ))}
          {!valid && (
            <p id={ERROR_ID} className="text-sm text-destructive">
              {t('metrics.range.tooLong')}
            </p>
          )}
        </div>
      ) : null}
      <div role="group" aria-label={t('metrics.granularity.label')} className="flex gap-2">
        {GRANULARITIES.map((g) => (
          <ToggleChip
            key={g}
            pressed={view.granularity === g || (g === 'week' && weeksOnly)}
            disabled={g === 'day' && weeksOnly}
            onToggle={() => onChange({ granularity: g })}
          >
            {t(`metrics.granularity.${g}`)}
          </ToggleChip>
        ))}
      </div>
      {weeksOnly && (
        <p className="text-sm text-muted-foreground">{t('metrics.granularity.weeksOnly')}</p>
      )}
    </div>
  );
}

/** The two date fields: name, value and setter. */
const dateFields = (from: string, to: string, setDates: (f: string, t: string) => void) =>
  [
    ['from', from, (v: string) => setDates(v, to)],
    ['to', to, (v: string) => setDates(from, v)],
  ] as const;
