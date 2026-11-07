import { LogOutIcon, MenuIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { visibleNavItems } from './nav-items';
import { TAB_CLASS } from './tab-class';
import { ThemeToggle } from './ThemeToggle';

import { useSignOut } from '@/features/auth/hooks';
import { LanguageSwitcher } from '@/features/settings/components/LanguageSwitcher';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/shared/ui/sheet';

/**
 * The More tab and its bottom sheet (PM0.3-S05, UI-02): Profile, Settings and later releases'
 * items, plus language and theme, and Sign out (PP1.1-S10). Escape closes it and returns focus to
 * the More tab (Radix).
 */
export function MoreSheet() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const title = t('common:nav.more');
  const items = visibleNavItems('more');
  const signOut = useSignOut();

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className={TAB_CLASS} title={title}>
        <MenuIcon className="size-5 shrink-0" />
        <span className="max-w-full truncate">{title}</span>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        className="max-h-[85dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <nav aria-label={title} className="px-2">
          <ul className="flex flex-col gap-1">
            {items.map(({ id, labelKey, path, icon: Icon }) => (
              <li key={id}>
                <NavLink
                  to={path}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-11 items-center gap-3 rounded-md px-3 text-sm hover:bg-accent',
                      isActive && 'bg-accent font-medium',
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 pt-3 pb-4">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
        <div className="border-t px-2 pt-2 pb-4">
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 w-full justify-start gap-3 px-3"
            disabled={signOut.isPending}
            onClick={() => {
              setOpen(false);
              signOut.mutate();
            }}
          >
            <LogOutIcon className="size-5 shrink-0" />
            {t('common:nav.signOut')}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
