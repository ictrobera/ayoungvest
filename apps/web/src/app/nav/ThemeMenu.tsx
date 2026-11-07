import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useChooseTheme } from '@/features/settings/preferences';
import { useOpenAfterMount } from '@/shared/lib/use-open-after-mount';
import { useTheme, type Theme } from '@/shared/theme/ThemeProvider';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';

// The real theme menu (PM0.3-S05), a lazy chunk since M0.3 bundle follow-up: ThemeToggle shows a light stand-in
// until the user opens it.

const THEMES: readonly Theme[] = ['light', 'dark', 'system'];
const isTheme = (value: string): value is Theme => (THEMES as readonly string[]).includes(value);

/** The Radix theme menu, loaded lazily by ThemeToggle (PM0.3-S12). */
export default function ThemeMenu({
  icon,
  openOnMount,
}: {
  icon: ReactNode;
  openOnMount: boolean;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const setTheme = useChooseTheme(); // saved on the server when signed in (PP1.3-S12)
  const { triggerRef, open, setOpen } = useOpenAfterMount<HTMLButtonElement>(openOnMount);
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button ref={triggerRef} variant="ghost" size="icon" aria-label={t('common:theme.label')}>
          {icon}
        </Button>
      </DropdownMenuTrigger>
      {/* Opened straight from the stand-in, this trigger never had focus, so return it explicitly. */}
      <DropdownMenuContent
        align="end"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      >
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value) => isTheme(value) && setTheme(value)}
        >
          {THEMES.map((value) => (
            <DropdownMenuRadioItem key={value} value={value} className="min-h-11">
              {t(`common:theme.${value}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
