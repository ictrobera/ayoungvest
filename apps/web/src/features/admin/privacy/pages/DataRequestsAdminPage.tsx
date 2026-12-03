import type { AdminDataRequestDto } from '@ayoungvest/shared';
import { useQuery } from '@tanstack/react-query';
import { InboxIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { listDataRequests } from '../api';
import { DecideRequestDialog } from '../components/DecideRequestDialog';

import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { ToggleChip } from '@/shared/components/TagPicker';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';

// Admin → Data requests (PP1.12-S07b; SRS §5.3; D-545): the queue oldest due first, by status or
// only the overdue ones; who asked, what, the due date; "Answer" opens the decision.

const STATUSES = ['open', 'in_progress', 'completed', 'rejected'] as const;
type Status = (typeof STATUSES)[number];
const OPEN: Status = 'open';

export function DataRequestsAdminPage() {
  const { t } = useTranslation(['admin', 'privacy']);
  const { formatDate } = useFormat();
  const [status, setStatus] = useState<Status | null>(OPEN);
  // `?overdue=1` from the overdue notice (PP1.13-S04b) opens the overdue ones.
  const [params] = useSearchParams();
  const [overdue, setOverdue] = useState(() => params.get('overdue') === '1');
  const [deciding, setDeciding] = useState<AdminDataRequestDto | null>(null);
  const filters = { ...(status ? { status } : {}), overdue };
  const query = useQuery({
    queryKey: keys.admin.dataRequests({ status: status ?? 'all', overdue: String(overdue) }),
    queryFn: () => listDataRequests(filters),
  });

  return (
    <section className="flex flex-col gap-4">
      <PageMeta title={t('admin:privacy.requests.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('admin:privacy.requests.title')}</h1>
      <p className="text-muted-foreground">{t('admin:privacy.requests.intro')}</p>
      <div
        role="group"
        aria-label={t('admin:privacy.requests.statusLabel')}
        className="flex flex-wrap gap-2"
      >
        <ToggleChip pressed={status === null} onToggle={() => setStatus(null)}>
          {t('admin:privacy.requests.all')}
        </ToggleChip>
        {STATUSES.map((s) => (
          <ToggleChip key={s} pressed={status === s} onToggle={() => setStatus(s)}>
            {t(`privacy:requests.status.${s}`)}
          </ToggleChip>
        ))}
        <ToggleChip pressed={overdue} onToggle={() => setOverdue(!overdue)}>
          {t('admin:privacy.requests.overdueOnly')}
        </ToggleChip>
      </div>
      <QueryBoundary
        query={query}
        isEmpty={(data) => data.data.length === 0}
        empty={{
          icon: InboxIcon,
          title: t('admin:privacy.requests.emptyTitle'),
          description: t('admin:privacy.requests.emptyText'),
        }}
      >
        {(data) => (
          <ul className="flex flex-col divide-y rounded-md border">
            {data.data.map((r) => (
              <li key={r.id} className="flex flex-col gap-1 px-4 py-3">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{t(`privacy:requests.types.${r.type}`)}</span>
                  <Badge variant="outline">{t(`privacy:requests.status.${r.status}`)}</Badge>
                  {r.overdue && <Badge>{t('admin:privacy.requests.overdue')}</Badge>}
                </span>
                <span className="text-sm text-muted-foreground">
                  {r.user
                    ? t('admin:privacy.requests.from', {
                        name: r.user.displayName ?? r.user.email ?? r.user.id,
                      })
                    : t('admin:privacy.requests.fromDeleted')}{' '}
                  · {t('admin:privacy.requests.due', { date: formatDate(new Date(r.dueAt)) })}
                </span>
                <p className="line-clamp-3 break-words">{r.details}</p>
                {(r.status === 'open' || r.status === 'in_progress') && (
                  <Button variant="outline" className="self-start" onClick={() => setDeciding(r)}>
                    {t('admin:privacy.requests.decide')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
      {deciding && <DecideRequestDialog request={deciding} onClose={() => setDeciding(null)} />}
    </section>
  );
}
