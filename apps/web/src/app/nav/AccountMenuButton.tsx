import { CircleUserRoundIcon } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';

import { OPEN_KEYS, useLoadOnIntent } from '@/shared/lib/use-load-on-intent';
import { Button } from '@/shared/ui/button';

const loadMenu = () => import('./AccountMenu');
const AccountMenu = lazy(loadMenu);

/**
 * The account menu button in the top bar (PP1.1-S10, D-244). The Radix menu is a lazy chunk; until
 * it's needed, a look-alike button with the same name stands in (PM0.3-S12 pattern).
 */
export function AccountMenuButton() {
  const { t } = useTranslation();
  const { active, activate, preload } = useLoadOnIntent(loadMenu);
  const icon = <CircleUserRoundIcon />;

  const standIn = (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t('common:nav.accountMenu')}
      aria-haspopup="menu"
      aria-expanded={false}
      onPointerEnter={preload}
      onFocus={preload}
      onTouchStart={preload}
      onClick={activate}
      onKeyDown={(event) => {
        if (!OPEN_KEYS.has(event.key)) return;
        event.preventDefault();
        activate();
      }}
    >
      {icon}
    </Button>
  );

  return active ? (
    <Suspense fallback={standIn}>
      <AccountMenu icon={icon} openOnMount />
    </Suspense>
  ) : (
    standIn
  );
}
