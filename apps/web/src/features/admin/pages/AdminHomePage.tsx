import { LayoutDashboardIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';

import { visibleSections } from '../sections';

import { useSession } from '@/features/auth/useSession';
import { PageMeta } from '@/shared/components/PageMeta';
import { EmptyState } from '@/shared/components/states/EmptyState';

// /admin (PP1.2-S03): opens the first section the user's roles allow, or says there is none yet
// (curators until P1.10, D-253).
export function AdminHomePage() {
  const { t } = useTranslation(['admin', 'common']);
  const { data } = useSession();
  const [first] = visibleSections(data?.user?.roles ?? []);
  if (first) return <Navigate to={first.path} replace />;
  return (
    <>
      <PageMeta title={t('common:nav.admin')} />
      <h1 className="sr-only">{t('common:nav.admin')}</h1>
      <EmptyState
        icon={LayoutDashboardIcon}
        title={t('admin:home.emptyTitle')}
        description={t('admin:home.emptyText')}
      />
    </>
  );
}
