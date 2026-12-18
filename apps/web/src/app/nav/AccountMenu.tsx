import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ROUTES } from '../routes';

import { isStaff } from '@/features/admin/sections';
import { useSignOut } from '@/features/auth/hooks';
import { useSession } from '@/features/auth/useSession';
import { useOpenAfterMount } from '@/shared/lib/use-open-after-mount';
import { Button } from '@/shared/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';

/**
 * The account menu (PP1.1-S10, D-244): My projects (D-318), Invitations (D-337), Settings and
 * Sign out, plus the admin console for staff (PP1.2-S03). A lazy chunk like the theme menu
 * (PM0.3-S12); AccountMenuButton shows a light stand-in until it is needed.
 */
export default function AccountMenu({
  icon,
  openOnMount,
}: {
  icon: ReactNode;
  openOnMount: boolean;
}) {
  const { t } = useTranslation();
  const signOut = useSignOut();
  const staff = isStaff(useSession().data?.user?.roles ?? []);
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
        {staff && (
          <DropdownMenuItem asChild>
            <Link to={ROUTES.admin}>{t('common:nav.adminConsole')}</Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild>
          <Link to={ROUTES.myProjects}>{t('common:nav.myProjects')}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to={ROUTES.invitations}>{t('common:nav.invitations')}</Link>
        </DropdownMenuItem>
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
