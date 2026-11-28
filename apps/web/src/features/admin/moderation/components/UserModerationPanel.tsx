import type { AdminUserDetail, PlatformRole } from '@ayoungvest/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { getUserModeration } from '../api';

import { DirectActionDialog } from './DirectActionDialog';
import { SearchRestrictionDialog } from './SearchRestrictionDialog';

import { useSession } from '@/features/auth/useSession';
import { keys } from '@/shared/api/keys';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';

// The Moderation panel on the admin user page (PP1.11-S09b; TRS-04; D-507): the account's state,
// every action on the person newest first, the cases about their items, direct actions for those
// who may act on them (the S01b hierarchy), and for admins the search restriction.

const ORDER: readonly PlatformRole[] = ['admin', 'moderator', 'curator', 'member'];
const highest = (roles: readonly string[]): PlatformRole =>
  ORDER.find((r) => roles.includes(r)) ?? 'member';
/** Who may act on someone of each role (S01b `canAct`, without a queue). */
const ACTS_ON: Readonly<Record<PlatformRole, readonly PlatformRole[]>> = {
  member: ['moderator', 'admin'],
  curator: ['moderator', 'admin'],
  moderator: ['admin'],
  admin: ['admin'],
};
const ADMIN = 'admin';
const ACT = 'act';
const SEARCH = 'search';
type Open = 'act' | 'search' | null;

export function UserModerationPanel({ user }: { user: AdminUserDetail }) {
  const { t } = useTranslation(['admin', 'moderation']);
  const { formatDate } = useFormat();
  const viewer = useSession().data?.user;
  const viewerRole = highest(viewer?.roles ?? []);
  const canAct = viewer?.id !== user.id && ACTS_ON[highest(user.roles)].includes(viewerRole);
  const [open, setOpen] = useState<Open>(null);
  const query = useQuery({
    queryKey: keys.admin.userModeration(user.id),
    queryFn: () => getUserModeration(user.id),
  });
  return (
    <section className="mt-8 flex flex-col gap-4" aria-labelledby="user-moderation">
      <h2 id="user-moderation" className="text-lg font-semibold">
        {t('admin:moderation.user.title')}
      </h2>
      <QueryBoundary query={query}>
        {(m) => (
          <>
            <p className="flex flex-wrap gap-2 text-sm">
              {m.status === 'suspended' && m.suspendedUntil && (
                <Badge variant="destructive">
                  {t('admin:moderation.user.suspendedUntil', {
                    date: formatDate(new Date(m.suspendedUntil)),
                  })}
                </Badge>
              )}
              {m.status === 'banned' && (
                <Badge variant="destructive">{t('admin:moderation.status.banned')}</Badge>
              )}
              {m.searchRestrictedUntil && (
                <Badge variant="outline">
                  {t('admin:moderation.user.searchUntil', {
                    date: formatDate(new Date(m.searchRestrictedUntil)),
                  })}
                </Badge>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              {canAct && m.status !== 'banned' && (
                <Button type="button" variant="outline" onClick={() => setOpen(ACT)}>
                  {t('admin:moderation.user.act')}
                </Button>
              )}
              {viewerRole === ADMIN && viewer?.id !== user.id && (
                <Button type="button" variant="outline" onClick={() => setOpen(SEARCH)}>
                  {t(
                    m.searchRestrictedUntil
                      ? 'admin:moderation.user.liftSearch'
                      : 'admin:moderation.user.restrictSearch',
                  )}
                </Button>
              )}
            </div>

            <h3 className="font-medium">{t('admin:moderation.user.actions')}</h3>
            {m.actions.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('admin:moderation.user.none')}</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {m.actions.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-2">
                    <span className="font-medium">{t(`moderation:actions.${a.action}`)}</span>
                    <span className="text-muted-foreground">
                      {[
                        t(`moderation:itemTypes.${a.targetType}`),
                        a.reasonCode && t(`moderation:reasons.${a.reasonCode}.label`),
                        formatDate(new Date(a.createdAt)),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {a.reversed && (
                      <Badge variant="outline">{t('admin:moderation.case.reversed')}</Badge>
                    )}
                    {a.caseId && (
                      <Link to={`/admin/moderation/cases/${a.caseId}`} className="underline">
                        {t('admin:moderation.appeals.openCase')}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <h3 className="font-medium">{t('admin:moderation.user.cases')}</h3>
            {m.cases.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('admin:moderation.user.none')}</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {m.cases.map((c) => (
                  <li key={c.id} className="flex flex-wrap gap-x-2">
                    <Link to={`/admin/moderation/cases/${c.id}`} className="font-medium underline">
                      {t(`moderation:itemTypes.${c.targetType}`)}
                    </Link>
                    <span className="text-muted-foreground">
                      {[
                        t(`admin:moderation.statuses.${c.status}`),
                        t('admin:moderation.reports', { count: c.reportCount }),
                        formatDate(new Date(c.openedAt)),
                      ].join(' · ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {open === ACT && (
              <DirectActionDialog
                userId={user.id}
                name={user.displayName ?? t('admin:moderation.noName')}
                suspended={m.status === 'suspended'}
                onClose={() => setOpen(null)}
              />
            )}
            {open === SEARCH && (
              <SearchRestrictionDialog
                userId={user.id}
                restricted={m.searchRestrictedUntil !== null}
                onClose={() => setOpen(null)}
              />
            )}
          </>
        )}
      </QueryBoundary>
    </section>
  );
}
