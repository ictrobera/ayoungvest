import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/cn';
import { SELECT_TRIGGER_CLASS } from '@/shared/ui/select-trigger-class';

// A native select of one project vocabulary (PP1.6-S09): type, stage or main sector, in list
// order, with a "Choose…" first option. Native, like the country select (D-260), so it works with
// every keyboard, screen reader and phone. Label it with a <label htmlFor={id}>.

export type ProjectVocab = 'projectTypes' | 'projectStages' | 'sectors';

export function VocabSelect({
  id,
  vocab,
  options,
  value,
  onChange,
  describedBy,
  invalid,
}: {
  id: string;
  vocab: ProjectVocab;
  options: readonly string[];
  value: string;
  onChange: (code: string) => void;
  describedBy?: string | undefined;
  invalid?: boolean;
}) {
  const { t } = useTranslation(['projects', 'vocab']);
  return (
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      data-size="default"
      className={cn(SELECT_TRIGGER_CLASS, 'w-full bg-background')}
    >
      <option value="">{t(`projects:form.choose.${vocab}`)}</option>
      {options.map((code) => (
        <option key={code} value={code}>
          {t(`vocab:${vocab}.${code}`)}
        </option>
      ))}
    </select>
  );
}
