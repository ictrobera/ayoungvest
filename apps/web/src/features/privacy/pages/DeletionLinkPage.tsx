import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { cancelDeletion, confirmDeletion } from '../api';

import { ROUTES } from '@/app/routes';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { useFormat } from '@/shared/lib/useFormat';
import { Button, buttonVariants } from '@/shared/ui/button';

// The two email links of an account deletion (PP1.12-S06b; PRF-08; D-554): /account/delete-confirm
// and /account/delete-cancel. Each waits for a click, so a link scanner opening the page changes
// nothing; the token leaves the address bar at once. Confirming signs the person out everywhere.

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const DESTRUCTIVE = 'destructive' as const;

function useLinkToken(): string | null {
  const [token] = useState(() => {
    const value = new URLSearchParams(window.location.search).get('token');
    return value && TOKEN.test(value) ? value : null;
  });
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);
  return token;
}

function LinkPage({
  title,
  text,
  button,
  destructive,
  act,
  failedLink,
}: {
  title: string;
  text: string;
  button: string;
  destructive: boolean;
  act: (token: string) => Promise<{ title: string; text: string }>;
  failedLink: { to: string; label: string };
}) {
  const { t } = useTranslation(['privacy', 'errors']);
  const token = useLinkToken();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ title: string; text: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(token ? null : t('deletionLink.noLink'));

  const run = async () => {
    if (!token) return;
    setBusy(true);
    setProblem(null);
    try {
      setResult(await act(token));
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-4 py-10">
      <PageMeta title={result?.title ?? title} />
      <h1 className="text-2xl font-semibold tracking-tight">{result?.title ?? title}</h1>
      {result ? (
        <>
          <p>{result.text}</p>
          <Link to={ROUTES.signIn} className={buttonVariants({ className: 'self-start' })}>
            {t('deletionLink.signIn')}
          </Link>
        </>
      ) : (
        <>
          <p>{text}</p>
          {problem && (
            <div role="alert" className="flex flex-col gap-2">
              <p className="text-destructive">{problem}</p>
              <Link to={failedLink.to} className="self-start underline">
                {failedLink.label}
              </Link>
            </div>
          )}
          {token && (
            <Button
              className="self-start"
              {...(destructive ? { variant: DESTRUCTIVE } : {})}
              onClick={() => void run()}
              disabled={busy}
            >
              {button}
            </Button>
          )}
        </>
      )}
    </section>
  );
}

export function DeleteConfirmPage() {
  const { t } = useTranslation('privacy');
  const { formatDate } = useFormat();
  const queryClient = useQueryClient();
  return (
    <LinkPage
      title={t('deletionLink.confirmTitle')}
      text={t('deletionLink.confirmText')}
      button={t('deletionLink.confirmButton')}
      destructive
      failedLink={{ to: ROUTES.deleteAccount, label: t('deletionLink.startAgain') }}
      act={async (token) => {
        const { purgeAfter } = await confirmDeletion(token);
        await queryClient.invalidateQueries({ queryKey: keys.session() }); // signed out everywhere
        return {
          title: t('deletionLink.scheduledTitle', {
            date: formatDate(new Date(purgeAfter), 'long'),
          }),
          text: t('deletionLink.scheduledText'),
        };
      }}
    />
  );
}

export function CancelDeletionPage() {
  const { t } = useTranslation('privacy');
  return (
    <LinkPage
      title={t('deletionLink.cancelTitle')}
      text={t('deletionLink.cancelText')}
      button={t('deletionLink.cancelButton')}
      destructive={false}
      failedLink={{ to: ROUTES.signIn, label: t('deletionLink.signIn') }}
      act={async (token) => {
        await cancelDeletion(token);
        return { title: t('deletionLink.cancelledTitle'), text: t('deletionLink.cancelledText') };
      }}
    />
  );
}
