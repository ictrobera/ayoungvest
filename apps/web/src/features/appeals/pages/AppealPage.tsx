import { limits, type AppealContextDto } from '@ayoungvest/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';

import { getAppealContext, sendAppeal, type AppealKey } from '../api';

import { ROUTES } from '@/app/routes';
import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';

// /appeals/:actionId (signed in) and /appeal?token= (the emailed single-use link; PP1.11-S10a;
// TRS-05; D-e, D-491, D-511): what was decided and why (the reason in plain words), until when it
// can be appealed, the version moderators reviewed for hidden or removed content (read only: not
// selectable, no share, A-11), the appeal (10–2,000 characters), and then the confirmation with
// the timing. Already appealed, too late or not appealable: said plainly, no form.

const MIN = 10;
const LONG = 'long';
const TOKEN_INVALID = 'TOKEN_INVALID';
const MAX = limits.moderation.appealMessageMax;

export function AppealPage() {
  const { t } = useTranslation(['moderation', 'errors']);
  const { actionId } = useParams();
  const [params] = useSearchParams();
  const token = params.get('token');
  const key: AppealKey | null = actionId ? { actionId } : token ? { token } : null;
  const query = useQuery({
    queryKey: ['appeal-context', key],
    queryFn: () => getAppealContext(key!),
    enabled: key !== null,
    retry: false,
    gcTime: 0, // the token is single-use; never kept around
  });
  return (
    <section className="mx-auto flex w-full max-w-xl flex-col gap-4 py-8">
      <PageMeta title={t('moderation:appeal.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('moderation:appeal.title')}</h1>
      {key === null ? (
        <p>{t('moderation:appeal.badLink')}</p>
      ) : isApiError(query.error) && query.error.code === TOKEN_INVALID ? (
        <p role="status">{t('moderation:appeal.linkUsed')}</p>
      ) : (
        <QueryBoundary query={query}>
          {(context) => <Appeal appealKey={key} context={context} signedOut={!actionId} />}
        </QueryBoundary>
      )}
    </section>
  );
}

function Appeal({
  appealKey,
  context,
  signedOut,
}: {
  appealKey: AppealKey;
  context: AppealContextDto;
  signedOut: boolean;
}) {
  const { t } = useTranslation(['moderation', 'errors', 'common']);
  const { formatDate, formatTime } = useFormat();
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const decided = new Date(context.createdAt);
  const deadline = new Date(context.appealableUntil);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setProblem(null);
    setBusy(true);
    try {
      await sendAppeal(appealKey, message.trim());
      setSent(true);
    } catch (error) {
      if (isApiError(error) && error.code === TOKEN_INVALID) {
        setProblem(t('moderation:appeal.linkUsed'));
      } else {
        const { key, values } = errorMessage(error);
        setProblem(t(key, values ?? {}));
      }
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <p role="status" className="rounded-md border p-4">
        {t(signedOut ? 'moderation:appeal.sentEmail' : 'moderation:appeal.sentSignedIn')}
      </p>
    );
  }
  return (
    <>
      <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[auto_1fr]">
        <dt className="text-muted-foreground">{t('moderation:appeal.decision')}</dt>
        <dd>
          {t(`moderation:appeal.actions.${context.action}`, {
            date: context.until
              ? `${formatDate(new Date(context.until), LONG)} ${formatTime(new Date(context.until))}`
              : '',
          })}
        </dd>
        {context.reasonCode && (
          <>
            <dt className="text-muted-foreground">{t('moderation:appeal.reason')}</dt>
            <dd>{t(`moderation:reasons.${context.reasonCode}.label`)}</dd>
          </>
        )}
        <dt className="text-muted-foreground">{t('moderation:appeal.on')}</dt>
        <dd>{formatDate(decided, LONG)}</dd>
      </dl>
      {context.snapshot && (
        <figure className="flex flex-col gap-2 rounded-md border p-4 select-none">
          <figcaption className="text-sm text-muted-foreground">
            {t('moderation:appeal.reviewed')}
          </figcaption>
          {context.snapshot.title && <p className="font-medium">{context.snapshot.title}</p>}
          <p className="text-sm break-words whitespace-pre-wrap">{context.snapshot.text}</p>
        </figure>
      )}
      <Link to={ROUTES.legalConduct} className="self-start text-sm underline">
        {t('moderation:appeal.conduct')}
      </Link>
      {context.eligible ? (
        <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            {t('moderation:appeal.until', { date: formatDate(deadline, LONG) })}
          </p>
          <Label htmlFor="appeal-message">{t('moderation:appeal.message')}</Label>
          <Textarea
            id="appeal-message"
            rows={6}
            maxLength={MAX}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
          <p className="text-sm text-muted-foreground">
            {t('moderation:report.detailsCount', { used: message.length, max: MAX })}
          </p>
          <div role="alert" className="text-sm text-destructive empty:hidden">
            {problem}
          </div>
          <Button
            type="submit"
            className="self-start"
            disabled={busy || message.trim().length < MIN}
          >
            {t('moderation:appeal.send')}
          </Button>
        </form>
      ) : (
        <p role="status" className="rounded-md border p-4">
          {t(`moderation:appeal.refusals.${context.refusal ?? 'NOT_APPEALABLE'}`)}
        </p>
      )}
    </>
  );
}
