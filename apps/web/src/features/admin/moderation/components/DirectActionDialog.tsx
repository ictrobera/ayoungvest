import { limits, type ReportReason } from '@ayoungvest/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { actOnUser } from '../api';

import { useSuspension } from './SuspensionPicker';

import { ReasonList } from '@/features/reports/components/ReportDialog';
import { isApiError } from '@/shared/api/api-error';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// A direct action on a person (PP1.11-S09b; TRS-04; D-507): warn, suspend, ban, or lift a
// suspension, with the exact reason and a reason for the record. A suspension suggestion at the
// warning threshold is the server's check: when it asks, the reason for not suspending appears.

type Direct = 'warn_user' | 'suspend_user' | 'ban_user' | 'unsuspend_user';
const MIN_REASON = 5;
const REASON_MAX = limits.moderation.actionReasonMax;
const UNSUSPEND = 'unsuspend_user';
const CODE_PREFIX = 'direct-code';
/** Lifting a suspension has no reason category of its own. */
const LIFT_CODE: ReportReason = 'other';

export function DirectActionDialog({
  userId,
  name,
  suspended,
  onClose,
}: {
  userId: string;
  name: string;
  suspended: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation(['admin', 'moderation', 'errors', 'common']);
  const queryClient = useQueryClient();
  const actions: Direct[] = suspended
    ? ['unsuspend_user', 'suspend_user', 'ban_user']
    : ['warn_user', 'suspend_user', 'ban_user'];
  const [action, setAction] = useState<Direct | null>(null);
  const [code, setCode] = useState<ReportReason | null>(null);
  const [reason, setReason] = useState('');
  const suspension = useSuspension();
  const [problem, setProblem] = useState<string | null>(null);
  const [needOverride, setNeedOverride] = useState(false);
  const [override, setOverride] = useState('');
  const [busy, setBusy] = useState(false);
  const ready =
    action !== null &&
    reason.trim().length >= MIN_REASON &&
    (action === UNSUSPEND || code !== null) &&
    (action !== 'suspend_user' || suspension.ready) &&
    (!needOverride || action !== 'warn_user' || override.trim().length >= MIN_REASON);

  const submit = async () => {
    if (!action || !ready) return;
    setProblem(null);
    setBusy(true);
    try {
      await actOnUser(userId, {
        action,
        reason: reason.trim(),
        reasonCode: action === UNSUSPEND ? LIFT_CODE : code,
        until: action === 'suspend_user' ? suspension.until()!.toISOString() : null,
        alsoWarn: false,
        abusiveReportIds: [],
        suggestionOverrideReason: needOverride && action === 'warn_user' ? override.trim() : null,
      });
      await queryClient.invalidateQueries({ queryKey: keys.admin.all() });
      void showToast((toast) => toast.success(t('admin:moderation.user.done')));
      onClose();
    } catch (error) {
      const fields = isApiError(error)
        ? (error.details?.fieldErrors as Record<string, unknown> | undefined)
        : undefined;
      if (fields?.suggestionOverrideReason) {
        setNeedOverride(true);
        setBusy(false);
        return;
      }
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('admin:moderation.user.actTitle', { name })}</DialogTitle>
        </DialogHeader>
        <RadioGroup
          value={action ?? ''}
          onValueChange={(value) => setAction(value as Direct)}
          aria-label={t('admin:moderation.form.action')}
        >
          {actions.map((a) => (
            <div key={a} className="flex items-center gap-3">
              <RadioGroupItem id={`direct-${a}`} value={a} />
              <Label htmlFor={`direct-${a}`}>{t(`admin:moderation.user.choices.${a}`)}</Label>
            </div>
          ))}
        </RadioGroup>
        {action && action !== UNSUSPEND && (
          <ReasonList value={code} onChange={setCode} idPrefix={CODE_PREFIX} />
        )}
        {action === 'suspend_user' && suspension.field}
        {needOverride && action === 'warn_user' && (
          <div role="status" className="flex flex-col gap-2 rounded-md border border-amber-500 p-3">
            <p className="font-medium">{t('admin:moderation.user.suggest')}</p>
            <Label htmlFor="direct-override">{t('admin:moderation.form.override')}</Label>
            <Textarea
              id="direct-override"
              rows={2}
              maxLength={limits.moderation.overrideReasonMax}
              value={override}
              onChange={(event) => setOverride(event.target.value)}
            />
          </div>
        )}
        {action && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="direct-reason">{t('admin:moderation.form.reason')}</Label>
            <Textarea
              id="direct-reason"
              rows={3}
              maxLength={REASON_MAX}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
        )}
        <div role="alert" className="text-sm text-destructive empty:hidden">
          {problem}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          {action && (
            <Button
              type="button"
              variant={action === UNSUSPEND ? 'default' : 'destructive'}
              disabled={busy || !ready}
              onClick={() => void submit()}
            >
              {t(`admin:moderation.user.confirm.${action}`, { name })}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
