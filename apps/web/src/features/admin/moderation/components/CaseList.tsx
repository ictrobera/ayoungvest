import type { ModerationCaseDto, ModerationQueue } from '@ayoungvest/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { InboxIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { listCases } from '../api';

import { ShowMore } from '@/features/network/components/ShowMore';
import { keys } from '@/shared/api/keys';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';

// One moderation queue (PP1.11-S08a; TRS-03, OPP-07; D-499): open cases urgent first, then by
// review target, report count and age (the server's order); closed ones newest first. Each row:
// what was reported, the reported version, the owner, the reasons, and when it is due; the item
// type opens the case (S08b).

const OPEN = 'open';

export function CaseList({
  queue,
  status,
}: {
  queue: ModerationQueue;
  status: 'open' | 'resolved';
}) {
  const { t } = useTranslation(['admin', 'moderation']);
  const filters = { queue, status };
  const query = useInfiniteQuery({
    queryKey: keys.admin.cases(filters),
    queryFn: ({ pageParam }) => listCases(filters, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  return (
    <QueryBoundary
      query={query}
      isEmpty={(data) => data.pages.every((p) => p.data.length === 0)}
      empty={{
        icon: InboxIcon,
        title: t(status === OPEN ? 'admin:moderation.emptyOpen' : 'admin:moderation.emptyClosed'),
        description: t('admin:moderation.emptyText'),
      }}
    >
      {(data) => (
        <>
          <ul className="flex flex-col divide-y rounded-md border">
            {data.pages
              .flatMap((p) => p.data)
              .map((c) => (
                <CaseRow key={c.id} item={c} />
              ))}
          </ul>
          <ShowMore query={query} />
        </>
      )}
    </QueryBoundary>
  );
}

function CaseRow({ item }: { item: ModerationCaseDto }) {
  const { t } = useTranslation(['admin', 'moderation']);
  const { formatRelative } = useFormat();
  const reasons = [...new Set(item.reports.map((r) => r.reason))];
  const excerpt = item.snapshot ? (item.snapshot.title ?? item.snapshot.text) : null;
  return (
    <li className="flex flex-col gap-1 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link to={`/admin/moderation/cases/${item.id}`} className="font-medium underline">
          {t(`moderation:itemTypes.${item.targetType}`)}
        </Link>
        {item.urgent && <Badge variant="destructive">{t('admin:moderation.urgent')}</Badge>}
        {item.overdue && <Badge variant="outline">{t('admin:moderation.overdue')}</Badge>}
        <span className="ml-auto text-sm text-muted-foreground">
          {t('admin:moderation.reports', { count: item.reportCount })}
        </span>
      </div>
      {excerpt && <p className="line-clamp-2 text-sm break-words">{excerpt}</p>}
      <p className="text-sm text-muted-foreground">
        {reasons.map((r) => t(`moderation:reasons.${r}.label`)).join(' · ')}
      </p>
      <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
        {item.owner && (
          <span>
            {t('admin:moderation.owner', {
              name: item.owner.displayName ?? t('admin:moderation.noName'),
              role: t(`admin:roles.${item.owner.role}`),
            })}
            {item.owner.status !== 'active' &&
              ` · ${t(`admin:moderation.status.${item.owner.status}`)}`}
          </span>
        )}
        <span>
          {item.status === OPEN
            ? item.reviewDueAt
              ? t('admin:moderation.due', { when: formatRelative(new Date(item.reviewDueAt)) })
              : t('admin:moderation.opened', { when: formatRelative(new Date(item.openedAt)) })
            : t('admin:moderation.closed', {
                when: formatRelative(new Date(item.resolvedAt ?? item.openedAt)),
              })}
        </span>
      </p>
    </li>
  );
}
