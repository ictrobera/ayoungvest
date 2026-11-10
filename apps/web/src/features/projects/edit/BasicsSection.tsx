import {
  projectSectionSchemas,
  type CreateProjectInput,
  type ProjectDto,
} from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { SECTORS } from '@ayoungvest/shared/vocab';
import { zodResolver } from '@hookform/resolvers/zod';
import { useWatch, type Control, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FieldError, RequiredFields } from '../components/RequiredFields';

import { SectionShell, useSectionForm } from './section-form';

import { TagPicker } from '@/shared/components/TagPicker';
import { FormField, FormItem } from '@/shared/ui/form';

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
  const { t } = useTranslation(['projects']);
  const state = useSectionForm<Basics>({
    project,
    section: 'basics',
    resolver,
    valuesOf: basicsOf,
    // A sector that became the main one is dropped from the others.
    toFields: (values) => ({
      ...values,
      extraSectors: values.extraSectors.filter((code) => code !== values.primarySector),
    }),
  });
  return (
    <SectionShell title={t('projects:edit.basics')} readOnly={readOnly} state={state}>
      <RequiredFields control={state.form.control as unknown as Control<CreateProjectInput>} />
      <ExtraSectors control={state.form.control} />
    </SectionShell>
  );
}
