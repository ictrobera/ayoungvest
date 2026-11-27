import { useTranslation } from 'react-i18next';

import { ToggleChip } from '@/shared/components/TagPicker';

// Open or closed cases (PP1.11-S08a, D-480).

const VALUES = ['open', 'resolved'] as const;

export function StatusSwitch({
  value,
  onChange,
}: {
  value: 'open' | 'resolved';
  onChange: (value: 'open' | 'resolved') => void;
}) {
  const { t } = useTranslation('admin');
  return (
    <div role="group" aria-label={t('admin:moderation.statusLabel')} className="flex gap-2">
      {VALUES.map((v) => (
        <ToggleChip key={v} pressed={value === v} onToggle={() => onChange(v)}>
          {t(`admin:moderation.statuses.${v}`)}
        </ToggleChip>
      ))}
    </div>
  );
}
