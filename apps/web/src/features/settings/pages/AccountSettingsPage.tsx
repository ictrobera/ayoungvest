import { changePasswordRequestSchema } from '@ayoungvest/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { PasswordHint } from '@/features/auth/components/PasswordHint';
import { useChangePassword } from '@/features/auth/hooks';
import { ReauthCancelledError, useReauth } from '@/features/auth/useReauth';
import { useSession } from '@/features/auth/useSession';
import { errorMessage } from '@/shared/api/error-messages';
import { PageMeta } from '@/shared/components/PageMeta';
import { applyServerErrors } from '@/shared/lib/form-errors';
import { Button } from '@/shared/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, useFormField } from '@/shared/ui/form';
import { Input } from '@/shared/ui/input';

// Account settings (PP1.1-S13, SEC-03; copy D-247): the email, read-only, and a password change
// that needs a recent re-authentication (the dialog opens on REAUTH_REQUIRED). Other devices are
// signed out; this one stays.

const formSchema = changePasswordRequestSchema
  .extend({ confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'PASSWORDS_DIFFERENT',
  });
type AccountForm = z.infer<typeof formSchema>;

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

export function AccountSettingsPage() {
  const { t } = useTranslation(['auth', 'errors', 'common']); // loads the auth namespace
  const session = useSession();
  const change = useChangePassword();
  const { withReauth, dialog } = useReauth();
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<AccountForm>({
    resolver: zodResolver(formSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });
  const newPassword = useWatch({ control: form.control, name: 'newPassword' });

  const onSubmit = form.handleSubmit(async ({ newPassword: value }) => {
    setDone(false);
    setProblem(null);
    try {
      await withReauth(() => change.mutateAsync(value));
      form.reset();
      setDone(true);
    } catch (error) {
      if (error instanceof ReauthCancelledError) return;
      if (applyServerErrors(form, error)) return;
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  });

  return (
    <section className="mx-auto w-full max-w-2xl py-6">
      <PageMeta title={t('auth:account.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('auth:account.title')}</h1>
      <div className="mt-6 flex flex-col gap-2">
        <span className="text-sm font-medium">{t('auth:account.email')}</span>
        <p>{session.data?.user?.email}</p>
      </div>
      <h2 className="mt-8 text-lg font-semibold">{t('auth:account.changePassword')}</h2>
      <Form {...form}>
        <form noValidate onSubmit={onSubmit} className="mt-4 flex max-w-sm flex-col gap-4">
          <FormField
            control={form.control}
            name="newPassword"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('auth:account.newPassword')}</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="new-password" {...field} />
                </FormControl>
                <PasswordHint value={newPassword ?? ''} />
                <FieldError />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="confirmPassword"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('auth:account.confirmPassword')}</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="new-password" {...field} />
                </FormControl>
                <FieldError />
              </FormItem>
            )}
          />
          <div role="alert" className="text-sm text-destructive empty:hidden">
            {problem}
          </div>
          <p role="status" className="text-sm empty:hidden">
            {done ? t('auth:account.changed') : null}
          </p>
          <Button type="submit" disabled={change.isPending}>
            {t('auth:account.submit')}
          </Button>
        </form>
      </Form>
      {dialog}
    </section>
  );
}
