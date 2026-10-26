import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { MoreSheet } from './MoreSheet';
import { MAX_BOTTOM_TABS, visibleNavItems } from './nav-items';
import { TAB_CLASS } from './tab-class';

/**
 * Mobile navigation, narrower than 768 px (PM0.3-S05, UI-02): the `bottom` items plus More, at most
 * 5 tabs, fixed to the bottom above the safe area. Hidden with CSS from 768 px.
 */
export function BottomTabBar() {
  const { t } = useTranslation();
  const items = visibleNavItems('bottom');
  if (import.meta.env.DEV && items.length + 1 > MAX_BOTTOM_TABS) {
    throw new Error(`Bottom tab bar: ${items.length + 1} tabs, at most ${MAX_BOTTOM_TABS}`);
  }

  return (
    <nav
      aria-label={t('common:nav.mainLabel')}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="flex">
        {items.map(({ id, labelKey, path, icon: Icon }) => (
          <li key={id} className="min-w-0 flex-1">
            <NavLink to={path} title={t(labelKey)} className={TAB_CLASS}>
              <Icon className="size-5 shrink-0" />
              <span className="max-w-full truncate">{t(labelKey)}</span>
            </NavLink>
          </li>
        ))}
        <li className="min-w-0 flex-1">
          <MoreSheet />
        </li>
      </ul>
    </nav>
  );
}
