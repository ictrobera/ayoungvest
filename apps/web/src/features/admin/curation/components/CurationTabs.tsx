import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { cn } from '@/shared/lib/cn';

// Listings and their Reports, side by side in the Opportunities section (PP1.11-S08a, D-499).

const TABS = [
  { to: '/admin/opportunities', key: 'admin:curation.tabs.listings', end: true },
  { to: '/admin/opportunities/reports', key: 'admin:curation.tabs.reports', end: false },
] as const;

export function CurationTabs() {
  const { t } = useTranslation('admin');
  return (
    <nav aria-label={t('admin:curation.tabs.label')} className="mb-4 flex gap-1 border-b">
      {TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) =>
            cn(
              'inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-medium',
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
