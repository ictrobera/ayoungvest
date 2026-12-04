import type { AuditEvent } from '@ayoungvest/shared';
import { AlertTriangleIcon, BugIcon, ScrollTextIcon, ShieldCheckIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import type { AuditFilters } from '../../api';
import {
  useAuditEvents,
  useSendTestError,
  useSystemStatus,
  useVerifyAuditChain,
} from '../../hooks';

import { errorReporting } from '@/features/error-reporting/error-reporting';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

// /admin/audit (PP1.2-S03, TRS-06): admins browse, filter and (PP1.2-S04, D-254) verify the audit
// log. Filters live in the URL, so a filtered view can be shared. Names are current; erased
// accounts show "Deleted user" (D-251 A-4). A dead-letter warning appears only when there is one
// (D-253). "Send a test error" (PP1.14-S00b, D-592) is the D-172 check of error tracking.

const FILTERS = ['actorId', 'targetType', 'targetId', 'action'] as const;

export function AuditLogPage() {
  const { t } = useTranslation(['admin']);
  const [params, setParams] = useSearchParams();
  const filters: AuditFilters = Object.fromEntries(
    FILTERS.map((name) => [name, params.get(name) ?? '']),
  );
  const query = useAuditEvents(filters);

  return (
    <section className="mx-auto w-full max-w-6xl">
      <PageMeta title={t('admin:audit.title')} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('admin:audit.title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('admin:audit.intro')}</p>
        </div>
        <div className="flex flex-wrap items-start gap-4">
          <VerifyChain />
          <TestError />
        </div>
      </div>
      <DeadLetterNotice />
      <FilterForm
        // A new form when the URL changes (e.g. Clear), so the fields show the applied filters.
        key={params.toString()}
        initial={filters}
        onApply={(next) =>
          setParams(Object.fromEntries(Object.entries(next).filter(([, value]) => value)))
        }
      />
      <div className="mt-6">
        <QueryBoundary
          query={query}
          isEmpty={(data) => data.pages.every((page) => page.data.length === 0)}
          empty={{
            icon: ScrollTextIcon,
            title: t('admin:audit.empty.title'),
            description: t('admin:audit.empty.text'),
          }}
        >
          {(data) => (
            <>
              <AuditTable events={data.pages.flatMap((page) => page.data)} />
              {query.hasNextPage && (
                <Button
                  variant="outline"
                  className="mt-4"
                  disabled={query.isFetchingNextPage}
                  onClick={() => void query.fetchNextPage()}
                >
                  {t('admin:audit.loadMore')}
                </Button>
              )}
            </>
          )}
        </QueryBoundary>
      </div>
    </section>
  );
}

function FilterForm({
  initial,
  onApply,
}: {
  initial: AuditFilters;
  onApply: (filters: AuditFilters) => void;
}) {
  const { t } = useTranslation(['admin']);
  const [values, setValues] = useState(initial);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onApply(Object.fromEntries(FILTERS.map((name) => [name, values[name]?.trim() ?? ''])));
  };
  return (
    <form onSubmit={submit} className="mt-6 rounded-md border p-4">
      <fieldset>
        <legend className="text-sm font-medium">{t('admin:audit.filters.legend')}</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FILTERS.map((name) => (
            <div key={name} className="flex flex-col gap-1.5">
              <Label htmlFor={`audit-${name}`}>{t(`admin:audit.filters.${name}`)}</Label>
              <Input
                id={`audit-${name}`}
                value={values[name] ?? ''}
                onChange={(event) => setValues({ ...values, [name]: event.target.value })}
                autoComplete="off"
              />
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="submit">{t('admin:audit.filters.apply')}</Button>
          <Button type="button" variant="outline" onClick={() => onApply({})}>
            {t('admin:audit.filters.clear')}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

function AuditTable({ events }: { events: AuditEvent[] }) {
  const { t } = useTranslation(['admin']);
  const { formatDate, formatTime } = useFormat();
  const columns = ['time', 'actor', 'action', 'target', 'reason', 'details'] as const;
  return (
    // Wide content scrolls inside its box, never the page (en-XA, phones).
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full min-w-[56rem] text-left text-sm">
        <thead className="bg-muted/50">
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-3 py-2 font-medium">
                {t(`admin:audit.columns.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {events.map((event) => (
            <tr key={event.seq} className="align-top">
              <td className="px-3 py-2 whitespace-nowrap">
                <span className="block">{formatDate(new Date(event.createdAt))}</span>
                <span className="block">{formatTime(new Date(event.createdAt))}</span>
                <span className="text-xs text-muted-foreground">#{event.seq}</span>
              </td>
              <td className="px-3 py-2">
                <span className="block">
                  {event.actor
                    ? (event.actor.displayName ?? t('admin:audit.deletedUser'))
                    : t('admin:audit.system')}
                </span>
                {/* The system has no role to show beside its name. */}
                {event.actor && (
                  <span className="text-xs text-muted-foreground">
                    {t(`admin:roles.${event.actorRole}`, { defaultValue: event.actorRole })}
                  </span>
                )}
              </td>
              <td className="px-3 py-2">
                <span className="block">
                  {t(`admin:audit.actions.${event.action}`, { defaultValue: event.action })}
                </span>
                <code className="text-xs text-muted-foreground">{event.action}</code>
              </td>
              <td className="px-3 py-2">
                <span className="block">
                  {t(`admin:audit.targetTypes.${event.target.type}`, {
                    defaultValue: event.target.type,
                  })}
                </span>
                <span className="text-xs break-all text-muted-foreground">
                  {event.target.type === 'user' && !event.target.label
                    ? `${t('admin:audit.deletedUser')} · ${event.target.id}`
                    : (event.target.label ?? event.target.id)}
                </span>
              </td>
              <td className="max-w-xs px-3 py-2 break-words">
                {event.reason ?? (
                  <span className="text-muted-foreground">{t('admin:audit.noReason')}</span>
                )}
              </td>
              <td className="px-3 py-2">
                <Metadata value={event.metadata} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Metadata({ value }: { value: unknown }) {
  const { t } = useTranslation(['admin']);
  const empty =
    value === null ||
    value === undefined ||
    (typeof value === 'object' && Object.keys(value).length === 0);
  if (empty) return <span className="text-muted-foreground">{t('admin:audit.noDetails')}</span>;
  return (
    <details>
      <summary className="min-h-11 cursor-pointer content-center text-primary">
        {t('admin:audit.showDetails')}
      </summary>
      <pre className="mt-1 max-w-sm overflow-x-auto rounded bg-muted p-2 text-xs">
        {JSON.stringify(value, null, 2)}
      </pre>
    </details>
  );
}

function VerifyChain() {
  const { t } = useTranslation(['admin']);
  const verify = useVerifyAuditChain();
  const result = verify.data;
  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <Button variant="outline" disabled={verify.isPending} onClick={() => verify.mutate()}>
        <ShieldCheckIcon aria-hidden />
        {verify.isPending ? t('admin:audit.verify.checking') : t('admin:audit.verify.button')}
      </Button>
      <p role="status" className="max-w-sm text-sm sm:text-right">
        {verify.isError && t('admin:audit.verify.failed')}
        {result?.valid === true && t('admin:audit.verify.valid', { count: result.checkedCount })}
        {result?.valid === false && (
          <span className="font-medium text-destructive">
            {t('admin:audit.verify.broken', { seq: result.firstBrokenSeq })}
          </span>
        )}
      </p>
    </div>
  );
}

function TestError() {
  const { t } = useTranslation(['admin']);
  const send = useSendTestError();
  const result = send.data;
  // When the server's test error was sent, the browser sends its own too, if web error reporting
  // is on (PP1.14-S09, D-602 Q-7).
  const sendBoth = () =>
    send.mutate(undefined, {
      onSuccess: ({ reported }) => {
        if (!reported) return;
        const error = new Error('Test error sent by an admin from the browser (D-172 check)');
        errorReporting.report(error, 'admin-test');
      },
    });
  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <Button variant="outline" disabled={send.isPending} onClick={sendBoth}>
        <BugIcon aria-hidden />
        {send.isPending ? t('admin:audit.testError.sending') : t('admin:audit.testError.button')}
      </Button>
      <p role="status" className="max-w-sm text-sm sm:text-right">
        {send.isError && t('admin:audit.testError.failed')}
        {result?.reported === true &&
          t(
            errorReporting.enabled
              ? 'admin:audit.testError.sentBoth'
              : 'admin:audit.testError.sent',
          )}
        {result?.reported === false && t('admin:audit.testError.off')}
      </p>
    </div>
  );
}

function DeadLetterNotice() {
  const { t } = useTranslation(['admin']);
  const { data } = useSystemStatus();
  if (!data || data.deadLetteredEvents === 0) return null;
  return (
    <div
      role="alert"
      className="mt-4 flex gap-3 rounded-md border border-destructive/50 p-4 text-sm"
    >
      <AlertTriangleIcon className="size-5 shrink-0 text-destructive" aria-hidden />
      <p>{t('admin:audit.deadLetters', { count: data.deadLetteredEvents })}</p>
    </div>
  );
}
