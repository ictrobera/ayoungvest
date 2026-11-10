import type { CreateProjectInput } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { PROJECT_STAGES, PROJECT_TYPES, SECTORS } from '@ayoungvest/shared/vocab';
import type { Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { VocabSelect, type ProjectVocab } from './VocabSelect';

import { FormControl, FormField, FormItem, FormLabel, useFormField } from '@/shared/ui/form';
import { Input } from '@/shared/ui/input';

// The five required fields (PP1.6-S09, PRJ-01, PRJ-02, PRJ-03), shared by the create page and the
// Basics section: name, one-line summary, type, stage (with the "as described by the team" note)
// and main sector. Errors come from the shared schema or the server, next to each field.

const p = limits.project;
const SELECTS: Record<'type' | 'stage' | 'primarySector', [ProjectVocab, readonly string[]]> = {
  type: ['projectTypes', PROJECT_TYPES],
  stage: ['projectStages', PROJECT_STAGES],
  primarySector: ['sectors', SECTORS],
};
const NOTE_SUFFIX = '-note';

/** An error code from the schema or the server, as a sentence. */
export function useFieldMessage() {
  const { t } = useTranslation(['projects', 'profile', 'errors']);
  return (code: string) => {
    const limit = /^limit:\w+:(\d+)$/.exec(code);
    if (limit) return t('profile:edit.errors.limit', { count: Number(limit[1]) });
    return t(`projects:form.errors.${code}`, {
      defaultValue: t(`profile:edit.errors.${code}`, {
        defaultValue: t('errors:VALIDATION_FAILED'),
      }),
    });
  };
}

export function FieldError() {
  const message = useFieldMessage();
  const { error, formMessageId } = useFormField();
  if (!error?.message) return null;
  return (
    <p id={formMessageId} className="text-sm text-destructive">
      {message(error.message)}
    </p>
  );
}

/** A select wired to its label, its error and (for the stage) its note. */
function SelectControl(props: {
  name: keyof typeof SELECTS;
  value: string;
  onChange: (code: string) => void;
}) {
  const { formItemId, formMessageId, error } = useFormField();
  const [vocab, options] = SELECTS[props.name];
  const note = props.name === 'stage' ? `${formItemId}${NOTE_SUFFIX}` : '';
  return (
    <VocabSelect
      id={formItemId}
      vocab={vocab}
      options={options}
      value={props.value}
      onChange={props.onChange}
      invalid={!!error}
      describedBy={[note, error ? formMessageId : ''].filter(Boolean).join(' ') || undefined}
    />
  );
}

export function RequiredFields({ control }: { control: Control<CreateProjectInput> }) {
  const { t } = useTranslation(['projects']);
  const text = (name: 'title' | 'summary', max: number) => (
    <FormField
      key={name}
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t(`projects:form.${name}`)}</FormLabel>
          <FormControl>
            <Input maxLength={max} {...field} />
          </FormControl>
          <FieldError />
        </FormItem>
      )}
    />
  );
  const select = (name: keyof typeof SELECTS) => (
    <FormField
      key={name}
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t(`projects:form.${name}`)}</FormLabel>
          <SelectControl name={name} value={field.value} onChange={field.onChange} />
          {name === 'stage' && <StageNote />}
          <FieldError />
        </FormItem>
      )}
    />
  );
  return (
    <>
      {TEXTS.map(([name, max]) => text(name, max))}
      {SELECT_NAMES.map(select)}
    </>
  );
}

const TEXTS: readonly ['title' | 'summary', number][] = [
  ['title', p.titleMax],
  ['summary', p.summaryMax],
];
const SELECT_NAMES = Object.keys(SELECTS) as (keyof typeof SELECTS)[];

/** PRJ-03: stages are what the team says, not checked by AyoungVest. */
function StageNote() {
  const { t } = useTranslation(['projects']);
  const { formItemId } = useFormField();
  return (
    <p id={`${formItemId}${NOTE_SUFFIX}`} className="text-sm text-muted-foreground">
      {t('projects:stageDisclaimer')}
    </p>
  );
}
