import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { liftSearchRestriction, restrictSearch } from '../api';

import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { ToggleChip } from '@/shared/components/TagPicker';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// An account's search restriction, admins only (PP1.11-S09b, S05c; D-489, D-507): up to 90 days,
// or lift it; both with a reason (audited). Nobody is notified.

const PRESETS = [1, 7, 30, 90] as const;
const DAY_MS = 86_400_000;
const MIN_REASON = 5;
const REASON_MAX = 300;

export function SearchRestrictionDialog({
  userId,
  restricted,
  onClose,
}: {
  userId: string;
  restricted: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation(['admin', 'errors', 'common']);
  const queryClient = useQueryClient();
  const [days, setDays] = useState<number>(7);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setProblem(null);
    setBusy(true);
    try {
      if (restricted) await liftSearchRestriction(userId, reason.trim());
      else {
        const until = new Date(Date.now() + days * DAY_MS).toISOString();
        await restrictSearch(userId, { until, reason: reason.trim() });
      }
      await queryClient.invalidateQueries({ queryKey: keys.admin.all() });
      void showToast((toast) => toast.success(t('admin:moderation.user.done')));
      onClose();
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
      setBusy(false);
    }
  };

  const label = restricted
    ? 'admin:moderation.user.liftSearch'
    : 'admin:moderation.user.restrictSearch';
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t(label)}</DialogTitle>
        </DialogHeader>
        {!restricted && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">
              {t('admin:moderation.user.searchFor')}
            </legend>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((d) => (
                <ToggleChip key={d} pressed={days === d} onToggle={() => setDays(d)}>
                  {t('admin:moderation.form.days', { count: d })}
                </ToggleChip>
              ))}
            </div>
          </fieldset>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="search-reason">{t('admin:moderation.form.reason')}</Label>
          <Textarea
            id="search-reason"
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
