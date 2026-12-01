import type { AdminDataRequestDto } from '@ayoungvest/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { decideDataRequest } from '../api';

import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// Answering a data request (PP1.12-S07b; D-545): in progress (no email), done or refused with an
// answer the member sees in the email and in their list.

const STATUSES = ['in_progress', 'completed', 'rejected'] as const;
type Status = (typeof STATUSES)[number];

export function DecideRequestDialog({
  request,
  onClose,
}: {
  request: AdminDataRequestDto;
  onClose: () => void;
}) {
  const { t } = useTranslation(['admin', 'privacy', 'errors']);
  const queryClient = useQueryClient();
  const id = useId();
  const [status, setStatus] = useState<Status>('completed');
  const [resolution, setResolution] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const needsAnswer = status !== 'in_progress';

  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await decideDataRequest(request.id, {
        status,
        ...(resolution.trim() ? { resolution: resolution.trim() } : {}),
      });
      await queryClient.invalidateQueries({ queryKey: keys.admin.dataRequests({}) });
      void showToast((toast) => toast.success(t('admin:privacy.requests.saved')));
      onClose();
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t('admin:privacy.requests.dialogTitle')}</DialogTitle>
        </DialogHeader>
        <p className="text-sm break-words whitespace-pre-wrap">{request.details}</p>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">
            {t('admin:privacy.requests.statusChoice')}
          </legend>
          <RadioGroup value={status} onValueChange={(v) => setStatus(v as Status)}>
            {STATUSES.map((s) => (
              <div key={s} className="flex min-h-11 items-center gap-3">
                <RadioGroupItem id={`${id}-${s}`} value={s} />
                <Label htmlFor={`${id}-${s}`} className="font-normal">
                  {t(`privacy:requests.status.${s}`)}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </fieldset>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-answer`}>{t('admin:privacy.requests.resolution')}</Label>
          <Textarea
            id={`${id}-answer`}
            value={resolution}
            onChange={(e) => setResolution(e.target.value)}
            maxLength={2000}
            rows={4}
            aria-describedby={`${id}-hint`}
          />
          <p id={`${id}-hint`} className="text-sm text-muted-foreground">
            {t('admin:privacy.requests.resolutionHint')}
          </p>
        </div>
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        )}
        <DialogFooter>
          <Button
            onClick={() => void save()}
            disabled={busy || (needsAnswer && resolution.trim().length === 0)}
          >
            {t('admin:privacy.requests.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
