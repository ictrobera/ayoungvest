import { ENTRY_TYPES, type EntryType } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { createEntry, updateEntry } from '../api';
import { useEntryMutation } from '../hooks';

import { emptyDraft, ENTRY_FIELDS, toBody, type Entry, type FieldSpec } from './entry-fields';
import { useFieldMessage } from './field-message';
import { MonthInput } from './MonthInput';

import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { CountrySelect } from '@/shared/components/CountrySelect';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// Add or edit one entry in a dialog (PP1.3-S14, PRF-02): checked with the shared schema first,
// then by the server; errors show at their field and the values stay. Escape or Cancel closes it,
// and focus goes back to the button that opened it (Radix).

const p = limits.profile;
type Values = Record<string, unknown>;

export function EntryForm({
  type,
  entry,
  title,
  onClose,
}: {
  type: EntryType;
  /** Missing when adding. */
  entry?: Entry | undefined;
  title: string;
  onClose: () => void;
}) {
  const { t } = useTranslation(['profile', 'common']);
  const message = useFieldMessage();
  const [draft, setDraft] = useState<Values>(() => (entry ? { ...entry } : emptyDraft(type)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const save = useEntryMutation((body: Values) =>
    entry ? updateEntry(type, entry.id, body) : createEntry(type, body),
  );

  const set = (name: string, value: unknown) => setDraft({ ...draft, [name]: value });
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setProblem(null);
    const body = toBody(type, draft);
    const checked = ENTRY_TYPES[type].schema.safeParse(body);
    const found: Record<string, string> = {};
    for (const issue of checked.error?.issues ?? []) found[String(issue.path[0])] ??= issue.message;
    setErrors(found);
    if (!checked.success) return;
    try {
      await save.mutateAsync(body);
      showToast((toast) => toast.success(t('profile:entry.saved')));
      onClose();
    } catch (error) {
      const fields = (isApiError(error) ? error.details?.fieldErrors : undefined) ?? {};
      const server = Object.entries(fields as Record<string, string[]>);
      if (server.length > 0)
        return setErrors(Object.fromEntries(server.map(([k, v]) => [k, v[0]!])));
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  };

  const field = (spec: FieldSpec) => {
    const id = `entry-${spec.name}`;
    const label = t(`profile:entry.${type}.${spec.name}`);
    const error = errors[spec.name] && message(errors[spec.name]!);
    const aria = {
      'aria-invalid': error ? true : undefined,
      'aria-describedby': error ? `${id}-error` : undefined,
    };
    const value = draft[spec.name];
    if (spec.kind === 'month') {
      if (spec.name === 'endDate' && draft.isCurrent === true) return null;
      return (
        <MonthInput
          key={spec.name}
          id={id}
          legend={label}
          value={value as string | null}
          onChange={(v) => set(spec.name, v)}
          error={error || undefined}
        />
      );
    }
    if (spec.kind === 'current') {
      return (
        <div key={spec.name} className="flex items-center gap-2">
          <Checkbox
            id={id}
            checked={value === true}
            onCheckedChange={(checked) => set(spec.name, checked === true)}
          />
          <Label htmlFor={id}>{label}</Label>
        </div>
      );
    }
    if (spec.kind === 'kind') {
      return (
        <RadioGroup
          key={spec.name}
          aria-label={label}
          value={String(value)}
          onValueChange={(v) => set(spec.name, v)}
          className="flex gap-6"
        >
          {spec.options!.map((option) => (
            <div key={option} className="flex items-center gap-2">
              <RadioGroupItem id={`${id}-${option}`} value={option} />
              <Label htmlFor={`${id}-${option}`}>{t(`profile:entry.kinds.${option}`)}</Label>
            </div>
          ))}
        </RadioGroup>
      );
    }
    const text = typeof value === 'number' ? String(value) : ((value as string | null) ?? '');
    const control =
      spec.kind === 'country' ? (
        <CountrySelect
          id={id}
          value={(value as string | null) ?? null}
          onChange={(v) => set(spec.name, v)}
        />
      ) : spec.kind === 'textarea' ? (
        <Textarea
          id={id}
          rows={4}
          maxLength={p.entryDescriptionMax}
          value={text}
          onChange={(e) => set(spec.name, e.target.value)}
          {...aria}
        />
      ) : (
        <Input
          id={id}
          value={text}
          maxLength={spec.kind === 'year' ? 4 : p.entryTitleMax}
          inputMode={spec.kind === 'year' ? 'numeric' : undefined}
          onChange={(e) =>
            set(
              spec.name,
              spec.kind === 'year' ? e.target.value.replace(/\D/g, '') : e.target.value,
            )
          }
          {...aria}
        />
      );
    return (
      <div key={spec.name} className="flex flex-col gap-1.5">
        <Label htmlFor={id}>{label}</Label>
        {control}
        {error && (
          <p id={`${id}-error`} className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
          {ENTRY_FIELDS[type].map(field)}
          <div role="alert" className="text-sm text-destructive empty:hidden">
            {problem}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common:actions.cancel')}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {t('common:actions.saveChanges')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
