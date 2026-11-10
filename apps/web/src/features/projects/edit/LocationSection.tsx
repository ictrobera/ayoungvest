import { projectSectionSchemas, type ProjectDto } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { zodResolver } from '@hookform/resolvers/zod';
import type { Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { FieldError } from '../components/RequiredFields';

import { SectionShell, useSectionForm } from './section-form';

import { CountrySelect } from '@/shared/components/CountrySelect';
import { FormControl, FormField, FormItem, FormLabel, useFormField } from '@/shared/ui/form';
import { Input } from '@/shared/ui/input';

// Location (PP1.6-S10, PRJ-04): where the project is based or aimed, both optional.

type Location = { countryCode: string | null; city: string };
const resolver = zodResolver(projectSectionSchemas.location) as unknown as Resolver<Location>;
const locationOf = (p: ProjectDto): Location => ({
  countryCode: p.countryCode,
  city: p.city ?? '',
});

/** The country select gets the id its label points to. */
function CountryControl(props: { value: string | null; onChange: (code: string | null) => void }) {
  const { formItemId } = useFormField();
  return <CountrySelect id={formItemId} {...props} />;
}

export function LocationSection({ project, readOnly }: { project: ProjectDto; readOnly: boolean }) {
  const { t } = useTranslation(['projects', 'onboarding', 'profile']);
  const state = useSectionForm<Location>({
    project,
    section: 'location',
    resolver,
    valuesOf: locationOf,
  });
  return (
    <SectionShell title={t('projects:edit.location')} readOnly={readOnly} state={state}>
      <FormField
        control={state.form.control}
        name="countryCode"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('onboarding:steps.location.country')}</FormLabel>
            <CountryControl value={field.value} onChange={field.onChange} />
            <FieldError />
          </FormItem>
        )}
      />
      <FormField
        control={state.form.control}
        name="city"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('profile:edit.city')}</FormLabel>
            <FormControl>
              <Input maxLength={limits.project.cityMax} autoComplete="address-level2" {...field} />
            </FormControl>
            <FieldError />
          </FormItem>
        )}
      />
    </SectionShell>
  );
}
