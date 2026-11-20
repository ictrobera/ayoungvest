import { BellIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { useUnreadCount } from '../hooks';

import { ROUTES } from '@/app/routes';

// The bell in the top bar (PP1.4-S03, NOT-01, COM-02, A-6): a link to /notifications with the
// number of new notifications ("9+" above 9; nothing at 0). A failed check keeps the last count.

export function NotificationBell({ className }: { className: string }) {
  // Common strings: always loaded, so the label is right on the first render.
  const { t } = useTranslation(['common']);
  const count = useUnreadCount().data ?? 0;
  // The name says what the badge shows ("9+" above 9), so the visible text stays part of it
  // (WCAG 2.5.3; axe found "Notifications, 10 new" against a "9+" badge).
  const shown = count > 9 ? '9+' : String(count);
  const label =
    count > 0
      ? t('common:nav.notificationsNew', { count, replace: { count: shown } })
      : t('common:nav.notifications');
  return (
    <NavLink to={ROUTES.notifications} aria-label={label} title={label} className={className}>
      {/* The word comes first in the markup and second on screen, so the visible text
          ("Notifications 2") is part of the accessible name (WCAG 2.5.3, PP1.7-S08). */}
      <span aria-hidden className="order-last hidden lg:inline">
        {t('common:nav.notifications')}
      </span>{' '}
      <span className="relative">
        <BellIcon aria-hidden className="size-5" />
        {count > 0 && (
          <span
            aria-hidden
            className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-none font-semibold text-white"
          >
            {shown}
          </span>
        )}
      </span>
    </NavLink>
  );
}
