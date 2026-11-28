import type { ModerationActionDto, ModerationCaseDetailDto } from '@ayoungvest/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeftIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { getCase } from '../api';
import { ActionForm } from '../components/ActionForm';
import { RevisionsDialog } from '../components/RevisionsDialog';

import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';

// /admin/moderation/cases/:id (PP1.11-S08b; TRS-03, TRS-04; D-501): one case for moderators,
// admins and curators (their curation cases; the server checks). Every reported version with its
// evidence images (links last 5 minutes), earlier versions on request (audited), the reports, the
// actions on the case, and the owner's history in the warning window by reason group. Opening the
// case is audited. An open case has the action form (S08c); a listing links to its editor.

const CURATION = 'curation';
const ADMIN = 'admin';

export function CaseDetailPage() {
  const { t } = useTranslation('admin');
  const { id = '' } = useParams();
  const query = useQuery({ queryKey: keys.admin.case(id), queryFn: () => getCase(id) });
  const queue = query.data?.queue;
  const back =
    queue === CURATION
      ? '/admin/opportunities/reports'
      : queue === ADMIN
        ? '/admin/moderation?queue=admin'
        : '/admin/moderation';
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Link
        to={back}
        className="inline-flex min-h-11 items-center gap-2 self-start text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden />
        {t('admin:moderation.case.back')}
      </Link>
      <QueryBoundary query={query}>{(item) => <CaseDetail item={item} />}</QueryBoundary>
    </section>
  );
}

function CaseDetail({ item }: { item: ModerationCaseDetailDto }) {
  const { t } = useTranslation(['admin', 'moderation']);
  const { formatDate, formatRelative } = useFormat();
  const title = t('admin:moderation.case.title', {
    item: t(`moderation:itemTypes.${item.targetType}`),
  });
  return (
    <>
      <PageMeta title={title} />
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {item.urgent && <Badge variant="destructive">{t('admin:moderation.urgent')}</Badge>}
          {item.overdue && <Badge variant="outline">{t('admin:moderation.overdue')}</Badge>}
          <span>
            {t('admin:moderation.opened', { when: formatRelative(new Date(item.openedAt)) })}
          </span>
          {item.status === 'open' && item.reviewDueAt && (
            <span>
              {t('admin:moderation.due', { when: formatRelative(new Date(item.reviewDueAt)) })}
            </span>
          )}
          {item.resolvedAt && (
            <span>
              {t('admin:moderation.closed', { when: formatRelative(new Date(item.resolvedAt)) })}
            </span>
          )}
        </p>
        {item.owner && (
          <p className="text-sm">
            <Link to={`/admin/users/${item.owner.id}`} className="underline">
              {t('admin:moderation.owner', {
                name: item.owner.displayName ?? t('admin:moderation.noName'),
                role: t(`admin:roles.${item.owner.role}`),
              })}
            </Link>
            {item.owner.status !== 'active' &&
              ` · ${t(`admin:moderation.status.${item.owner.status}`)}`}
          </p>
        )}
      </header>

      {item.targetType === 'opportunity' && (
        <Link to={`/admin/opportunities/${item.targetId}`} className="self-start text-sm underline">
          {t('admin:moderation.case.editListing')}
        </Link>
      )}

      <Part title={t('admin:moderation.case.versions')}>
        {item.snapshots.map((s) => (
          <article key={s.id} className="flex flex-col gap-2 rounded-md border p-4">
            <p className="text-xs text-muted-foreground">
              {t('admin:moderation.case.reported', { date: formatDate(new Date(s.createdAt)) })}
            </p>
            {s.title && <p className="font-medium break-words">{s.title}</p>}
            <p className="text-sm break-words whitespace-pre-wrap">{s.text}</p>
            {s.links.length > 0 && (
              <ul className="text-sm break-all text-muted-foreground">
                {s.links.map((link) => (
                  <li key={link}>{link}</li>
                ))}
              </ul>
            )}
            {s.images.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {s.images.map((src, i) => (
                  <li key={src}>
                    <a href={src} target="_blank" rel="noopener noreferrer">
                      <img
                        src={src}
                        alt={t('admin:moderation.case.image', { n: i + 1 })}
                        className="size-24 rounded-md border object-cover"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))}
        {item.revisionsHref && <RevisionsDialog href={item.revisionsHref} />}
      </Part>

      <Part title={t('admin:moderation.reports', { count: item.reports.length })}>
        <ul className="flex flex-col divide-y rounded-md border">
          {item.reports.map((r) => (
            <li key={r.id} className="flex flex-col gap-1 px-4 py-3 text-sm">
              <span className="font-medium">{t(`moderation:reasons.${r.reason}.label`)}</span>
              {r.details && <span className="break-words whitespace-pre-wrap">{r.details}</span>}
              <span className="text-muted-foreground">
                {formatDate(new Date(r.createdAt))}
                {r.reporterId && (
                  <>
                    {' · '}
                    <Link to={`/admin/users/${r.reporterId}`} className="underline">
                      {t('admin:moderation.case.reporter')}
                    </Link>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Part>

      {item.actions.length > 0 && (
        <Part title={t('admin:moderation.case.actions')}>
          <ActionList actions={item.actions} />
        </Part>
      )}

      {item.owner && (
        <Part title={t('admin:moderation.case.history')}>
          <p className="text-sm text-muted-foreground">
            {t('admin:moderation.case.warnings', { count: item.warnings })}
          </p>
          {item.history.map((g) => (
            <div key={g.group} className="flex flex-col gap-1">
              <h3 className="text-sm font-medium">{t(`moderation:groups.${g.group}`)}</h3>
              <ActionList actions={g.actions} />
            </div>
          ))}
        </Part>
      )}

      {/* Last, after the evidence and the history (read first, then decide). */}
      {item.status === 'open' && <ActionForm item={item} />}
    </>
  );
}

function ActionList({ actions }: { actions: ModerationActionDto[] }) {
  const { t } = useTranslation(['admin', 'moderation']);
  const { formatDate } = useFormat();
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {actions.map((a) => (
        <li key={a.id} className="flex flex-wrap gap-x-2">
          <span className="font-medium">{t(`moderation:actions.${a.action}`)}</span>
          <span className="text-muted-foreground">
            {[
              a.reasonCode && t(`moderation:reasons.${a.reasonCode}.label`),
              t(`admin:roles.${a.actorRole}`),
              formatDate(new Date(a.createdAt)),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {a.reversed && <Badge variant="outline">{t('admin:moderation.case.reversed')}</Badge>}
          <span className="w-full break-words text-muted-foreground">{a.reason}</span>
        </li>
      ))}
    </ul>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
