import { CalendarClockIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation } from 'react-router';

import { cancelDeletion } from '../api';

import { ROUTES } from '@/app/routes';
import { errorMessage } from '@/shared/api/error-messages';
import { PageMeta } from '@/shared/components/PageMeta';
import { useFormat } from '@/shared/lib/useFormat';
import { Button, buttonVariants } from '@/shared/ui/button';

// /account-deletion-scheduled (PP1.12-S06b; D-537, D-554): what someone whose account waits for its
// purge sees after signing in with the right password: the date and "Cancel deletion" with the
// fresh cancel token from the sign-in answer (it replaces the emailed link). Reached only from the
// sign-in page (the details travel in the navigation state).

export type DeletionScheduledState = { purgeAfter: string; cancelToken: string };

export function DeletionScheduledPage() {
  const { t } = useTranslation(['privacy', 'errors']);
  const { formatDate } = useFormat();
  const state = useLocation().state as DeletionScheduledState | null;
  const [busy, setBusy] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!state) return <Navigate to={ROUTES.signIn} replace />;

  const cancel = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await cancelDeletion(state.cancelToken);
      setCancelled(true);
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    } finally {
      setBusy(false);
    }
  };

  const title = cancelled
    ? t('deletionLink.cancelledTitle')
    : t('deletionScheduled.title', { date: formatDate(new Date(state.purgeAfter), 'long') });
  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-4 py-10">
      <PageMeta title={title} />
      <CalendarClockIcon className="size-8 text-muted-foreground" aria-hidden />
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {cancelled ? (
        <>
          <p>{t('deletionLink.cancelledText')}</p>
          <Link to={ROUTES.signIn} className={buttonVariants({ className: 'self-start' })}>
            {t('deletionLink.signIn')}
          </Link>
        </>
      ) : (
        <>
          <p>{t('deletionScheduled.text')}</p>
          {problem && (
            <p role="alert" className="text-destructive">
              {problem}
            </p>
          )}
          <Button className="self-start" onClick={() => void cancel()} disabled={busy}>
            {t('deletionLink.cancelButton')}
          </Button>
        </>
      )}
    </section>
  );
}
