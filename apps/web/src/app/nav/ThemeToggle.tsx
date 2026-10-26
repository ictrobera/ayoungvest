import { MoonIcon, SunIcon } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';

import { OPEN_KEYS, useLoadOnIntent } from '@/shared/lib/use-load-on-intent';
import { useTheme } from '@/shared/theme/ThemeProvider';
import { Button } from '@/shared/ui/button';

// Light / Dark / System (PM0.3-S05, UI-04); applies at once and is remembered (ThemeProvider).
// M0.3 bundle follow-up: the Radix menu is a lazy chunk. Until it's needed, a look-alike menu button with the
// same name stands in; it preloads the chunk on idle or first intent and opens it when activated.

const loadMenu = () => import('./ThemeMenu');
const ThemeMenu = lazy(loadMenu);

/** The 44 px theme button: Light, Dark or System, applied at once and remembered (UI-04). */
export function ThemeToggle() {
  const { t } = useTranslation();
  const { resolvedTheme } = useTheme();
  const { active, activate, preload } = useLoadOnIntent(loadMenu);
  const Icon = resolvedTheme === 'dark' ? MoonIcon : SunIcon;

  const standIn = (
    <Button
      variant="ghost"
      size="icon"
      className="size-11"
      aria-label={t('common:theme.label')}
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
      <Icon />
    </Button>
  );

  return active ? (
    <Suspense fallback={standIn}>
      <ThemeMenu icon={<Icon />} openOnMount />
    </Suspense>
  ) : (
    standIn
  );
}
