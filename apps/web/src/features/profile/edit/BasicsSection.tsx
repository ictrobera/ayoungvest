import { profilePatchSchema, type Profile, type ProfilePatchInput } from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useUpdateMyProfile } from '../hooks';

import { EditSection, useSaved } from './EditSection';
import { useFieldMessage } from './field-message';

import { errorMessage } from '@/shared/api/error-messages';
import { CountrySelect } from '@/shared/components/CountrySelect';
import { applyServerErrors } from '@/shared/lib/form-errors';
import { Button } from '@/shared/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, useFormField } from '@/shared/ui/form';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';

// Basics (PP1.3-S13, PRF-01): name, headline, bio with a counter, status line, country and city.
// Checked with the shared schema, then by the server; values stay in the form on an error.

const p = limits.profile;
type Basics = {
  displayName: string;
  headline: string;
  bio: string;
  statusLine: string;
  countryCode: string | null;
  city: string;
};
type Field = Exclude<keyof Basics, 'countryCode' | 'bio'>;
const TEXT: Record<Field, { max: number; autoComplete?: string }> = {
  displayName: { max: p.nameMax, autoComplete: 'name' },
  headline: { max: p.headlineMax },
  statusLine: { max: p.statusLineMax },
  city: { max: p.cityMax, autoComplete: 'address-level2' },
};
const [NAME, HEADLINE, STATUS, CITY] = Object.keys(TEXT) as Field[];
// The schema turns empty text into null; the form holds strings.
const resolver = zodResolver(profilePatchSchema) as unknown as Resolver<Basics>;

/** The country select gets the id its label points to. */
function CountryControl(props: { value: string | null; onChange: (code: string | null) => void }) {
  const { formItemId } = useFormField();
  return <CountrySelect id={formItemId} {...props} />;
}

function FieldError() {
  const message = useFieldMessage();
  const { error, formMessageId } = useFormField();
  if (!error?.message) return null;
  return (
    <p id={formMessageId} className="text-sm text-destructive">
      {message(error.message)}
    </p>
  );
}

export function BasicsSection({ profile }: { profile: Profile }) {
  const { t } = useTranslation(['profile', 'onboarding', 'common']);
  const save = useUpdateMyProfile();
  const saved = useSaved();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<Basics>({
    resolver,
    defaultValues: {
      displayName: profile.displayName,
      headline: profile.headline ?? '',
      bio: profile.bio ?? '',
      statusLine: profile.statusLine ?? '',
      countryCode: profile.countryCode,
      city: profile.city ?? '',
    },
  });
  const bio = useWatch({ control: form.control, name: 'bio' });

  const onSubmit = form.handleSubmit(async (patch) => {
    setProblem(null);
    try {
      await save.mutateAsync(patch as ProfilePatchInput);
      saved();
    } catch (error) {
      if (applyServerErrors(form, error)) return;
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  });

  const text = (name: Field) => (
    <FormField
      key={name}
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t(`profile:edit.${name}`)}</FormLabel>
          <FormControl>
            <Input maxLength={TEXT[name].max} autoComplete={TEXT[name].autoComplete} {...field} />
          </FormControl>
          <FieldError />
        </FormItem>
      )}
    />
  );

  return (
    <EditSection title={t('profile:edit.basics')}>
      <Form {...form}>
        <form noValidate onSubmit={onSubmit} className="flex max-w-xl flex-col gap-4">
          {text(NAME!)}
          {text(HEADLINE!)}
          <FormField
            control={form.control}
            name="bio"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('profile:edit.bio')}</FormLabel>
                <FormControl>
                  <Textarea rows={6} maxLength={p.bioMax} {...field} />
                </FormControl>
                <p className="text-sm text-muted-foreground">
                  {t('profile:edit.bioCount', { used: bio.length, max: p.bioMax })}
                </p>
                <FieldError />
              </FormItem>
            )}
          />
          {text(STATUS!)}
          <FormField
            control={form.control}
            name="countryCode"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('onboarding:steps.location.country')}</FormLabel>
                <CountryControl value={field.value} onChange={field.onChange} />
                <FieldError />
              </FormItem>
            )}
          />
          {text(CITY!)}
          <div role="alert" className="text-sm text-destructive empty:hidden">
            {problem}
          </div>
          <Button type="submit" className="self-start" disabled={save.isPending}>
            {t('common:actions.saveChanges')}
          </Button>
        </form>
      </Form>
    </EditSection>
  );
}
