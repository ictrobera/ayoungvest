import { useQueryClient } from '@tanstack/react-query';
import { EllipsisIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { blockMember } from '../api';

import { ROUTES } from '@/app/routes';
import { useAlsoReport } from '@/features/reports/components/AlsoReport';
import { useReport } from '@/features/reports/components/ReportDialog';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import { showToast } from '@/shared/ui/toast';

// "More" on someone's profile (PP1.5-S06, TRS-02, D-288): Block, after a confirmation that says
// what it does. Afterwards their profile is gone for this member, so the page moves on to Home.
// Report before Block (PP1.11-S07a).

export function ProfileMoreMenu({
  userId,
  name,
  stay = false,
  extra,
}: {
  userId: string;
  name: string;
  /** In a list (Followers, S08): stay on the page after blocking. */
  stay?: boolean;
  /** More items before Block (e.g. Remove follower). */
  extra?: React.ReactNode;
}) {
  const { t } = useTranslation(['network', 'common', 'errors']);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const report = useReport('profile', userId);
  const also = useAlsoReport('profile', userId, t('moderation:report.alsoProfile', { name }));

  const block = async () => {
    setBusy(true);
    try {
      // Reported first: after the block the profile can't be reported any more (D-497).
      await also.send();
      await blockMember(userId);
      await queryClient.invalidateQueries({ queryKey: keys.network.all() });
      queryClient.removeQueries({ queryKey: keys.profile(userId) });
      void showToast((toast) => toast.success(t('network:blocked', { name })));
      if (!stay) void navigate(ROUTES.home, { replace: true });
      else setConfirming(false);
    } catch (error) {
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
      setBusy(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t('network:more', { name })}
          >
            <EllipsisIcon aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {extra}
          {report.item}
          <DropdownMenuItem onSelect={() => setConfirming(true)}>
            {t('network:block')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {report.dialog}
      {confirming && (
        <Dialog open onOpenChange={setConfirming}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('network:blockTitle', { name })}</DialogTitle>
              <DialogDescription>{t('network:blockText', { name })}</DialogDescription>
            </DialogHeader>
            {also.field}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
                {t('common:actions.cancel')}
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={busy || also.incomplete}
                onClick={() => void block()}
              >
                {t('network:blockConfirm', { name })}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
