import { forgotPasswordRequestSchema, type ForgotPasswordRequest } from '@ayoungvest/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useForgotPassword } from '../hooks';

import { ROUTES } from '@/app/routes';
import { errorMessage } from '@/shared/api/error-messages';
import { PageMeta } from '@/shared/components/PageMeta';
import { Button } from '@/shared/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, useFormField } from '@/shared/ui/form';
import { Input } from '@/shared/ui/input';

// Forgot password (PP1.1-S12, ACC-05; copy D-246). After sending, the same words for every email,
// so the page never reveals whether an address has an account. RATE_LIMITED shows its wait time.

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

export function ForgotPasswordPage() {
  const { t } = useTranslation(['auth', 'errors', 'common']); // loads the auth namespace
  const forgot = useForgotPassword();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<ForgotPasswordRequest>({
    resolver: zodResolver(forgotPasswordRequestSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = form.handleSubmit(async ({ email }) => {
    setProblem(null);
    try {
      await forgot.mutateAsync(email);
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  });

  return (
    <section className="mx-auto w-full max-w-sm py-10">
      <PageMeta title={t('auth:forgot.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('auth:forgot.title')}</h1>
      {forgot.isSuccess ? (
        <p role="status" className="mt-4">
          {t('auth:forgot.sent')}
        </p>
      ) : (
        <>
          <p className="mt-4">{t('auth:forgot.intro')}</p>
          <Form {...form}>
            <form noValidate onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('auth:forgot.email')}</FormLabel>
                    <FormControl>
                      <Input type="email" autoComplete="email" {...field} />
                    </FormControl>
                    <FieldError />
                  </FormItem>
                )}
              />
              <div role="alert" className="text-sm text-destructive empty:hidden">
                {problem}
              </div>
              <Button type="submit" disabled={forgot.isPending}>
                {t('auth:forgot.submit')}
              </Button>
            </form>
          </Form>
        </>
      )}
      <p className="mt-6 text-sm">
        <Link to={ROUTES.signIn} className="underline underline-offset-4">
          {t('auth:forgot.backToSignIn')}
        </Link>
      </p>
    </section>
  );
}
