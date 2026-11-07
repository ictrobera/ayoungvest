import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';

import { ResendVerificationButton } from '../components/ResendVerificationButton';

import { ROUTES } from '@/app/routes';
import { PageMeta } from '@/shared/components/PageMeta';

// After sign-up (PP1.1-S11, D-245). The same words for every email, so the page never reveals
// whether an address already has an account. The email comes from navigation state only (never
// the URL), so it isn't kept in history or sent as a referrer.

export function CheckEmailPage() {
  const { t } = useTranslation(['auth', 'errors']); // loads the auth namespace
  const { state } = useLocation() as { state: { email?: unknown } | null };
  const email = typeof state?.email === 'string' && state.email !== '' ? state.email : null;
  return (
    <section className="mx-auto w-full max-w-sm py-10">
      <PageMeta title={t('auth:checkEmail.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('auth:checkEmail.title')}</h1>
      <p className="mt-4">
        {email ? t('auth:checkEmail.sentTo', { email }) : t('auth:checkEmail.sent')}
      </p>
      {email && (
        <div className="mt-6">
          <ResendVerificationButton email={email} />
        </div>
      )}
      <p className="mt-6 text-sm">
        <Link to={ROUTES.signIn} className="underline underline-offset-4">
          {t('auth:checkEmail.backToSignIn')}
        </Link>
      </p>
    </section>
  );
}
