import { projectSectionSchemas, type ProjectDto } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { zodResolver } from '@hookform/resolvers/zod';
import type { Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FieldError } from '../components/RequiredFields';

import { SectionShell, useSectionForm } from './section-form';

import { SkillAutocomplete } from '@/shared/components/SkillAutocomplete';
import { FormField, FormItem, FormLabel, useFormField } from '@/shared/ui/form';

// Skills needed (PP1.6-S10, PRJ-05): up to 20, suggested from the skills members already use.

type Skills = { skills: string[] };
const resolver = zodResolver(projectSectionSchemas.skills) as unknown as Resolver<Skills>;
const skillsOf = (p: ProjectDto): Skills => ({ skills: p.skills });

/** The input gets the id its label points to. */
function SkillsControl(props: { value: string[]; onChange: (skills: string[]) => void }) {
  const { formItemId } = useFormField();
  return <SkillAutocomplete id={formItemId} max={limits.project.skillsMax} {...props} />;
}

export function SkillsSection({ project, readOnly }: { project: ProjectDto; readOnly: boolean }) {
  const { t } = useTranslation(['projects']);
  const state = useSectionForm<Skills>({
    project,
    section: 'skills',
    resolver,
    valuesOf: skillsOf,
  });
  return (
    <SectionShell title={t('projects:edit.skills')} readOnly={readOnly} state={state}>
      <FormField
        control={state.form.control}
        name="skills"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('projects:form.skills')}</FormLabel>
            <SkillsControl value={field.value} onChange={field.onChange} />
            <FieldError />
          </FormItem>
        )}
      />
    </SectionShell>
  );
}
