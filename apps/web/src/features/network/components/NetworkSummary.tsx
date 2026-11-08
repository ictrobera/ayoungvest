import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { getMutualConnections, getNetworkCounts } from '../api';

import { useSession } from '@/features/auth/useSession';
import { profilePath } from '@/features/profile/resolve-param';
import { keys } from '@/shared/api/keys';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog';

// Counts and mutual connections on a profile (PP1.5-S06, NET-02, your "lists privacy" decision):
// counts for anyone who can see the profile, mutual connections for signed-in members on someone
// else's profile. Whatever the API refuses (hidden, private) is simply left out.

export function NetworkSummary({ userId, own }: { userId: string; own: boolean }) {
  const { t } = useTranslation(['network']);
  const signedIn = !!useSession().data?.user;
  const [open, setOpen] = useState(false);
  const counts = useQuery({
    queryKey: keys.network.counts(userId),
    queryFn: () => getNetworkCounts(userId),
    retry: false,
  });
  const mutuals = useQuery({
    queryKey: keys.network.mutuals(userId),
    queryFn: () => getMutualConnections(userId),
    enabled: signedIn && !own,
    retry: false,
  });
  const shared = mutuals.data;
  const [first] = shared?.members ?? [];

  return (
    <div className="flex flex-col gap-1 text-sm text-muted-foreground">
      {counts.data && (
        <p>
          {t('network:connectionsCount', { count: counts.data.connections })}
          {' · '}
          {t('network:followersCount', { count: counts.data.followers })}
        </p>
      )}
      {shared && first && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="self-start text-left underline-offset-4 hover:underline"
        >
          {shared.total === 1
            ? t('network:mutualOne', { name: first.displayName })
            : t('network:mutualMore', { name: first.displayName, count: shared.total - 1 })}
        </button>
      )}
      {open && shared && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent aria-describedby={undefined}>
            <DialogHeader>
              <DialogTitle>{t('network:mutualTitle')}</DialogTitle>
            </DialogHeader>
            <ul className="flex flex-col gap-2">
              {shared.members.map((m) => (
                <li key={m.id}>
                  <Link
                    to={profilePath(m.id)}
                    className="flex items-center gap-3 rounded-md p-2 hover:bg-accent"
                  >
                    <Avatar className="size-9">
                      {m.avatarUrl && <AvatarImage src={m.avatarUrl} alt="" />}
                      <AvatarFallback aria-hidden>
                        {m.displayName.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <span className="font-medium">{m.displayName}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
