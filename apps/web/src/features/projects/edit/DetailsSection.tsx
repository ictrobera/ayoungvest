import { projectSectionSchemas, type ProjectDto } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { zodResolver } from '@hookform/resolvers/zod';
import { useWatch, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FieldError } from '../components/RequiredFields';

import { SectionShell, useSectionForm } from './section-form';

import { FormControl, FormField, FormItem, FormLabel } from '@/shared/ui/form';
import { Textarea } from '@/shared/ui/textarea';

// Details (PP1.6-S10, PRJ-04): the problem, the solution, who it is for and the evidence so far,
// each optional with a character counter. Empty text clears the field.

const p = limits.project;
type Details = { problem: string; solution: string; targetUsers: string; evidence: string };
const FIELDS: readonly [keyof Details, number][] = [
  ['problem', p.longTextMax],
  ['solution', p.longTextMax],
  ['targetUsers', p.longTextMax],
  ['evidence', p.evidenceMax],
];
// The schema turns empty text into null; the form holds strings.
const resolver = zodResolver(projectSectionSchemas.details) as unknown as Resolver<Details>;
const detailsOf = (d: ProjectDto): Details => ({
  problem: d.problem ?? '',
  solution: d.solution ?? '',
  targetUsers: d.targetUsers ?? '',
  evidence: d.evidence ?? '',
});

export function DetailsSection({ project, readOnly }: { project: ProjectDto; readOnly: boolean }) {
  const { t } = useTranslation(['projects']);
  const state = useSectionForm<Details>({
    project,
    section: 'details',
    resolver,
    valuesOf: detailsOf,
  });
  const values = useWatch({ control: state.form.control });
  return (
    <SectionShell title={t('projects:edit.details')} readOnly={readOnly} state={state}>
      {FIELDS.map(([name, max]) => (
        <FormField
          key={name}
          control={state.form.control}
          name={name}
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t(`projects:form.${name}`)}</FormLabel>
              <FormControl>
                <Textarea rows={4} maxLength={max} {...field} />
              </FormControl>
              <p className="text-sm text-muted-foreground">
                {t('projects:form.count', { used: values[name]?.length ?? 0, max })}
              </p>
              <FieldError />
            </FormItem>
          )}
        />
      ))}
    </SectionShell>
  );
}
