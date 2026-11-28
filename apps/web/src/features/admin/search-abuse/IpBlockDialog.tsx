import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { blockIp, liftIpBlock } from '@/features/admin/moderation/api';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { ToggleChip } from '@/shared/components/TagPicker';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// Blocking a visitor's hashed IP from search, or lifting the block (PP1.11-S09c, S05c; D-489,
// D-509): 1 hour, 24 hours (the default), 7 or 30 days, with a reason; audited, nobody notified.

const PRESETS = [1, 24, 168, 720] as const;
const DEFAULT_HOURS = 24;
const MIN_REASON = 5;
const REASON_MAX = 300;
const REASON_ID = 'ip-block-reason';

export function IpBlockDialog({
  ipHash,
  lift = false,
  onClose,
}: {
  ipHash: string;
  lift?: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation(['admin', 'errors', 'common']);
  const queryClient = useQueryClient();
  const [hours, setHours] = useState<number>(DEFAULT_HOURS);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const label = lift ? 'admin:searchAbuse.liftIp' : 'admin:searchAbuse.blockIp';

  const submit = async () => {
    setProblem(null);
    setBusy(true);
    try {
      if (lift) await liftIpBlock(ipHash, reason.trim());
      else await blockIp({ ipHash, hours, reason: reason.trim() });
      await queryClient.invalidateQueries({ queryKey: keys.admin.searchAbuse() });
      void showToast((toast) => toast.success(t('admin:moderation.user.done')));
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
          <DialogTitle>
            {t(label)} · {t('admin:searchAbuse.visitor', { code: ipHash.slice(0, 8) })}
          </DialogTitle>
        </DialogHeader>
        {!lift && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">{t('admin:searchAbuse.blockFor')}</legend>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((h) => (
                <ToggleChip key={h} pressed={hours === h} onToggle={() => setHours(h)}>
                  {t(`admin:searchAbuse.durations.h${h}`)}
                </ToggleChip>
              ))}
            </div>
          </fieldset>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={REASON_ID}>{t('admin:moderation.form.reason')}</Label>
          <Textarea
            id={REASON_ID}
            rows={2}
            maxLength={REASON_MAX}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
        <div role="alert" className="text-sm text-destructive empty:hidden">
          {problem}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button
            type="button"
            disabled={busy || reason.trim().length < MIN_REASON}
            onClick={() => void submit()}
          >
            {t(label)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
