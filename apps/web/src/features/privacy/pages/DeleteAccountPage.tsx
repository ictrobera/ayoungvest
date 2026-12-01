import type { DeletionPreviewDto } from '@ayoungvest/shared';
import { MailIcon } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { requestDeletion } from '../api';
import { UpdatesPicker } from '../components/UpdatesPicker';
import { useDeletionPreview } from '../hooks';

import { ROUTES } from '@/app/routes';
import { ReauthCancelledError, useReauth } from '@/features/auth/useReauth';
import { errorMessage } from '@/shared/api/error-messages';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

// Settings → Delete account (PP1.12-S06a; PRF-08, LEG-01; D-c, D-d, A-6, D-552): what is deleted,
// what passes to the team, what stays and why; the updates to delete; the hosting-consent
// withdrawal; then typing the confirmation word and the password (re-authentication). The email
// link confirms (S06b). The "download your data first" link opens the export page (S07a).

const DESTRUCTIVE = 'destructive' as const;
const OFF = 'off' as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Preview({ preview }: { preview: DeletionPreviewDto }) {
  const { t } = useTranslation(['privacy', 'errors']);
  const { withReauth, dialog } = useReauth();
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const wordId = useId();
  const word = t('deleteAccount.confirmWord');
  const grace = { count: preview.graceDays };

  if (sent) {
    return (
      <div role="status" className="flex flex-col items-start gap-2 rounded-md border p-4">
        <MailIcon aria-hidden className="size-6" />
        <h2 className="text-lg font-semibold">{t('deleteAccount.checkEmailTitle')}</h2>
        <p>{t('deleteAccount.checkEmail')}</p>
      </div>
    );
  }

  const submit = async () => {
    setProblem(null);
    if (typed.trim() !== word) {
      setProblem(t('deleteAccount.typeWrong', { word }));
      return;
    }
    setBusy(true);
    try {
      const all = preview.updates.length > 0 && chosen.size === preview.updates.length;
      await withReauth(() =>
        requestDeletion({ deleteUpdateIds: [...chosen], deleteAllUpdates: all }),
      );
      setSent(true);
    } catch (error) {
      if (!(error instanceof ReauthCancelledError)) {
        const { key, values } = errorMessage(error);
        setProblem(t(key, values ?? {}));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {dialog}
      <Section title={t('deleteAccount.graceTitle', grace)}>
        <p>{t('deleteAccount.grace', grace)}</p>
      </Section>
      <Section title={t('deleteAccount.deletedTitle')}>
        <ul className="list-disc ps-6">
          <li>{t('deleteAccount.deletedProfile')}</li>
          <li>{t('deleteAccount.deletedContent')}</li>
          <li>{t('deleteAccount.deletedNetwork')}</li>
          <li>{t('deleteAccount.deletedNotifications')}</li>
          <li>{t('deleteAccount.deletedSaved')}</li>
        </ul>
      </Section>
      {preview.soloProjects.length > 0 && (
        <Section title={t('deleteAccount.soloTitle')}>
          <p className="text-muted-foreground">{t('deleteAccount.soloHint')}</p>
          <ul className="list-disc ps-6">
            {preview.soloProjects.map((p) => (
              <li key={p.id} className="break-words">
                {p.title}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {preview.sharedProjects.length > 0 && (
        <Section title={t('deleteAccount.sharedTitle')}>
          <ul className="flex flex-col gap-2">
            {preview.sharedProjects.map((p) => (
              <li key={p.id} className="flex flex-col">
                <span className="font-medium break-words">{p.title}</span>
                <span className="text-muted-foreground">
                  {p.outcome.kind === 'archive'
                    ? t('deleteAccount.sharedArchive')
                    : p.outcome.newOwnerName
                      ? t('deleteAccount.sharedTransfer', { name: p.outcome.newOwnerName })
                      : t('deleteAccount.sharedTransferUnnamed')}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {preview.updates.length > 0 && (
        <Section title={t('deleteAccount.updatesTitle')}>
          <p className="text-muted-foreground">{t('deleteAccount.updatesHint')}</p>
          <UpdatesPicker updates={preview.updates} chosen={chosen} onChange={setChosen} />
        </Section>
      )}
      <Section title={t('deleteAccount.exportTitle')}>
        <p>{t('deleteAccount.exportText')}</p>
        <Link to={ROUTES.dataExport} className="inline-flex min-h-11 items-center underline">
          {t('deleteAccount.exportLink')}
        </Link>
      </Section>
      <Section title={t('deleteAccount.keptTitle')}>
        <p>{t('deleteAccount.kept')}</p>
        {preview.underReview && <p>{t('deleteAccount.underReview')}</p>}
      </Section>
      <Section title={t('deleteAccount.consentTitle')}>
        <p>{t('deleteAccount.consent')}</p>
        <Link to={ROUTES.legalPrivacy} className="inline-flex min-h-11 items-center underline">
          {t('deleteAccount.privacyLink')}
        </Link>
      </Section>
      <Section title={t('deleteAccount.confirmTitle')}>
        <div className="flex flex-col gap-2">
          <Label htmlFor={wordId}>{t('deleteAccount.typeLabel', { word })}</Label>
          <Input
            id={wordId}
            value={typed}
            autoComplete={OFF}
            onChange={(e) => setTyped(e.target.value)}
            aria-invalid={problem !== null}
            className="max-w-xs"
          />
        </div>
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
        <div>
          <Button variant={DESTRUCTIVE} onClick={() => void submit()} disabled={busy}>
            {t('deleteAccount.submit')}
          </Button>
        </div>
      </Section>
    </div>
  );
}

export function DeleteAccountPage() {
  const { t } = useTranslation('privacy');
  const query = useDeletionPreview();
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-4 py-6">
      <PageMeta title={t('deleteAccount.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('deleteAccount.title')}</h1>
      <p className="text-muted-foreground">{t('deleteAccount.intro')}</p>
      <QueryBoundary query={query}>{(preview) => <Preview preview={preview} />}</QueryBoundary>
    </section>
  );
}
