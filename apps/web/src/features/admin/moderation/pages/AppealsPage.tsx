import type { ModerationAppealDto } from '@ayoungvest/shared';
import { useQuery } from '@tanstack/react-query';
import { ScaleIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { listAppeals, listSelfReviews } from '../api';
import { DecideAppealDialog } from '../components/DecideAppealDialog';
import { ModerationTabs } from '../components/ModerationTabs';

import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { ToggleChip } from '@/shared/components/TagPicker';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';

// Moderation → Appeals and → Self-reviews (PP1.11-S09a; TRS-05; D-491, D-493, D-505): the open
// appeals the viewer may decide (never their own action, except a lone admin's self-review),
// overdue first; decided ones newest first; admins also list the self-reviews.

const OPEN = 'open';
const DECIDED = 'decided';

export function AppealsPage() {
  const { t } = useTranslation('admin');
  const [status, setStatus] = useState<'open' | 'decided'>(OPEN);
  const query = useQuery({
    queryKey: keys.admin.appeals(status),
    queryFn: () => listAppeals(status),
  });
  return (
    <Layout title={t('admin:moderation.appeals.title')} intro={t('admin:moderation.appeals.intro')}>
      <div role="group" aria-label={t('admin:moderation.statusLabel')} className="flex gap-2">
        {([OPEN, DECIDED] as const).map((s) => (
          <ToggleChip key={s} pressed={status === s} onToggle={() => setStatus(s)}>
            {t(`admin:moderation.appeals.statuses.${s}`)}
          </ToggleChip>
        ))}
      </div>
      <AppealList query={query} />
    </Layout>
  );
}

export function SelfReviewsPage() {
  const { t } = useTranslation('admin');
  const query = useQuery({ queryKey: keys.admin.selfReviews(), queryFn: listSelfReviews });
  return (
    <Layout
      title={t('admin:moderation.selfReviews.title')}
      intro={t('admin:moderation.selfReviews.intro')}
    >
      <AppealList query={query} />
    </Layout>
  );
}

function Layout({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <PageMeta title={title} />
      <ModerationTabs />
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-muted-foreground">{intro}</p>
      {children}
    </section>
  );
}

function AppealList({ query }: { query: ReturnType<typeof useQuery<ModerationAppealDto[]>> }) {
  const { t } = useTranslation('admin');
  const [deciding, setDeciding] = useState<ModerationAppealDto | null>(null);
  return (
    <>
      <QueryBoundary
        query={query}
        isEmpty={(rows) => rows.length === 0}
        empty={{
          icon: ScaleIcon,
          title: t('admin:moderation.appeals.emptyTitle'),
          description: t('admin:moderation.appeals.emptyText'),
        }}
      >
        {(rows) => (
          <ul className="flex flex-col divide-y rounded-md border">
            {rows.map((a) => (
              <AppealRow key={a.id} appeal={a} onDecide={() => setDeciding(a)} />
            ))}
          </ul>
        )}
      </QueryBoundary>
      {deciding && <DecideAppealDialog appeal={deciding} onClose={() => setDeciding(null)} />}
    </>
  );
}

function AppealRow({ appeal, onDecide }: { appeal: ModerationAppealDto; onDecide: () => void }) {
  const { t } = useTranslation(['admin', 'moderation']);
  const { formatRelative } = useFormat();
  const { action } = appeal;
  return (
    <li className="flex flex-col gap-1 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">
          {t('admin:moderation.appeals.against', {
            action: t(`moderation:actions.${action.action}`),
            item: t(`moderation:itemTypes.${action.targetType}`),
          })}
        </span>
        {appeal.overdue && <Badge variant="outline">{t('admin:moderation.overdue')}</Badge>}
        {appeal.selfReview && (
          <Badge variant="secondary">{t('admin:moderation.appeals.self')}</Badge>
        )}
        {appeal.status !== 'open' && (
          <Badge variant="secondary">
            {t(`admin:moderation.appeals.outcome.${appeal.status}`)}
          </Badge>
        )}
      </div>
      <p className="line-clamp-2 text-sm break-words">{appeal.message}</p>
      <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
        {action.reasonCode && <span>{t(`moderation:reasons.${action.reasonCode}.label`)}</span>}
        <span>
          {appeal.status === 'open'
            ? t('admin:moderation.due', { when: formatRelative(new Date(appeal.reviewDueAt)) })
            : t('admin:moderation.closed', {
                when: formatRelative(new Date(appeal.decidedAt ?? appeal.createdAt)),
              })}
        </span>
        {action.caseId && (
          <Link to={`/admin/moderation/cases/${action.caseId}`} className="underline">
            {t('admin:moderation.appeals.openCase')}
          </Link>
        )}
      </p>
      {appeal.status === 'open' && (
        <Button type="button" variant="outline" className="mt-1 self-start" onClick={onDecide}>
          {t('admin:moderation.appeals.decide')}
        </Button>
      )}
    </li>
  );
}
