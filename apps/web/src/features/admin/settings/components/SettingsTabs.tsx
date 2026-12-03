import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { cn } from '@/shared/lib/cn';

// Platform settings, Runtime limits and Team caps in the Settings section (PP1.13-S05b, D-582
// answer 3). Every tab is for admins only, like the section.

const TABS = [
  { to: '/admin/settings', key: 'settings.tabs.platform', end: true },
  { to: '/admin/settings/runtime-limits', key: 'settings.tabs.limits', end: false },
  { to: '/admin/settings/team-caps', key: 'settings.tabs.teamCaps', end: false },
] as const;

export function SettingsTabs() {
  const { t } = useTranslation('admin');
  return (
    <nav aria-label={t('settings.tabs.label')} className="flex gap-1 overflow-x-auto border-b">
      {TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) =>
            cn(
              'inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm font-medium',
              isActive
                ? 'border-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )
          }
        >
          {t(tab.key)}
        </NavLink>
      ))}
    </nav>
  );
}
