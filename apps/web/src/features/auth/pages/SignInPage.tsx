import { signInRequestSchema, type SignInRequest } from '@ayoungvest/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';

import { ResendVerificationButton } from '../components/ResendVerificationButton';
import { useSignIn } from '../hooks';
import { safeNextPath } from '../next-path';
import { useSession } from '../useSession';

import { ROUTES } from '@/app/routes';
import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { PageMeta } from '@/shared/components/PageMeta';
import { applyServerErrors } from '@/shared/lib/form-errors';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, useFormField } from '@/shared/ui/form';
import { Input } from '@/shared/ui/input';

// Sign-in (PP1.1-S10, ACC-04; copy D-244). Every API answer has its message; typed values stay on
// error (UI-05). A lockout counts down from Retry-After and re-enables the button at zero.
// Signed-in visitors go straight to `next` (same-origin only) or /home.

type Problem =
  { kind: 'message'; text: string } | { kind: 'locked' } | { kind: 'unverified'; email: string };

/** A field's error code (from Zod or the server), translated. */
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

/** Seconds left on a lock: set from Retry-After when it arrives, then one less each second. */
function useCountdown(): [number, (seconds: number) => void] {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  return [seconds, setSeconds];
}

export function SignInPage() {
  const { t } = useTranslation(['auth', 'errors', 'common']); // loads the auth namespace
  const { formatDate, formatNumber } = useFormat();
  const [params] = useSearchParams();
  const { state } = useLocation() as { state: { passwordChanged?: unknown } | null };
  const passwordChanged = state?.passwordChanged === true; // set by the reset page (S12, D-246)
  const navigate = useNavigate();
  const session = useSession();
  const signIn = useSignIn();
  const [problem, setProblem] = useState<Problem | null>(null);
  const next = safeNextPath(params.get('next')) ?? ROUTES.home;

  const form = useForm<SignInRequest>({
    resolver: zodResolver(signInRequestSchema),
    defaultValues: { email: '', password: '' },
  });

  const [secondsLeft, startCountdown] = useCountdown();
  const locked = problem?.kind === 'locked' && secondsLeft > 0;

  if (session.data?.user && !signIn.isPending) return <Navigate to={next} replace />;

  const onSubmit = form.handleSubmit(async (values) => {
    setProblem(null);
    try {
      await signIn.mutateAsync(values);
      void navigate(next, { replace: true });
    } catch (error) {
      if (applyServerErrors(form, error)) return;
      if (!isApiError(error)) {
        setProblem({ kind: 'message', text: t('errors:INTERNAL_ERROR') });
        return;
      }
      if (error.code === 'SIGN_IN_LOCKED' && error.retryAfterSec) {
        startCountdown(error.retryAfterSec);
        setProblem({ kind: 'locked' });
        return;
      }
      if (error.code === 'EMAIL_NOT_VERIFIED') {
        setProblem({ kind: 'unverified', email: values.email });
        return;
      }
      const until = error.details?.suspendedUntil;
      if (error.code === 'ACCOUNT_SUSPENDED' && typeof until === 'string') {
        const date = formatDate(new Date(until), 'long');
        setProblem({ kind: 'message', text: t('errors:ACCOUNT_SUSPENDED_UNTIL', { date }) });
        return;
      }
      const { key, values: vars } = errorMessage(error);
      setProblem({ kind: 'message', text: t(key, vars ?? {}) });
    }
  });

  const countdown = `${formatNumber(Math.floor(secondsLeft / 60))}:${formatNumber(secondsLeft % 60, { minimumIntegerDigits: 2 })}`;

  return (
    <section className="mx-auto w-full max-w-sm py-10">
      <PageMeta title={t('auth:signIn.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('auth:signIn.title')}</h1>
      {passwordChanged && (
        <p role="status" className="mt-4">
          {t('auth:signIn.passwordChanged')}
        </p>
      )}
      <Form {...form}>
        <form noValidate onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t('auth:signIn.email')}</FormLabel>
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
                <FormLabel>{t('auth:signIn.password')}</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="current-password" {...field} />
                </FormControl>
                <FieldError />
              </FormItem>
            )}
          />
          <div role="alert" className="text-sm text-destructive empty:hidden">
            {problem?.kind === 'message' && problem.text}
            {problem?.kind === 'locked' &&
              (locked ? t('auth:signIn.lockedCountdown', { time: countdown }) : null)}
            {problem?.kind === 'unverified' && t('errors:EMAIL_NOT_VERIFIED')}
          </div>
          {problem?.kind === 'unverified' && <ResendVerificationButton email={problem.email} />}
          <Button type="submit" disabled={locked || signIn.isPending}>
            {t('auth:signIn.submit')}
          </Button>
        </form>
      </Form>
      <div className="mt-6 flex flex-col gap-2 text-sm">
        <Link to="/forgot-password" className="underline underline-offset-4">
          {t('auth:signIn.forgotPassword')}
        </Link>
        <p>
          {t('auth:signIn.newHere')}{' '}
          <Link to={ROUTES.signUp} className="underline underline-offset-4">
            {t('auth:signIn.createAccount')}
          </Link>
        </p>
      </div>
    </section>
  );
}
