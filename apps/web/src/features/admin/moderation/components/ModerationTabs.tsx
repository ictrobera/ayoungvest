import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { useSession } from '@/features/auth/useSession';
import { cn } from '@/shared/lib/cn';

// Cases, Appeals, (admins) Self-reviews and Metrics in the Moderation section (PP1.11-S09a, D-505;
// PP1.13-S04b).

const TABS = [
  { to: '/admin/moderation', key: 'admin:moderation.tabs.cases', end: true, admin: false },
  {
    to: '/admin/moderation/appeals',
    key: 'admin:moderation.tabs.appeals',
    end: false,
    admin: false,
  },
  {
    to: '/admin/moderation/self-reviews',
    key: 'admin:moderation.tabs.selfReviews',
    end: false,
    admin: true,
  },
  // The queue's metrics (PP1.13-S04b, D-578 answer 5).
  {
    to: '/admin/moderation/metrics',
    key: 'admin:moderation.tabs.metrics',
    end: false,
    admin: false,
  },
] as const;
const ADMIN = 'admin';

export function ModerationTabs() {
  const { t } = useTranslation('admin');
  const isAdmin = (useSession().data?.user?.roles ?? []).includes(ADMIN);
  return (
    <nav aria-label={t('admin:moderation.tabs.label')} className="flex gap-1 border-b">
      {TABS.filter((tab) => isAdmin || !tab.admin).map((tab) => (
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
