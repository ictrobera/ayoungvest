import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { visibleNavItems } from './nav-items';
import { PostProjectButton } from './PostProjectButton';

import { cn } from '@/shared/lib/cn';

/**
 * Desktop navigation, 768 px and wider (PM0.3-S05, UI-01). Shown and hidden with CSS only, so
 * there is no layout flash. NavLink sets aria-current="page" on the active item.
 */
export function SideNav() {
  const { t } = useTranslation();
  const items = visibleNavItems('side');
  return (
    <nav
      aria-label={t('common:nav.mainLabel')}
      className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-60 shrink-0 flex-col gap-3 overflow-y-auto border-r p-3 md:flex"
    >
      <PostProjectButton variant="side" />
      <ul className="flex flex-col gap-1">
        {items.map(({ id, labelKey, path, icon: Icon }) => (
          <li key={id}>
            <NavLink
              to={path}
              title={t(labelKey)}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center gap-3 rounded-md px-3 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  isActive && 'bg-accent font-medium text-accent-foreground',
                )
              }
            >
              <Icon className="size-5 shrink-0" />
              <span className="truncate">{t(labelKey)}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
