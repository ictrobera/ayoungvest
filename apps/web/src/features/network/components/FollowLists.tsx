import { UserRoundIcon, UsersIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { follow, listFollowers, listFollowing, removeFollower, unfollow } from '../api';
import { useNetworkAction, usePaged } from '../hooks';

import { ConnectDialog } from './ConnectDialog';
import { PersonRow } from './PersonRow';
import { ProfileMoreMenu } from './ProfileMoreMenu';
import { ShowMore } from './ShowMore';

import { keys } from '@/shared/api/keys';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { Button } from '@/shared/ui/button';
import { DropdownMenuItem } from '@/shared/ui/dropdown-menu';

// Following and Followers on the Network page (PP1.5-S08, NET-04, your decisions): people I follow,
// with Unfollow; my followers, newest first, with Connect or Follow back, and a menu to remove
// them (silently) or block them.

export function FollowingList() {
  const { t } = useTranslation(['network']);
  const query = usePaged(keys.network.following(), listFollowing);
  const toggle = useNetworkAction((id: string) => unfollow(id));
  return (
    <QueryBoundary
      query={query}
      isEmpty={(data) => data.pages.every((p) => p.data.length === 0)}
      empty={{
        icon: UserRoundIcon,
        title: t('network:empty.following.title'),
        description: t('network:empty.following.text'),
      }}
    >
      {(data) => (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col gap-2">
            {data.pages
              .flatMap((p) => p.data)
              .map((m) => (
                <PersonRow key={m.id} member={m}>
                  <Button
                    type="button"
                    variant="outline"
                    aria-label={t('network:unfollow', { name: m.displayName })}
                    disabled={toggle.isPending}
                    onClick={() => toggle.mutate(m.id)}
                  >
                    {t('network:following')}
                  </Button>
                </PersonRow>
              ))}
          </ul>
          <ShowMore query={query} />
        </div>
      )}
    </QueryBoundary>
  );
}

export function FollowersList() {
  const { t } = useTranslation(['network']);
  const query = usePaged(keys.network.followers(), listFollowers);
  const followBack = useNetworkAction((id: string) => follow(id));
  const remove = useNetworkAction((id: string) => removeFollower(id));
  const [connecting, setConnecting] = useState<{ id: string; name: string } | null>(null);
  return (
    <QueryBoundary
      query={query}
      isEmpty={(data) => data.pages.every((p) => p.data.length === 0)}
      empty={{
        icon: UsersIcon,
        title: t('network:empty.followers.title'),
        description: t('network:empty.followers.text'),
      }}
    >
      {(data) => (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col gap-2">
            {data.pages
              .flatMap((p) => p.data)
              .map((m) => (
                <PersonRow key={m.id} member={m}>
                  {!m.connected && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setConnecting({ id: m.id, name: m.displayName })}
                    >
                      {t('network:connect')}
                    </Button>
                  )}
                  {!m.following && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={followBack.isPending}
                      onClick={() => followBack.mutate(m.id)}
                    >
                      {t('network:followBack')}
                    </Button>
                  )}
                  <ProfileMoreMenu
                    userId={m.id}
                    name={m.displayName}
                    stay
                    extra={
                      <DropdownMenuItem onSelect={() => remove.mutate(m.id)}>
                        {t('network:removeFollower')}
                      </DropdownMenuItem>
                    }
                  />
                </PersonRow>
              ))}
          </ul>
          <ShowMore query={query} />
          {connecting && (
            <ConnectDialog
              userId={connecting.id}
              name={connecting.name}
              onClose={() => setConnecting(null)}
            />
          )}
        </div>
      )}
    </QueryBoundary>
  );
}
