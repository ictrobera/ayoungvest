import type { AdminUserDetail } from '@ayoungvest/shared';
import { ArrowLeftIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { useAdminUser } from '../../hooks';
import { RoleEditor } from '../components/RoleEditor';

import { UserSummary } from './AdminUsersPage';

import { UserModerationPanel } from '@/features/admin/moderation/components/UserModerationPanel';
import { ProcessingRestrictionPanel } from '@/features/admin/privacy/components/ProcessingRestrictionPanel';
import { useSession } from '@/features/auth/useSession';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';

// /admin/users/:id (PP1.2-S04, ADM-01): one account's basics and audit-derived counts, with a link
// to its audit entries. Admins also edit roles (PP1.2-S05); moderators see it read-only (D-255 A-9).
// PP1.11-S09b: the Moderation panel (state, actions, cases, direct actions; D-507).

export function AdminUserDetailPage() {
  const { t } = useTranslation(['admin']);
  const { id = '' } = useParams();
  const query = useAdminUser(id);
  return (
    <section className="mx-auto w-full max-w-3xl">
      <Link
        to="/admin/users"
        className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden />
        {t('admin:users.detail.back')}
      </Link>
      <QueryBoundary query={query}>{(user) => <UserDetail user={user} />}</QueryBoundary>
    </section>
  );
}

function UserDetail({ user }: { user: AdminUserDetail }) {
  const { t } = useTranslation(['admin']);
  const viewer = useSession().data?.user;
  const isAdmin = viewer?.roles.includes('admin') ?? false;
  const { formatDate } = useFormat();
  const name = user.displayName ?? t('admin:users.noName');
  const auditLink = `/admin/audit?targetType=user&targetId=${encodeURIComponent(user.id)}`;
  return (
    <>
      <PageMeta title={name} />
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{name}</h1>
      <div className="mt-4">
        <UserSummary user={{ ...user, displayName: null, email: null }} hideName />
      </div>
      <dl className="mt-6 grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
        {user.email && <Row term={t('admin:users.detail.email')}>{user.email}</Row>}
        <Row term={t('admin:users.detail.joined')}>{formatDate(new Date(user.createdAt))}</Row>
        <Row term={t('admin:users.detail.lastActive')}>
          {user.lastActiveAt
            ? formatDate(new Date(user.lastActiveAt))
            : t('admin:users.detail.never')}
        </Row>
        <Row term={t('admin:users.detail.auditOnUser')}>{user.counts.auditActionsOnUser}</Row>
        <Row term={t('admin:users.detail.auditByUser')}>{user.counts.auditActionsByUser}</Row>
        <Row term={t('admin:users.detail.id')}>
          <code className="text-xs break-all">{user.id}</code>
        </Row>
      </dl>
      {/* Only admins can open the audit log (S03), so moderators get no link (no dead links). */}
      {isAdmin && <AuditLink to={auditLink} />}
      {isAdmin && <RoleEditor user={user} isSelf={viewer?.id === user.id} />}
      <UserModerationPanel user={user} />
      {isAdmin && <ProcessingRestrictionPanel userId={user.id} />}
    </>
  );
}

function Row({ term, children }: { term: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-sm text-muted-foreground">{term}</dt>
      <dd className="break-words">{children}</dd>
    </>
  );
}

function AuditLink({ to }: { to: string }) {
  const { t } = useTranslation(['admin']);
  return (
    <p className="mt-6">
      <Link to={to} className="inline-flex min-h-11 items-center text-primary underline">
        {t('admin:users.detail.viewAudit')}
      </Link>
    </p>
  );
}
