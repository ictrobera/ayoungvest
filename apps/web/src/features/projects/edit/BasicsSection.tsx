import {
  projectSectionSchemas,
  type CreateProjectInput,
  type ProjectDto,
} from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { SECTORS } from '@ayoungvest/shared/vocab';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch, type Control, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FieldError, RequiredFields } from '../components/RequiredFields';
import { useSaveSection } from '../hooks';

import { useUnsavedWarning } from './useUnsavedWarning';

import { EditSection, useSaved } from '@/features/profile/edit/EditSection';
import { errorMessage } from '@/shared/api/error-messages';
import { TagPicker } from '@/shared/components/TagPicker';
import { applyServerErrors } from '@/shared/lib/form-errors';
import { Button } from '@/shared/ui/button';
import { Form, FormField, FormItem } from '@/shared/ui/form';

// Basics (PP1.6-S09, PRJ-01–03): the required fields plus up to two other sectors, never the main
// one twice. Saved on its own from the version it was loaded at; values stay on an error. A
// conflict (someone else saved first) shows its message here; S11 adds the side-by-side review.

type Basics = CreateProjectInput & { extraSectors: string[] };
const resolver = zodResolver(projectSectionSchemas.basics) as unknown as Resolver<Basics>;
const basicsOf = (p: ProjectDto): Basics => ({
  title: p.title,
  summary: p.summary,
  type: p.type,
  stage: p.stage,
  primarySector: p.primarySector,
  extraSectors: p.extraSectors,
});

function ExtraSectors({ control }: { control: Control<Basics> }) {
  const { t } = useTranslation(['projects', 'vocab']);
  const primary = useWatch({ control, name: 'primarySector' });
  return (
    <FormField
      control={control}
      name="extraSectors"
      render={({ field }) => (
        <FormItem>
          <TagPicker
            legend={t('projects:form.extraSectors', { count: limits.project.extraSectorsMax })}
            options={SECTORS.filter((code) => code !== primary)}
            label={(code) => t(`vocab:sectors.${code}`)}
            value={field.value.filter((code) => code !== primary)}
            onChange={field.onChange}
            max={limits.project.extraSectorsMax}
          />
          <FieldError />
        </FormItem>
      )}
    />
  );
}

export function BasicsSection({ project, readOnly }: { project: ProjectDto; readOnly: boolean }) {
  const { t } = useTranslation(['projects', 'common']);
  const save = useSaveSection(project.id, 'basics');
  const saved = useSaved('projects:edit.saved');
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<Basics>({ resolver, defaultValues: basicsOf(project) });
  useUnsavedWarning(form.formState.isDirty);

  const onSubmit = form.handleSubmit(async (values) => {
    setProblem(null);
    // A sector that became the main one is dropped from the others.
    const fields = {
      ...values,
      extraSectors: values.extraSectors.filter((code) => code !== values.primarySector),
    };
    try {
      const next = await save.mutateAsync({
        expectedVersion: project.sectionVersions?.basics ?? 0,
        fields,
      });
      form.reset(basicsOf(next));
      saved();
    } catch (error) {
      if (applyServerErrors(form, error)) return;
      const { key, values: params } = errorMessage(error);
      setProblem(t(key, params ?? {}));
    }
  });

  return (
    <EditSection title={t('projects:edit.basics')}>
      <Form {...form}>
        <form noValidate onSubmit={onSubmit}>
          <fieldset disabled={readOnly} className="flex max-w-xl flex-col gap-4">
            <RequiredFields control={form.control as unknown as Control<CreateProjectInput>} />
            <ExtraSectors control={form.control} />
            <div role="alert" className="text-sm text-destructive empty:hidden">
              {problem}
            </div>
            {!readOnly && (
              <Button type="submit" className="self-start" disabled={save.isPending}>
                {t('common:actions.saveChanges')}
              </Button>
            )}
          </fieldset>
        </form>
      </Form>
    </EditSection>
  );
}
