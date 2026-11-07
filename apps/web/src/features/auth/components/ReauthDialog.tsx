import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useReauthenticate } from '../hooks';
import { useCountdown } from '../useCountdown';

import { isApiError } from '@/shared/api/api-error';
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
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

// "Confirm it's you" (PP1.1-S13, SEC-03; copy D-247). Asks for the current password and calls
// POST /auth/reauthenticate. Wrong password and lockout reuse the approved messages (the lockout
// counts down). Radix traps focus and returns it to whatever opened the action. Used through
// useReauth, never alone.

export function ReauthDialog({
  open,
  onConfirmed,
  onCancel,
}: {
  open: boolean;
  onConfirmed: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation(['auth', 'errors']);
  const reauth = useReauthenticate();
  const countdown = useCountdown();
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const stillLocked = locked && countdown.seconds > 0;

  const close = () => {
    setPassword('');
    setProblem(null);
    setLocked(false);
    onCancel();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setProblem(null);
    setLocked(false);
    try {
      await reauth.mutateAsync(password);
      setPassword('');
      onConfirmed();
    } catch (error) {
      if (isApiError(error) && error.code === 'SIGN_IN_LOCKED' && error.retryAfterSec) {
        countdown.start(error.retryAfterSec);
        setLocked(true);
        return;
      }
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('auth:reauth.title')}</DialogTitle>
          <DialogDescription>{t('errors:REAUTH_REQUIRED')}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-3">
          <Label htmlFor="reauth-password">{t('auth:reauth.currentPassword')}</Label>
          <Input
            id="reauth-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <div role="alert" className="text-sm text-destructive empty:hidden">
            {stillLocked ? t('auth:signIn.lockedCountdown', { time: countdown.clock }) : problem}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              {t('auth:reauth.cancel')}
            </Button>
            <Button type="submit" disabled={reauth.isPending || stillLocked || password === ''}>
              {t('auth:reauth.continue')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
