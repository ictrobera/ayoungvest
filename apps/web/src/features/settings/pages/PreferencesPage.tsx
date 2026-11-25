import type { SessionUser } from '@ayoungvest/shared';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { useChooseTheme, useSaveSettings } from '../preferences';

import { useSession } from '@/features/auth/useSession';
import { IncludeUnverifiedToggle } from '@/features/opportunities/components/IncludeUnverifiedToggle';
import { PageMeta } from '@/shared/components/PageMeta';
import { useTheme, type Theme } from '@/shared/theme/ThemeProvider';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';

// Preferences (PP1.3-S12, L10N-01, UI-04, D-h): interface language, calendar and theme, saved on
// the server for the signed-in member. Each change applies and saves at once (no Save button).
// PP1.10-S07b: "Include unverified" for the Opportunity Hub suggestions, as on the Hub (D-422).

type Calendar = SessionUser['calendar'];
const CALENDARS: readonly Calendar[] = ['gregorian', 'ethiopian'];
const DEFAULT_CALENDAR: Calendar = 'gregorian';
const THEMES: readonly Theme[] = ['light', 'dark', 'system'];

function Choice<T extends string>(props: {
  legend: string;
  options: readonly T[];
  value: T;
  label: (option: T) => string;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <fieldset className="flex flex-col gap-3">
      <legend id={id} className="mb-3 font-medium">
        {props.legend}
      </legend>
      <RadioGroup
        aria-labelledby={id}
        value={props.value}
        onValueChange={(value) => props.onChange(value as T)}
      >
        {props.options.map((option) => (
          <div key={option} className="flex min-h-11 items-center gap-3">
            <RadioGroupItem id={`${id}-${option}`} value={option} />
            <Label htmlFor={`${id}-${option}`}>{props.label(option)}</Label>
          </div>
        ))}
      </RadioGroup>
    </fieldset>
  );
}

export function PreferencesPage() {
  const { t } = useTranslation(['common']);
  const user = useSession().data?.user;
  const save = useSaveSettings();
  const { theme } = useTheme();
  const chooseTheme = useChooseTheme();
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-8 py-6">
      <PageMeta title={t('common:settings.preferencesSection')} />
      <h1 className="text-2xl font-semibold tracking-tight">
        {t('common:settings.preferencesSection')}
      </h1>
      <LanguageSwitcher />
      <Choice
        legend={t('common:settings.calendar')}
        options={CALENDARS}
        value={user?.calendar ?? DEFAULT_CALENDAR}
        label={(calendar) => t(`common:dates.calendar.${calendar}`)}
        onChange={(calendar) => save.mutate({ calendar })}
      />
      <Choice
        legend={t('common:theme.label')}
        options={THEMES}
        value={theme}
        label={(option) => t(`common:theme.${option}`)}
        onChange={chooseTheme}
      />
      <IncludeUnverifiedToggle />
    </section>
  );
}
