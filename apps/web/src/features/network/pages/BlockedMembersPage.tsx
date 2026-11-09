import { ShieldOffIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { listBlocked, unblockMember } from '../api';
import { PersonRow } from '../components/PersonRow';
import { ShowMore } from '../components/ShowMore';
import { useNetworkAction, usePaged } from '../hooks';

import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';

// Settings → Blocked members (PP1.5-S08, TRS-02): the people I blocked, with Unblock after a
// confirmation. Unblocking gives a clean slate: nothing removed comes back, nobody is notified.

export function BlockedMembersPage() {
  const { t } = useTranslation(['network', 'common']);
  const query = usePaged(keys.network.blocked(), listBlocked);
  const unblock = useNetworkAction((id: string) => unblockMember(id));
  const [confirming, setConfirming] = useState<{ id: string; name: string } | null>(null);

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col gap-4 py-6">
      <PageMeta title={t('common:settings.blockedSection')} />
      <h1 className="text-2xl font-semibold tracking-tight">
        {t('common:settings.blockedSection')}
      </h1>
      <QueryBoundary
        query={query}
        isEmpty={(data) => data.pages.every((p) => p.data.length === 0)}
        empty={{
          icon: ShieldOffIcon,
          title: t('network:empty.blocked.title'),
          description: t('network:empty.blocked.text'),
        }}
      >
        {(data) => (
          <>
            <ul className="flex flex-col gap-2">
              {data.pages
                .flatMap((p) => p.data)
                .map((m) => (
                  <PersonRow key={m.id} member={m}>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setConfirming({ id: m.id, name: m.displayName })}
                    >
                      {t('network:unblock')}
                    </Button>
                  </PersonRow>
                ))}
            </ul>
            <ShowMore query={query} />
          </>
        )}
      </QueryBoundary>
      {confirming && (
        <Dialog open onOpenChange={(open) => !open && setConfirming(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('network:unblockTitle', { name: confirming.name })}</DialogTitle>
              <DialogDescription>
                {t('network:unblockText', { name: confirming.name })}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setConfirming(null)}>
                {t('common:actions.cancel')}
              </Button>
              <Button
                type="button"
                onClick={() => {
                  unblock.mutate(confirming.id);
                  setConfirming(null);
                }}
              >
                {t('network:unblockConfirm', { name: confirming.name })}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
