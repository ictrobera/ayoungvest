import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation } from 'react-router';

import { visibleNavItems } from '../nav/nav-items';
import { ThemeToggle } from '../nav/ThemeToggle';
import { OfflineNotice } from '../pwa/OfflineNotice';
import { ROUTES } from '../routes';

import { SkipLink } from './SkipLink';

import { SiteBanner } from '@/features/banner/SiteBanner';
import { LanguageSwitcher } from '@/features/settings/components/LanguageSwitcher';
import { DesignationNotice } from '@/shared/components/DesignationNotice';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';

// Visitor frame (PM0.3-S05). The header links (Sign in since D-680; Sign up after the sign-up
// switch) and the footer legal links (hidden until the pages pass legal review, M0.4) come from
// nav-items.ts and appear once enabled there (D-197); a link to the page already open is left out. The footer always has the designation notice (LEG-03, PP1.14-S04). The announcement banner sits under the header
// (PP1.13-S05b). Renders `children` when given, else the route's page.
export function PublicLayout({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const headerItems = visibleNavItems('publicHeader').filter((entry) => entry.path !== pathname);
  const footerItems = visibleNavItems('footer');

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SkipLink />
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4">
          <Link to={ROUTES.root} className="truncate rounded-md text-lg font-semibold text-primary">
            {t('common:appName')}
          </Link>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <LanguageSwitcher />
            <ThemeToggle />
            {/* Below 640 px the links are icons with their label for screen readers, so the name
                fits beside them at 360 px (D-680). */}
            {headerItems.map(({ id, labelKey, path, icon: Icon }, index) => (
              <Link
                key={id}
                to={path}
                title={t(labelKey)}
                className={cn(
                  buttonVariants({ variant: index === 0 ? 'ghost' : 'default' }),
                  'max-sm:w-11 max-sm:px-0',
                )}
              >
                <Icon className="sm:hidden" aria-hidden />
                <span className="max-sm:sr-only">{t(labelKey)}</span>
              </Link>
            ))}
          </div>
        </div>
      </header>
      <SiteBanner />
      <OfflineNotice />
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 focus:outline-none"
      >
        {children ?? <Outlet />}
      </main>
      <PublicFooter items={footerItems} />
    </div>
  );
}

// The designation notice is always there (LEG-03, PP1.14-S04); the legal links once enabled.
function PublicFooter({ items }: { items: ReturnType<typeof visibleNavItems> }) {
  const { t } = useTranslation(['legal', 'common']);
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-6">
        {items.length > 0 && (
          <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
            {items.map(({ id, labelKey, path }) => (
              <li key={id}>
                <Link
                  to={path}
                  className="text-muted-foreground underline-offset-4 hover:underline"
                >
                  {t(labelKey)}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <DesignationNotice variant="site" />
      </div>
    </footer>
  );
}
