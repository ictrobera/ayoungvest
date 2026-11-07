import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';

import { ResendVerificationButton } from '../components/ResendVerificationButton';
import { useVerifyEmail } from '../hooks';

import { ROUTES } from '@/app/routes';
import { isApiError } from '@/shared/api/api-error';
import { PageMeta } from '@/shared/components/PageMeta';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

// The email link (PP1.1-S11, ACC-02; copy D-245, D-233). Verifies once (a ref guards React's
// double effects: a second call would answer TOKEN_INVALID), removes the token from the URL, and
// on success goes to /onboarding signed in. Expired and invalid links offer a resend.

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

function readToken(): string | null {
  const token = new URLSearchParams(window.location.search).get('token');
  return token && TOKEN.test(token) ? token : null;
}

export function VerifyEmailPage() {
  const { t } = useTranslation(['auth', 'errors', 'common']); // loads the auth namespace
  const navigate = useNavigate();
  const verify = useVerifyEmail();
  const startedRef = useRef(false);
  const [token] = useState(readToken);
  const [email, setEmail] = useState('');

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    // The token never stays in the address bar, history or a referrer.
    window.history.replaceState(window.history.state, '', window.location.pathname);
    if (!token) return;
    verify.mutate(token, { onSuccess: () => void navigate('/onboarding', { replace: true }) });
  }, [token, verify, navigate]);

  const code = !token
    ? 'TOKEN_INVALID'
    : verify.isError
      ? isApiError(verify.error) && verify.error.code === 'TOKEN_EXPIRED'
        ? 'TOKEN_EXPIRED'
        : 'TOKEN_INVALID'
      : null;

  return (
    <section className="mx-auto w-full max-w-sm py-10">
      <PageMeta />
      {code === null ? (
        <h1 className="text-2xl font-semibold tracking-tight">{t('auth:verify.working')}</h1>
      ) : (
        <>
          <h1 className="text-2xl font-semibold tracking-tight">{t(`errors:${code}`)}</h1>
          <div className="mt-6 flex flex-col gap-3">
            <Label htmlFor="resend-email">{t('auth:verify.email')}</Label>
            <Input
              id="resend-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <ResendVerificationButton email={email.trim()} />
          </div>
          <p className="mt-6 text-sm">
            <Link to={ROUTES.signIn} className="underline underline-offset-4">
              {t('auth:signUp.signIn')}
            </Link>
          </p>
        </>
      )}
    </section>
  );
}
