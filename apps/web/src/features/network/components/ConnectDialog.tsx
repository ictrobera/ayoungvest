import { CONNECTION_NOTE_MAX } from '@ayoungvest/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { sendRequest } from '../api';
import { useNetworkAction } from '../hooks';

import { ROUTES } from '@/app/routes';
import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';

// "Connect" (PP1.5-S05, NET-01, NET-03): an optional note with a counter. The daily limit says when
// more requests are possible, in the member's own time; the pending limit links to the Requests tab.

export function ConnectDialog({
  userId,
  name,
  onClose,
}: {
  userId: string;
  name: string;
  onClose: () => void;
}) {
  const { t } = useTranslation(['network', 'common', 'errors']);
  const { formatDate, formatTime } = useFormat();
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<{ text: string; requests?: boolean } | null>(null);
  const send = useNetworkAction(() => sendRequest(userId, note));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setProblem(null);
    try {
      await send.mutateAsync(undefined);
      onClose();
    } catch (error) {
      const retryAt = isApiError(error) ? error.details?.retryAt : undefined;
      if (
        isApiError(error) &&
        error.code === 'CONNECTION_DAILY_LIMIT' &&
        typeof retryAt === 'string'
      ) {
        const at = new Date(retryAt);
        return setProblem({
          text: t('errors:CONNECTION_DAILY_LIMIT', { time: `${formatDate(at)} ${formatTime(at)}` }),
        });
      }
      const { key, values } = errorMessage(error);
      const requests = isApiError(error) && error.code === 'CONNECTION_PENDING_LIMIT';
      setProblem({ text: t(key, values ?? {}), requests });
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t('network:connectWith', { name })}</DialogTitle>
        </DialogHeader>
        <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-3">
          <Label htmlFor="connect-note">{t('network:note')}</Label>
          <Textarea
            id="connect-note"
            rows={4}
            maxLength={CONNECTION_NOTE_MAX}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <p className="text-sm text-muted-foreground">
            {t('network:noteCount', { used: note.length, max: CONNECTION_NOTE_MAX })}
          </p>
          <div role="alert" className="text-sm text-destructive empty:hidden">
            {problem?.text}
            {problem?.requests && (
              <>
                {' '}
                <Link to={`${ROUTES.network}?tab=requests`} className="underline">
                  {t('network:seeRequests')}
                </Link>
              </>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common:actions.cancel')}
            </Button>
            <Button type="submit" disabled={send.isPending}>
              {t('network:sendRequest')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
