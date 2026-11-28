import type { ReportReason } from '@ayoungvest/shared';
import { ShieldAlertIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation } from 'react-router';

import { ROUTES } from '@/app/routes';
import { PageMeta } from '@/shared/components/PageMeta';
import { useFormat } from '@/shared/lib/useFormat';
import { buttonVariants } from '@/shared/ui/button';

// /account-restricted (PP1.11-S10a; TRS-05; D-485, D-511): what a suspended or banned person sees
// after signing in with the right password: until when, the reason in plain words, the Code of
// Conduct and "Appeal this decision" with the fresh signed-out link from the sign-in answer; when a
// link was made less than a minute ago there is none, so the page points to the emailed one.
// Reached only from the sign-in page (the details travel in the navigation state).

export type RestrictedState = {
  kind: 'suspended' | 'banned';
  until: string | null;
  reasonCode: ReportReason | null;
  appealUrl: string | null;
};

/** The appeal link on our own site, as a path (the API gives the full address). */
const pathOf = (url: string) => {
  try {
    const u = new URL(url);
    return `${u.pathname}${u.search}`;
  } catch {
    return null;
  }
};

export function AccountRestrictedPage() {
  const { t } = useTranslation(['auth', 'moderation']);
  const { formatDate, formatTime } = useFormat();
  const state = useLocation().state as RestrictedState | null;
  if (!state) return <Navigate to={ROUTES.signIn} replace />;
  const until = state.until ? new Date(state.until) : null;
  const appeal = state.appealUrl ? pathOf(state.appealUrl) : null;
  const title =
    state.kind === 'banned'
      ? t('auth:restricted.bannedTitle')
      : t('auth:restricted.suspendedTitle', {
          date: until ? `${formatDate(until, 'long')} ${formatTime(until)}` : '',
        });
  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-4 py-10">
      <PageMeta title={t('auth:restricted.meta')} />
      <ShieldAlertIcon className="size-8 text-muted-foreground" aria-hidden />
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {state.reasonCode && (
        <p>
          {t('auth:restricted.reason', {
            reason: t(`moderation:reasons.${state.reasonCode}.label`),
          })}
        </p>
      )}
      <p className="text-muted-foreground">
        {t(
          state.kind === 'banned' ? 'auth:restricted.bannedText' : 'auth:restricted.suspendedText',
        )}
      </p>
      <Link to={ROUTES.legalConduct} className="self-start underline">
        {t('auth:restricted.conduct')}
      </Link>
      {appeal ? (
        <Link to={appeal} className={buttonVariants({ className: 'self-start' })}>
          {t('auth:restricted.appeal')}
        </Link>
      ) : (
        <p className="text-sm text-muted-foreground">{t('auth:restricted.useEmail')}</p>
      )}
    </section>
  );
}
