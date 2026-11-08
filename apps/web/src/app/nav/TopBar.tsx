import { useTranslation } from 'react-i18next';
import { Link, NavLink } from 'react-router';

import { ROUTES } from '../routes';

import { AccountMenuButton } from './AccountMenuButton';
import { visibleNavItems } from './nav-items';
import { ThemeToggle } from './ThemeToggle';

import { NotificationBell } from '@/features/notifications/components/NotificationBell';
import { LanguageSwitcher } from '@/features/settings/components/LanguageSwitcher';

const ITEM_CLASS =
  'flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md px-2 text-sm hover:bg-accent aria-[current=page]:text-primary';

/**
 * App top bar (PM0.3-S05): the text wordmark (until the M0.4 brand work, D-197), Notifications,
 * theme toggle, and on desktop the language switcher and the account menu (PP1.1-S10); mobile has
 * both in the More sheet.
 */
export function TopBar() {
  const { t } = useTranslation();
  const items = visibleNavItems('top');
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div className="flex h-14 items-center gap-2 px-4">
        <Link to={ROUTES.home} className="truncate rounded-md text-lg font-semibold text-primary">
          {t('common:appName')}
        </Link>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {items.map(({ id, labelKey, path, icon: Icon }) =>
            // The bell shows the unread badge (PP1.4-S03).
            id === 'notifications' ? (
              <NotificationBell key={id} className={ITEM_CLASS} />
            ) : (
              <NavLink key={id} to={path} title={t(labelKey)} className={ITEM_CLASS}>
                <Icon className="size-5" />
                <span className="sr-only lg:not-sr-only">{t(labelKey)}</span>
              </NavLink>
            ),
          )}
          <div className="hidden md:block">
            <LanguageSwitcher />
          </div>
          <ThemeToggle />
          {/* Phones sign out from the More sheet (PP1.1-S10). */}
          <div className="hidden md:block">
            <AccountMenuButton />
          </div>
        </div>
      </div>
    </header>
  );
}
