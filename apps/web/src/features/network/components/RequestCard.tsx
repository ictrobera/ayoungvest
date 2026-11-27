import type { ConnectionRequestDto } from '@ayoungvest/shared';
import { useTranslation } from 'react-i18next';

import { acceptRequest, declineRequest, sendRequest, withdrawRequest } from '../api';
import { useNetworkAction } from '../hooks';

import { PersonRow } from './PersonRow';

import { ReportMenu } from '@/features/reports/components/ReportMenu';
import { errorMessage } from '@/shared/api/error-messages';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { showToast } from '@/shared/ui/toast';

// A connection request in the Requests tab (PP1.5-S07, NET-01, NET-02): received ones with the
// note and Accept / Decline; sent ones read "Pending — expires …" until they expire, declined or
// not (silent decline), then "Expired" with "Send again". A request that changed meanwhile simply
// refreshes the list. A received request's note can be reported from its ⋯ menu (PP1.11-S07b).

const NOTE = 'connection_request_note';

export function RequestCard({
  request,
  direction,
}: {
  request: ConnectionRequestDto;
  direction: 'incoming' | 'outgoing';
}) {
  const { t } = useTranslation(['network', 'errors']);
  const { formatDate } = useFormat();
  const run = useNetworkAction((action: () => Promise<unknown>) => action());
  const act = (action: () => Promise<unknown>) =>
    run.mutate(action, {
      onError: (error) => {
        const { key, values } = errorMessage(error);
        void showToast((toast) => toast.error(t(key, values ?? {})));
      },
    });
  const { id, member } = request;

  if (direction === 'incoming') {
    return (
      <PersonRow
        member={member}
        detail={request.note && <p className="text-sm whitespace-pre-line">{request.note}</p>}
      >
        <Button type="button" disabled={run.isPending} onClick={() => act(() => acceptRequest(id))}>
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
        {request.note && <ReportMenu targetType={NOTE} targetId={id} />}
      </PersonRow>
    );
  }
  const expired = request.status === 'expired';
  return (
    <PersonRow
      member={member}
      detail={
        <p className="text-sm text-muted-foreground">
          {expired
            ? t('network:expired')
            : t('network:pendingUntil', { date: formatDate(new Date(request.expiresAt)) })}
        </p>
      }
    >
      {expired ? (
        <Button
          type="button"
          variant="outline"
          disabled={run.isPending}
          onClick={() => act(() => sendRequest(member.id, ''))}
        >
          {t('network:sendAgain')}
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          disabled={run.isPending}
          onClick={() => act(() => withdrawRequest(id))}
        >
          {t('network:withdraw')}
        </Button>
      )}
    </PersonRow>
  );
}
