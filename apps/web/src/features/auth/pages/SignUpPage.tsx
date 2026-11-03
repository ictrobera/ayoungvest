import { signUpRequestSchema, type LegalDocumentSummary } from '@ayoungvest/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';

import { useLegalCurrent, useSignUp } from '../hooks';

import { ROUTES } from '@/app/routes';
import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { applyServerErrors } from '@/shared/lib/form-errors';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { Form, FormControl, FormField, FormItem, FormLabel, useFormField } from '@/shared/ui/form';
import { Input } from '@/shared/ui/input';

// Sign-up (PP1.1-S11, ACC-01, TRS-08, LEG-01; copy D-245). Three acceptance boxes link to the
// current documents and a separate data-hosting box records consent. Its wording is a dev/test
// PLACEHOLDER (not counsel-approved): production keeps /sign-up "Coming soon" until it's replaced
// (D-229, D-245). Typed values stay on error (UI-05). Success goes to /check-email.

const DOCS = [
  { field: 'acceptTerms', type: 'terms', slug: 'terms' },
  { field: 'acceptPrivacy', type: 'privacy', slug: 'privacy' },
  { field: 'acceptConduct', type: 'code_of_conduct', slug: 'conduct' },
] as const;

const accepted = z.boolean().refine((v) => v, 'ACCEPT_REQUIRED');
const formSchema = signUpRequestSchema.pick({ name: true, email: true, password: true }).extend({
  acceptTerms: accepted,
  acceptPrivacy: accepted,
  acceptConduct: accepted,
  dataHostingConsent: accepted,
});
type SignUpForm = z.infer<typeof formSchema>;
type BoxField = 'acceptTerms' | 'acceptPrivacy' | 'acceptConduct' | 'dataHostingConsent';
const HOSTING_FIELD: BoxField = 'dataHostingConsent';

/** A field's error code (Zod or the server), translated. */
function FieldError() {
  const { t } = useTranslation(['auth', 'errors']);
  const { error, formMessageId } = useFormField();
  if (!error?.message) return null;
  return (
    <p id={formMessageId} className="text-sm text-destructive">
      {t(`auth:fieldErrors.${error.message}`, { defaultValue: t('errors:VALIDATION_FAILED') })}
    </p>
  );
}

export function SignUpPage() {
  const { t } = useTranslation(['auth', 'legal', 'errors', 'common']); // loads auth and legal
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const legal = useLegalCurrent();
  const signUp = useSignUp();
  const [problem, setProblem] = useState<string | null>(null);

  const form = useForm<SignUpForm>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      acceptTerms: false,
      acceptPrivacy: false,
      acceptConduct: false,
      dataHostingConsent: false,
    },
  });
  const password = useWatch({ control: form.control, name: 'password' });

  const versionOf = (type: string, docs: LegalDocumentSummary[] | undefined) =>
    docs?.find((d) => d.type === type);

  const onSubmit = form.handleSubmit(async (values) => {
    setProblem(null);
    const docs = legal.data;
    const acceptedDocuments = DOCS.map(({ type }) => versionOf(type, docs))
      .filter((d): d is LegalDocumentSummary => d !== undefined)
      .map(({ type, version }) => ({
        type: type as 'terms' | 'privacy' | 'code_of_conduct',
        version,
      }));
    try {
      await signUp.mutateAsync({
        name: values.name,
        email: values.email,
        password: values.password,
        acceptedDocuments,
        dataHostingConsent: values.dataHostingConsent,
      });
      void navigate('/check-email', { state: { email: values.email.trim() } });
    } catch (error) {
      if (isApiError(error) && error.code === 'LEGAL_ACCEPTANCE_REQUIRED') {
        // The documents changed while the form was open: load them again and ask once more.
        await queryClient.invalidateQueries({ queryKey: keys.legalCurrent('en') });
        for (const { field } of DOCS) form.setValue(field, false);
        setProblem(t('auth:signUp.documentsUpdated'));
        return;
      }
      if (applyServerErrors(form, error)) return;
      const { key, values: vars } = errorMessage(error);
      setProblem(t(key, vars ?? {}));
    }
  });

  const box = (field: BoxField, label: React.ReactNode) => (
    <FormField
      control={form.control}
      name={field}
      render={({ field: f }) => (
        <FormItem>
          <div className="flex items-start gap-3">
            <FormControl>
              <Checkbox
                checked={f.value}
                onCheckedChange={(checked) => f.onChange(checked === true)}
                onBlur={f.onBlur}
                ref={f.ref}
                name={f.name}
                className="mt-0.5"
              />
            </FormControl>
            <FormLabel className="block leading-snug font-normal">{label}</FormLabel>
          </div>
          <FieldError />
        </FormItem>
      )}
    />
  );

  return (
    <section className="mx-auto w-full max-w-sm py-10">
      <PageMeta title={t('auth:signUp.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('auth:signUp.title')}</h1>
      <Form {...form}>
        <form noValidate onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('auth:signUp.name')}</FormLabel>
                <FormControl>
                  <Input autoComplete="name" {...field} />
                </FormControl>
                <FieldError />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('auth:signUp.email')}</FormLabel>
                <FormControl>
                  <Input type="email" autoComplete="email" {...field} />
                </FormControl>
                <FieldError />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('auth:signUp.password')}</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="new-password" {...field} />
                </FormControl>
                <p className="text-sm text-muted-foreground">
                  {t('auth:signUp.passwordHint')}{' '}
                  <span aria-live="polite">
                    {t('auth:signUp.passwordCount', { count: [...(password ?? '')].length })}
                  </span>
                </p>
                <FieldError />
              </FormItem>
            )}
          />
          <fieldset className="flex flex-col gap-3">
            {DOCS.map(({ field, type, slug }) => {
              const doc = versionOf(type, legal.data);
              return (
                <div key={field}>
                  {box(
                    field,
                    <>
                      {t('auth:signUp.acceptPrefix')}{' '}
                      <a
                        href={doc?.url ?? `/legal/${slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="underline underline-offset-4"
                      >
                        {t(`legal:title.${slug}`)}
                      </a>
                    </>,
                  )}
                </div>
              );
            })}
            {box(HOSTING_FIELD, t('auth:signUp.hostingConsentPlaceholder'))}
          </fieldset>
          <div role="alert" className="text-sm text-destructive empty:hidden">
            {problem}
          </div>
          <Button type="submit" disabled={signUp.isPending || legal.isPending}>
            {t('auth:signUp.submit')}
          </Button>
        </form>
      </Form>
      <p className="mt-6 text-sm">
        {t('auth:signUp.haveAccount')}{' '}
        <Link to={ROUTES.signIn} className="underline underline-offset-4">
          {t('auth:signUp.signIn')}
        </Link>
      </p>
    </section>
  );
}
