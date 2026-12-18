import { COUNTRIES, FIRST_COUNTRY } from '@ayoungvest/shared/vocab';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useDisplayNames } from '@/shared/hooks/useDisplayNames';
import { cn } from '@/shared/lib/cn';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';

/**
 * Country select (PP1.3-S08, D-260): a native select, so it is fast with 249 countries and works
 * with every keyboard, screen reader and phone. Ethiopia first, then by name in the interface
 * language. Label it with a <label htmlFor={id}>.
 */
export function CountrySelect({
  id,
  value,
  onChange,
  className,
}: {
  id: string;
  value: string | null;
  onChange: (code: string | null) => void;
  className?: string;
}) {
  const { t } = useTranslation(['profile']);
  const names = useDisplayNames();
  const options = useMemo(() => {
    const rest = COUNTRIES.filter((code) => code !== FIRST_COUNTRY)
      .map((code) => ({ code, name: names.country(code) }))
      .sort((a, b) => a.name.localeCompare(b.name, names.locale));
    return [{ code: FIRST_COUNTRY, name: names.country(FIRST_COUNTRY) }, ...rest];
  }, [names]);
  return (
    <select
      id={id}
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value || null)}
      data-size="default"
      className={cn(SELECT_TRIGGER_CLASS, 'w-full bg-background', className)}
    >
      <option value="">{t('profile:picker.country.none')}</option>
      {options.map(({ code, name }) => (
        <option key={code} value={code}>
          {name}
        </option>
      ))}
    </select>
  );
}
