import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ToggleChip } from '@/shared/components/TagPicker';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

// A suspension's length (PP1.11-S08c, S09b; D-503): 1, 3, 7, 30 or 90 days, or another date that
// ends at the same time of day; never past the 365-day setting (the server checks it too).

const PRESETS = [1, 3, 7, 30, 90] as const;
const OTHER = 'other';
const DAY_MS = 86_400_000;
const MAX_DAYS = 365;
const DATE_ID = 'suspension-date';
const isoDay = (date: Date) => date.toISOString().slice(0, 10);

export function useSuspension() {
  const { t } = useTranslation('admin');
  const [days, setDays] = useState<number | typeof OTHER>(7);
  const [date, setDate] = useState('');
  const [today] = useState(() => Date.now()); // the date field's range
  const until = (): Date | null => {
    if (days !== OTHER) return new Date(Date.now() + days * DAY_MS);
    if (!date) return null;
    const now = new Date();
    const end = new Date(`${date}T00:00:00`);
    end.setHours(now.getHours(), now.getMinutes(), 0, 0); // the same time of day
    return end;
  };
  return {
    ready: days !== OTHER || date !== '',
    until,
    field: (
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('admin:moderation.form.until')}</legend>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((d) => (
            <ToggleChip key={d} pressed={days === d} onToggle={() => setDays(d)}>
              {t('admin:moderation.form.days', { count: d })}
            </ToggleChip>
          ))}
          <ToggleChip pressed={days === OTHER} onToggle={() => setDays(OTHER)}>
            {t('admin:moderation.form.otherDate')}
          </ToggleChip>
        </div>
        {days === OTHER && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={DATE_ID}>{t('admin:moderation.form.endDate')}</Label>
            <Input
              id={DATE_ID}
              type="date"
              min={isoDay(new Date(today + DAY_MS))}
              max={isoDay(new Date(today + MAX_DAYS * DAY_MS))}
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className="w-auto"
            />
          </div>
        )}
      </fieldset>
    ),
  };
}
