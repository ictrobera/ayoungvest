import { projectSectionSchemas, type ProjectDto } from '@ayoungvest/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useController, type FieldErrors, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useFieldMessage } from '../components/RequiredFields';

import { SectionShell, useSectionForm } from './section-form';

import { LinksEditor, toRow, type LinkRow } from '@/features/profile/edit/LinksEditor';

// Links (PP1.6-S10, PRJ-04): up to 10 named web addresses (website, prototype, research), the
// same editor as on profiles. Errors show at their field.

type Links = { links: LinkRow[] };
const schema = projectSectionSchemas.links;
// Rows carry a React key the schema doesn't know; it is dropped before checking and sending.
const resolver: Resolver<Links> = (values, context, options) =>
  zodResolver(schema)(
    { links: values.links.map(({ label, url }) => ({ label, url })) },
    context,
    options as never,
  ) as never;
const linksOf = (p: ProjectDto): Links => ({ links: p.links.map(toRow) });

/** `links.2.url` → "2.url": the message for each field, as the editor expects. */
function rowErrors(errors: FieldErrors<Links>, message: (code: string) => string) {
  const found: Record<string, string> = {};
  (errors.links ?? []).forEach?.((row, index) => {
    for (const key of ['label', 'url'] as const) {
      const code = row?.[key]?.message;
      if (code) found[`${index}.${key}`] = message(code);
    }
  });
  return found;
}

export function LinksSection({ project, readOnly }: { project: ProjectDto; readOnly: boolean }) {
  const { t } = useTranslation(['projects']);
  const message = useFieldMessage();
  const state = useSectionForm<Links>({
    project,
    section: 'links',
    resolver,
    valuesOf: linksOf,
    toFields: (values) => ({ links: values.links.map(({ label, url }) => ({ label, url })) }),
  });
  const { field } = useController({ control: state.form.control, name: 'links' });
  const limit = state.form.formState.errors.links?.message;
  return (
    <SectionShell title={t('projects:edit.links')} readOnly={readOnly} state={state}>
      <LinksEditor
        value={field.value}
        onChange={field.onChange}
        errors={rowErrors(state.form.formState.errors, message)}
        hideLegend
      />
      {limit && <p className="text-sm text-destructive">{message(limit)}</p>}
    </SectionShell>
  );
}
