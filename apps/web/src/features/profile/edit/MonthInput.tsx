import { ETHIOPIAN_MONTH_KEYS } from '@ayoungvest/shared/dates';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/cn';
import { monthParts, storedMonth } from '@/shared/lib/format';
import { useFormat } from '@/shared/lib/useFormat';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';

// A month and a year in the member's calendar (PP1.3-S14, A-10, D-271). The value is the stored
// `YYYY-MM`: null when both parts are empty, "" while only one is filled (the schema then asks for
// both). The Ethiopian list has the twelve 30-day months; Pagume is left out.

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

export function MonthInput({
  id,
  legend,
  value,
  onChange,
  error,
}: {
  id: string;
  legend: string;
  value: string | null;
  onChange: (value: string | null) => void;
  error?: string | undefined;
}) {
  const { t, i18n } = useTranslation(['profile', 'common']);
  const { calendar } = useFormat();
  const initial = monthParts(value, calendar);
  const [month, setMonth] = useState(initial ? String(initial.month) : '');
  const [year, setYear] = useState(initial ? String(initial.year) : '');
  const names = useMemo(() => {
    const gregorian = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
      month: 'long',
      timeZone: 'UTC',
    });
    return MONTHS.map((m) =>
      calendar === 'ethiopian'
        ? t(ETHIOPIAN_MONTH_KEYS[m - 1]!)
        : gregorian.format(new Date(Date.UTC(2000, m - 1, 15))),
    );
  }, [calendar, i18n.resolvedLanguage, t]);

  const update = (nextMonth: string, nextYear: string) => {
    setMonth(nextMonth);
    setYear(nextYear);
    if (!nextMonth && !nextYear) return onChange(null);
    const complete = nextMonth && /^\d{4}$/.test(nextYear);
    onChange(complete ? storedMonth(Number(nextYear), Number(nextMonth), calendar) : '');
  };
  const described = error ? `${id}-error` : undefined;

  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="flex gap-3">
        <div className="flex flex-1 flex-col gap-1">
          <Label htmlFor={`${id}-month`} className="text-xs text-muted-foreground">
            {t('profile:entry.month')}
          </Label>
          <select
            id={`${id}-month`}
            value={month}
            aria-invalid={error ? true : undefined}
            aria-describedby={described}
            onChange={(event) => update(event.target.value, year)}
            data-size="default"
            className={cn(SELECT_TRIGGER_CLASS, 'w-full bg-background')}
          >
            <option value="">{t('profile:picker.country.none')}</option>
            {MONTHS.map((m) => (
              <option key={m} value={m}>
                {names[m - 1]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex w-28 flex-col gap-1">
          <Label htmlFor={`${id}-year`} className="text-xs text-muted-foreground">
            {t('profile:entry.year')}
          </Label>
          <Input
            id={`${id}-year`}
            inputMode="numeric"
            maxLength={4}
            value={year}
            aria-invalid={error ? true : undefined}
            aria-describedby={described}
            onChange={(event) => update(month, event.target.value.replace(/\D/g, ''))}
          />
        </div>
      </div>
      {error && (
        <p id={described} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
