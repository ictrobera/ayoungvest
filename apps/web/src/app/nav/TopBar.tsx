import { useTranslation } from 'react-i18next';
import { Link, NavLink } from 'react-router';

import { ROUTES } from '../routes';

import { visibleNavItems } from './nav-items';
import { ThemeToggle } from './ThemeToggle';

import { LanguageSwitcher } from '@/features/settings/components/LanguageSwitcher';

/**
 * App top bar (PM0.3-S05): the text wordmark (until the M0.4 brand work, D-197), Notifications,
 * theme toggle, and on desktop the language switcher (mobile has it in the More sheet).
 */
export function TopBar() {
  const { t } = useTranslation();
  const items = visibleNavItems('top');
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div className="flex h-14 items-center gap-2 px-4">
        <Link
          to={ROUTES.home}
          className="truncate rounded-md text-lg font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:text-foreground"
        >
          {t('common:appName')}
        </Link>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {items.map(({ id, labelKey, path, icon: Icon }) => (
            <NavLink
              key={id}
              to={path}
              title={t(labelKey)}
              className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md px-2 text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-[current=page]:text-primary"
            >
              <Icon className="size-5" />
              <span className="sr-only lg:not-sr-only">{t(labelKey)}</span>
            </NavLink>
          ))}
          <div className="hidden md:block">
            <LanguageSwitcher />
          </div>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
