import { DATA_REQUEST_TYPES, type DataRequestDto } from '@ayoungvest/shared';
import { useQueryClient } from '@tanstack/react-query';
import { InboxIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { createDataRequest } from '../api';
import { useDataRequests } from '../hooks';

import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';
import { Textarea } from '@/shared/ui/textarea';

// Settings → Data requests (PP1.12-S07a; SRS §5.3; D-545): ask to restrict, object, correct or
// something else in writing (5 a day), and follow each request with its due date and our answer.

type Type = (typeof DATA_REQUEST_TYPES)[number];

function RequestForm() {
  const { t } = useTranslation(['privacy', 'errors']);
  const queryClient = useQueryClient();
  const detailsId = useId();
  const [type, setType] = useState<Type>('restrict');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const send = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await createDataRequest({ type, details });
      setDetails('');
      setMessage({ ok: true, text: t('requests.sent') });
      await queryClient.invalidateQueries({ queryKey: keys.privacy.requests() });
    } catch (error) {
      const { key, values } = errorMessage(error);
      setMessage({ ok: false, text: t(key, values ?? {}) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-4 rounded-md border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-medium">{t('requests.typeLabel')}</legend>
        <RadioGroup value={type} onValueChange={(v) => setType(v as Type)}>
          {DATA_REQUEST_TYPES.map((value) => (
            <div key={value} className="flex min-h-11 items-center gap-3">
              <RadioGroupItem id={`${detailsId}-${value}`} value={value} />
              <Label htmlFor={`${detailsId}-${value}`} className="font-normal">
                {t(`requests.types.${value}`)}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </fieldset>
      <div className="flex flex-col gap-2">
        <Label htmlFor={detailsId}>{t('requests.detailsLabel')}</Label>
        <Textarea
          id={detailsId}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          maxLength={2000}
          aria-describedby={`${detailsId}-hint`}
          rows={5}
        />
        <p id={`${detailsId}-hint`} className="text-sm text-muted-foreground">
          {t('requests.detailsHint')}
        </p>
      </div>
      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={message.ok ? '' : 'text-destructive'}>
          {message.text}
        </p>
      )}
      <Button type="submit" className="self-start" disabled={busy || details.trim().length < 10}>
        {t('requests.submit')}
      </Button>
    </form>
  );
}

function RequestList({ requests }: { requests: DataRequestDto[] }) {
  const { t } = useTranslation('privacy');
  const { formatDate } = useFormat();
  return (
    <ul className="flex flex-col divide-y rounded-md border">
      {requests.map((r) => (
        <li key={r.id} className="flex flex-col gap-1 px-4 py-3">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{t(`requests.types.${r.type}`)}</span>
            <Badge
              variant={r.status === 'open' || r.status === 'in_progress' ? 'outline' : 'secondary'}
            >
              {t(`requests.status.${r.status}`)}
            </Badge>
          </span>
          {(r.status === 'open' || r.status === 'in_progress') && (
            <span className="text-sm text-muted-foreground">
              {t('requests.due', { date: formatDate(new Date(r.dueAt)) })}
            </span>
          )}
          {r.resolution && (
            <span className="break-words">
              {t('requests.answer', { resolution: r.resolution })}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function DataRequestsPage() {
  const { t } = useTranslation('privacy');
  const query = useDataRequests();
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-6">
      <PageMeta title={t('requests.title')} />
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('requests.title')}</h1>
        <p className="text-muted-foreground">{t('requests.intro')}</p>
      </div>
      <RequestForm />
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t('requests.listTitle')}</h2>
        <QueryBoundary
          query={query}
          isEmpty={(data) => data.length === 0}
          empty={{
            icon: InboxIcon,
            title: t('requests.emptyTitle'),
            description: t('requests.emptyText'),
          }}
        >
          {(data) => <RequestList requests={data} />}
        </QueryBoundary>
      </section>
    </section>
  );
}
