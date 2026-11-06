import { CheckIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/cn';

// Profile pickers (PP1.3-S08, D-260). Every option of a short list is a toggle chip: nothing is
// hidden in a menu, it works by touch, and by keyboard (Tab, then Space or Enter). Screen readers
// hear each chip as a pressed or not-pressed button inside a labelled group.

/** One chip that is either on or off (`aria-pressed`). 44 px tall like every control (D-222). */
export function ToggleChip({
  pressed,
  disabled,
  onToggle,
  children,
}: {
  pressed: boolean;
  disabled?: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm transition-colors',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        'disabled:cursor-not-allowed disabled:opacity-50',
        pressed ? 'border-primary bg-accent font-medium' : 'border-input hover:bg-accent',
      )}
    >
      {pressed && <CheckIcon className="size-4 text-primary" aria-hidden />}
      {children}
    </button>
  );
}

/**
 * Pick codes from a vocabulary (roles, sectors, looking for, can help with). At the cap the other
 * chips are disabled and the limit is announced. React Hook Form: pass `value` and `onChange`.
 */
export function TagPicker({
  legend,
  options,
  label,
  value,
  onChange,
  max,
}: {
  legend: string;
  options: readonly string[];
  label: (code: string) => string;
  value: readonly string[];
  onChange: (codes: string[]) => void;
  max: number;
}) {
  const { t } = useTranslation(['profile']);
  const full = value.length >= max;
  const toggle = (code: string) =>
    onChange(value.includes(code) ? value.filter((c) => c !== code) : [...value, code]);
  return (
    <fieldset>
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((code) => {
          const pressed = value.includes(code);
          return (
            <ToggleChip
              key={code}
              pressed={pressed}
              disabled={!pressed && full}
              onToggle={() => toggle(code)}
            >
              {label(code)}
            </ToggleChip>
          );
        })}
      </div>
      <p role="status" className="mt-2 text-sm text-muted-foreground empty:hidden">
        {full ? t('profile:picker.capReached', { count: max }) : null}
      </p>
    </fieldset>
  );
}
