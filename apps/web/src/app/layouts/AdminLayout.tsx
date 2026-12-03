import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';

import { ThemeToggle } from '../nav/ThemeToggle';
import { OfflineNotice } from '../pwa/OfflineNotice';
import { ROUTES } from '../routes';

import { SkipLink } from './SkipLink';

import { AdminNav } from '@/features/admin/layout/AdminNav';
import { OverdueRequestsNotice } from '@/features/admin/layout/OverdueRequestsNotice';

// Admin frame (PM0.3-S05) with a link back to the app and the role-aware section nav (PP1.2-S03).
// `/admin/*` is for staff only (router guards, D-c).
export function AdminLayout() {
  const { t } = useTranslation();
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <SkipLink />
      <header className="border-b">
        <div className="flex h-14 items-center gap-3 px-4">
          <span className="truncate text-lg font-semibold">{t('common:appName')}</span>
          <span className="rounded-md bg-secondary px-2 py-0.5 text-sm text-secondary-foreground">
            {t('common:nav.admin')}
          </span>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <Link
              to={ROUTES.home}
              className="flex min-h-11 items-center rounded-md px-3 text-sm hover:bg-accent"
            >
              {t('common:nav.backToApp')}
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <AdminNav />
      <OverdueRequestsNotice />
      <OfflineNotice />
      <main id="main" tabIndex={-1} className="px-4 py-6 focus:outline-none">
        <Outlet />
      </main>
    </div>
  );
}
