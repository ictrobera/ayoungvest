import { projectSectionSchemas, type ProjectDto } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { IMPACT_TAGS, SUPPORT_NEEDED } from '@ayoungvest/shared/vocab';
import { zodResolver } from '@hookform/resolvers/zod';
import type { Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FieldError } from '../components/RequiredFields';

import { SectionShell, useSectionForm } from './section-form';

import { TagPicker } from '@/shared/components/TagPicker';
import { FormField, FormItem } from '@/shared/ui/form';

// Support needed and impact (PP1.6-S10, PRJ-05): what help the team is looking for, and up to five
// Sustainable Development Goals by name. "Investment interest" is informational only (PRJ-15).

type Tags = { supportNeeded: string[]; impactTags: string[] };
const resolver = zodResolver(projectSectionSchemas.tags) as unknown as Resolver<Tags>;
const tagsOf = (p: ProjectDto): Tags => ({
  supportNeeded: p.supportNeeded,
  impactTags: p.impactTags,
});
const PICKERS = [
  {
    name: 'supportNeeded',
    vocab: 'supportNeeded',
    options: SUPPORT_NEEDED,
    max: limits.project.supportNeededMax,
  },
  {
    name: 'impactTags',
    vocab: 'impactTags',
    options: IMPACT_TAGS,
    max: limits.project.impactTagsMax,
  },
] as const;

export function TagsSection({ project, readOnly }: { project: ProjectDto; readOnly: boolean }) {
  const { t } = useTranslation(['projects', 'vocab']);
  const state = useSectionForm<Tags>({ project, section: 'tags', resolver, valuesOf: tagsOf });
  return (
    <SectionShell title={t('projects:edit.tags')} readOnly={readOnly} state={state}>
      {PICKERS.map((picker) => (
        <FormField
          key={picker.name}
          control={state.form.control}
          name={picker.name}
          render={({ field }) => (
            <FormItem>
              <TagPicker
                legend={t(`projects:form.${picker.name}`, { count: picker.max })}
                options={picker.options}
                label={(code) => t(`vocab:${picker.vocab}.${code}`)}
                value={field.value}
                onChange={field.onChange}
                max={picker.max}
              />
              <FieldError />
            </FormItem>
          )}
        />
      ))}
    </SectionShell>
  );
}
