import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ROUTES } from '../routes';

import { useSignOut } from '@/features/auth/hooks';
import { useOpenAfterMount } from '@/shared/lib/use-open-after-mount';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';

// The account menu (PP1.1-S10, D-244): Settings and Sign out. A lazy chunk like the theme menu
// (PM0.3-S12); AccountMenuButton shows a light stand-in until it is needed.

export default function AccountMenu({
  icon,
  openOnMount,
}: {
  icon: ReactNode;
  openOnMount: boolean;
}) {
  const { t } = useTranslation();
  const signOut = useSignOut();
  const { triggerRef, open, setOpen } = useOpenAfterMount<HTMLButtonElement>(openOnMount);
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          ref={triggerRef}
          variant="ghost"
          size="icon"
          aria-label={t('common:nav.accountMenu')}
        >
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
        <DropdownMenuItem asChild>
          <Link to={ROUTES.settings}>{t('common:nav.settings')}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem disabled={signOut.isPending} onSelect={() => signOut.mutate()}>
          {t('common:nav.signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
