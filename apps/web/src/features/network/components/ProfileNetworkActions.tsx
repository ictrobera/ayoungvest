import { useTranslation } from 'react-i18next';

import { follow, unfollow } from '../api';
import { useConnectionStatus, useNetworkAction } from '../hooks';

import { ConnectButton } from './ConnectButton';
import { ProfileMoreMenu } from './ProfileMoreMenu';

import { VerifyEmailPrompt } from '@/features/auth/components/VerifyEmailPrompt';
import { useSession } from '@/features/auth/useSession';
import { errorMessage } from '@/shared/api/error-messages';
import { Button } from '@/shared/ui/button';
import { showToast } from '@/shared/ui/toast';

// Connect and Follow on someone else's profile (PP1.5-S05, NET-01–04, ACC-03): signed-in members
// only; until the email is confirmed, the verify prompt takes their place.

export function ProfileNetworkActions({ userId, name }: { userId: string; name: string }) {
  const { t } = useTranslation(['network', 'errors']);
  const signedIn = !!useSession().data?.user;
  const status = useConnectionStatus(userId, signedIn);
  const toggle = useNetworkAction((following: boolean) =>
    following ? unfollow(userId) : follow(userId),
  );
  if (!signedIn || !status.data) return null;
  const following = status.data.following;

  return (
    <VerifyEmailPrompt>
      <ConnectButton status={status.data} userId={userId} name={name} />
      <Button
        type="button"
        variant="outline"
        aria-pressed={following}
        aria-label={following ? t('network:unfollow', { name }) : undefined}
        disabled={toggle.isPending}
        onClick={() =>
          toggle.mutate(following, {
            onError: (error) => {
              const { key, values } = errorMessage(error);
              void showToast((toast) => toast.error(t(key, values ?? {})));
            },
          })
        }
      >
        {following ? t('network:following') : t('network:follow')}
      </Button>
      <ProfileMoreMenu userId={userId} name={name} />
    </VerifyEmailPrompt>
  );
}
