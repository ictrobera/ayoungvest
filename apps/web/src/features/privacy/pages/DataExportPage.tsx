import type { DataExportDto } from '@ayoungvest/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { exportDownloadUrl, requestExport } from '../api';
import { useExports } from '../hooks';

import { ReauthCancelledError, useReauth } from '@/features/auth/useReauth';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Button, buttonVariants } from '@/shared/ui/button';

// Settings → Download your data (PP1.12-S07a; PRF-09; D-540–D-542): ask for a copy (password
// re-entered), watch it being prepared (the page refreshes every 5 seconds; an email says when it's
// ready), download it while signed in until it expires; a failed copy can be asked for again.

function Current({ latest }: { latest: DataExportDto | undefined }) {
  const { t } = useTranslation('privacy');
  const { formatDate } = useFormat();
  if (!latest) return null;
  if (latest.status === 'queued' || latest.status === 'running') {
    return <p role="status">{t('export.preparing')}</p>;
  }
  if (latest.status === 'ready' && latest.expiresAt) {
    return (
      <div className="flex flex-col gap-2">
        <p>{t('export.ready', { date: formatDate(new Date(latest.expiresAt), 'long') })}</p>
        <a
          href={exportDownloadUrl(latest.id)}
          className={buttonVariants({ className: 'self-start' })}
        >
          {t('export.download')}
        </a>
      </div>
    );
  }
  return <p>{t(latest.status === 'failed' ? 'export.failed' : 'export.expired')}</p>;
}

function Exports({ exports }: { exports: DataExportDto[] }) {
  const { t } = useTranslation(['privacy', 'errors']);
  const { formatDate } = useFormat();
  const queryClient = useQueryClient();
  const { withReauth, dialog } = useReauth();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const latest = exports[0];
  const active = latest && ['queued', 'running', 'ready'].includes(latest.status);

  const ask = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await withReauth(requestExport);
      await queryClient.invalidateQueries({ queryKey: keys.privacy.exports() });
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
    <div className="flex flex-col gap-4">
      {dialog}
      <Current latest={latest} />
      {!active && (
        <div className="flex flex-col gap-1">
          <Button className="self-start" onClick={() => void ask()} disabled={busy}>
            {t('export.ask')}
          </Button>
          <p className="text-sm text-muted-foreground">{t('export.oncePerDay')}</p>
        </div>
      )}
      {problem && (
        <p role="alert" className="text-destructive">
          {problem}
        </p>
      )}
      {exports.length > 1 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{t('export.history')}</h2>
          <ul className="flex flex-col divide-y rounded-md border">
            {exports.slice(1).map((e) => (
              <li key={e.id} className="px-4 py-3 text-sm text-muted-foreground">
                {t('export.requested', { date: formatDate(new Date(e.requestedAt)) })}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function DataExportPage() {
  const { t } = useTranslation('privacy');
  const query = useExports();
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-4 py-6">
      <PageMeta title={t('export.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('export.title')}</h1>
      <p className="text-muted-foreground">{t('export.intro')}</p>
      <QueryBoundary query={query}>{(data) => <Exports exports={data} />}</QueryBoundary>
    </section>
  );
}
