import type { ConnectionStatusDto } from '@ayoungvest/shared';
import { CheckIcon, ChevronDownIcon, ClockIcon, UserPlusIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { acceptRequest, declineRequest, removeConnection, withdrawRequest } from '../api';
import { useNetworkAction } from '../hooks';

import { ConnectDialog } from './ConnectDialog';

import { errorMessage } from '@/shared/api/error-messages';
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

// The one connect button on someone's profile (PP1.5-S05, NET-01, NET-02, your decisions): Connect;
// Pending (withdraw); Accept and Decline when they asked first; Connected (remove, after a
// confirmation naming them). An expired request shows Connect again.

export function ConnectButton({
  status,
  userId,
  name,
}: {
  status: ConnectionStatusDto;
  userId: string;
  name: string;
}) {
  const { t } = useTranslation(['network', 'common', 'errors']);
  // One dialog per state: Connect's form, or the Remove confirmation.
  const [open, setOpen] = useState(false);
  const failed = (error: unknown) => {
    const { key, values } = errorMessage(error);
    void showToast((toast) => toast.error(t(key, values ?? {})));
  };
  const run = useNetworkAction((action: () => Promise<unknown>) => action());
  const act = (action: () => Promise<unknown>) => run.mutate(action, { onError: failed });
  const id = status.requestId;

  if (status.status === 'pending_incoming' && id) {
    return (
      <>
        <Button type="button" disabled={run.isPending} onClick={() => act(() => acceptRequest(id))}>
          <CheckIcon aria-hidden />
          {t('network:accept')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={run.isPending}
          onClick={() => act(() => declineRequest(id))}
        >
          {t('network:decline')}
        </Button>
      </>
    );
  }
  if (status.status === 'pending_outgoing' && id) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" disabled={run.isPending}>
            <ClockIcon aria-hidden />
            {t('network:pending')}
            <ChevronDownIcon aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => act(() => withdrawRequest(id))}>
            {t('network:withdraw')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  if (status.status === 'connected') {
    return (
      <>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline">
              <CheckIcon aria-hidden />
              {t('network:connected')}
              <ChevronDownIcon aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={() => setOpen(true)}>
              {t('network:removeConnection')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {open && (
          <Dialog open onOpenChange={(open) => !open && setOpen(false)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t('network:removeTitle', { name })}</DialogTitle>
                <DialogDescription>{t('network:removeText', { name })}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  {t('common:actions.cancel')}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={run.isPending}
                  onClick={() => {
                    act(() => removeConnection(userId));
                    setOpen(false);
                  }}
                >
                  {t('network:removeConnection')}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </>
    );
  }
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <UserPlusIcon aria-hidden />
        {t('network:connect')}
      </Button>
      {open && <ConnectDialog userId={userId} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}
