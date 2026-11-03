import { changePasswordRequestSchema } from '@ayoungvest/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';

import { PasswordHint } from '../components/PasswordHint';
import { useResetPassword } from '../hooks';

import { ROUTES } from '@/app/routes';
import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { PageMeta } from '@/shared/components/PageMeta';
import { applyServerErrors } from '@/shared/lib/form-errors';
import { Button } from '@/shared/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, useFormField } from '@/shared/ui/form';
import { Input } from '@/shared/ui/input';

// The reset link (PP1.1-S12, ACC-05; copy D-246, link errors D-241). The token is read once and
// removed from the URL at once, so it never stays in history or a referrer. A short password is
// an inline error and the link stays usable. Success: every session has ended, so the user signs
// in again with the new password.

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
type ResetForm = { newPassword: string };

function readToken(): string | null {
  const token = new URLSearchParams(window.location.search).get('token');
  return token && TOKEN.test(token) ? token : null;
}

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

export function ResetPasswordPage() {
  const { t } = useTranslation(['auth', 'errors', 'common']); // loads the auth namespace
  const navigate = useNavigate();
  const reset = useResetPassword();
  const [token] = useState(readToken);
  const [linkError, setLinkError] = useState<'TOKEN_EXPIRED' | 'RESET_LINK_INVALID' | null>(() =>
    readToken() ? null : 'RESET_LINK_INVALID',
  );
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<ResetForm>({
    resolver: zodResolver(changePasswordRequestSchema),
    defaultValues: { newPassword: '' },
  });
  const newPassword = useWatch({ control: form.control, name: 'newPassword' });

  useEffect(() => {
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);

  const onSubmit = form.handleSubmit(async (values) => {
    if (!token) return;
    setProblem(null);
    try {
      await reset.mutateAsync({ token, newPassword: values.newPassword });
      void navigate(ROUTES.signIn, { replace: true, state: { passwordChanged: true } });
    } catch (error) {
      if (applyServerErrors(form, error)) return;
      if (isApiError(error) && error.code === 'TOKEN_EXPIRED') return setLinkError('TOKEN_EXPIRED');
      if (isApiError(error) && error.code === 'RESET_LINK_INVALID') {
        return setLinkError('RESET_LINK_INVALID');
      }
      const { key, values: vars } = errorMessage(error);
      setProblem(t(key, vars ?? {}));
    }
  });

  return (
    <section className="mx-auto w-full max-w-sm py-10">
      <PageMeta title={t('auth:reset.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('auth:reset.title')}</h1>
      {linkError ? (
        <>
          <p role="alert" className="mt-4">
            {t(`errors:${linkError}`)}
          </p>
          <p className="mt-6 text-sm">
            <Link to={ROUTES.forgotPassword} className="underline underline-offset-4">
              {t('auth:reset.requestNew')}
            </Link>
          </p>
        </>
      ) : (
        <Form {...form}>
          <form noValidate onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
            <FormField
              control={form.control}
              name="newPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('auth:reset.newPassword')}</FormLabel>
                  <FormControl>
                    <Input type="password" autoComplete="new-password" {...field} />
                  </FormControl>
                  <PasswordHint value={newPassword ?? ''} />
                  <FieldError />
                </FormItem>
              )}
            />
            <div role="alert" className="text-sm text-destructive empty:hidden">
              {problem}
            </div>
            <Button type="submit" disabled={reset.isPending}>
              {t('auth:reset.submit')}
            </Button>
          </form>
        </Form>
      )}
    </section>
  );
}
