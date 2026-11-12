import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { cancelOwnershipOffer, getOwnershipOffer, offerOwnership } from './api';

import { ReauthCancelledError, useReauth } from '@/features/auth/useReauth';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';

// The owner's side of an ownership offer (PP1.7-S10, D-c, A-7): offering asks for the password
// again (SEC-03); nothing changes until the teammate accepts. While an offer is open, a banner on
// the Members tab says to whom and until when, with Cancel offer.

export function useOwnershipOffer(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.projects.ownershipOffer(projectId),
    queryFn: () => getOwnershipOffer(projectId),
    enabled,
  });
}

export function OfferOwnershipDialog({
  projectId,
  person,
  onClose,
}: {
  projectId: string;
  person: { id: string; displayName: string };
  onClose: () => void;
}) {
  const { t } = useTranslation(['projects', 'common', 'errors']);
  const queryClient = useQueryClient();
  const { withReauth, dialog } = useReauth();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = person.displayName;
  const send = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await withReauth(() => offerOwnership(projectId, person.id));
      await queryClient.invalidateQueries({ queryKey: keys.projects.ownershipOffer(projectId) });
      onClose();
    } catch (error) {
      if (!(error instanceof ReauthCancelledError)) {
        const { key, values } = errorMessage(error);
        setProblem(t(key, values ?? {}));
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('projects:ownership.offerTitle', { name })}</DialogTitle>
          <DialogDescription>{t('projects:ownership.offerText', { name })}</DialogDescription>
        </DialogHeader>
        <div role="alert" className="text-sm text-destructive empty:hidden">
          {problem}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button disabled={busy} onClick={() => void send()}>
            {t('projects:ownership.offer')}
          </Button>
        </DialogFooter>
        {dialog}
      </DialogContent>
    </Dialog>
  );
}

export function OwnershipBanner({ projectId }: { projectId: string }) {
  const { t } = useTranslation(['projects']);
  const { formatDate } = useFormat();
  const queryClient = useQueryClient();
  const offer = useOwnershipOffer(projectId, true).data;
  if (!offer) return null;
  const cancel = async () => {
    await cancelOwnershipOffer(projectId, offer.id);
    await queryClient.invalidateQueries({ queryKey: keys.projects.ownershipOffer(projectId) });
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-4 text-sm">
      <p>
        {t('projects:ownership.pending', {
          name: offer.to.displayName,
          date: formatDate(new Date(offer.expiresAt)),
        })}
      </p>
      <Button variant="outline" onClick={() => void cancel()}>
        {t('projects:ownership.cancel')}
      </Button>
    </div>
  );
}
