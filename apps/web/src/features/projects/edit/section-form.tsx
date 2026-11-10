import type { ProjectDto, ProjectSection } from '@ayoungvest/shared';
import { useState, type ReactNode } from 'react';
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Resolver,
  type UseFormReturn,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useSaveSection } from '../hooks';

import { useUnsavedWarning } from './useUnsavedWarning';

import { EditSection, useSaved } from '@/features/profile/edit/EditSection';
import { errorMessage } from '@/shared/api/error-messages';
import { applyServerErrors } from '@/shared/lib/form-errors';
import { Button } from '@/shared/ui/button';
import { Form } from '@/shared/ui/form';

// One editor section (PP1.6-S09, S10, UI-05): its own form, checked with the shared schema, saved
// from the version it was loaded at (a checkpoint), reset to the saved values afterwards. Field
// errors from the server show at the field; anything else above the button. Values stay on errors.

export function useSectionForm<T extends FieldValues>(options: {
  project: ProjectDto;
  section: ProjectSection;
  resolver: Resolver<T>;
  valuesOf: (project: ProjectDto) => T;
  /** What is sent, when it differs from the form values. */
  toFields?: (values: T) => Record<string, unknown>;
}) {
  const { project, section, valuesOf, toFields } = options;
  const { t } = useTranslation(['projects']);
  const save = useSaveSection(project.id, section);
  const saved = useSaved('projects:edit.saved');
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<T>({
    resolver: options.resolver,
    defaultValues: valuesOf(project) as DefaultValues<T>,
  });
  useUnsavedWarning(form.formState.isDirty);

  const onSubmit = form.handleSubmit(async (values) => {
    setProblem(null);
    try {
      const next = await save.mutateAsync({
        expectedVersion: project.sectionVersions?.[section] ?? 0,
        fields: toFields ? toFields(values) : values,
      });
      form.reset(valuesOf(next));
      saved();
    } catch (error) {
      if (applyServerErrors(form, error)) return;
      const { key, values: params } = errorMessage(error);
      setProblem(t(key, params ?? {}));
    }
  });
  return { form, onSubmit, problem, pending: save.isPending };
}

/** The section's heading, form, read-only state, problem line and save button. */
export function SectionShell<T extends FieldValues>({
  title,
  readOnly,
  state,
  children,
}: {
  title: string;
  readOnly: boolean;
  state: { form: UseFormReturn<T>; onSubmit: () => void; problem: string | null; pending: boolean };
  children: ReactNode;
}) {
  const { t } = useTranslation(['common']);
  return (
    <EditSection title={title}>
      <Form {...state.form}>
        <form noValidate onSubmit={state.onSubmit}>
          <fieldset disabled={readOnly} className="flex max-w-xl flex-col gap-4">
            {children}
            <div role="alert" className="text-sm text-destructive empty:hidden">
              {state.problem}
            </div>
            {!readOnly && (
              <Button type="submit" className="self-start" disabled={state.pending}>
                {t('common:actions.saveChanges')}
              </Button>
            )}
          </fieldset>
        </form>
      </Form>
    </EditSection>
  );
}
