import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { LikeTargetType } from '../api';
import { useLikers } from '../hooks';

import { useSession } from '@/features/auth/useSession';
import { follow } from '@/features/network/api';
import { ConnectDialog } from '@/features/network/components/ConnectDialog';
import { PersonRow } from '@/features/network/components/PersonRow';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Skeleton } from '@/shared/ui/skeleton';
import { showToast } from '@/shared/ui/toast';

// Who liked it (PP1.8-S16, NET-07; A-5): newest first, 20 at a time, nobody in a block with the
// reader. Each person links to their profile, with Connect and Follow when the reader hasn't yet,
// as in the followers list (P1.5).

export function LikersDialog({
  type,
  id,
  onClose,
}: {
  type: LikeTargetType;
  id: string;
  onClose: () => void;
}) {
  const { t } = useTranslation(['feed', 'network', 'common', 'errors']);
  const viewer = useSession().data?.user?.id;
  const queryClient = useQueryClient();
  const likers = useLikers(type, id, true);
  const [connecting, setConnecting] = useState<{ id: string; name: string } | null>(null);
  const followOne = useMutation({
    mutationFn: (userId: string) => follow(userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.feed.likers(type, id) }),
    onError: (error) => {
      const { key, values } = errorMessage(error);
      void showToast((toast) => toast.error(t(key, values ?? {})));
    },
  });
  const people = likers.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <>
      <Dialog open={!connecting} onOpenChange={(next) => !next && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('feed:likes.title')}</DialogTitle>
          </DialogHeader>
          {likers.isPending ? (
            <Skeleton className="h-14 w-full" />
          ) : likers.isError ? (
            <p role="alert" className="text-sm text-destructive">
              {t(errorMessage(likers.error).key)}
            </p>
          ) : (
            <ul className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
              {people.map((person) => (
                <PersonRow key={person.id} member={person}>
                  {person.id !== viewer && !person.connected && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setConnecting({ id: person.id, name: person.displayName })}
                    >
                      {t('network:connect')}
                    </Button>
                  )}
                  {person.id !== viewer && !person.following && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={followOne.isPending}
                      onClick={() => followOne.mutate(person.id)}
                    >
                      {t('network:follow')}
                    </Button>
                  )}
                </PersonRow>
              ))}
            </ul>
          )}
          {likers.hasNextPage && (
            <Button
              type="button"
              variant="outline"
              className="self-start"
              disabled={likers.isFetchingNextPage}
              onClick={() => void likers.fetchNextPage()}
            >
              {t('common:actions.showMore')}
            </Button>
          )}
        </DialogContent>
      </Dialog>
      {connecting && (
        <ConnectDialog
          userId={connecting.id}
          name={connecting.name}
          onClose={() => setConnecting(null)}
        />
      )}
    </>
  );
}
