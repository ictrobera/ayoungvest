import { limits, type ModerationAppealDto } from '@ayoungvest/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { decideAppeal } from '../api';

import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// Deciding an appeal (PP1.11-S09a; D-493, D-505): the appeal, the original action with its reason
// category and the moderator's reason for the record, when it is due, and the case; then Uphold or
// Overturn with a written reason (internal: the person hears the outcome only).

const DECISIONS = ['upheld', 'overturned'] as const;
const MIN_REASON = 5;
const REASON_MAX = limits.moderation.decisionReasonMax;

export function DecideAppealDialog({
  appeal,
  onClose,
}: {
  appeal: ModerationAppealDto;
  onClose: () => void;
}) {
  const { t } = useTranslation(['admin', 'moderation', 'errors']);
  const { formatDate, formatRelative } = useFormat();
  const queryClient = useQueryClient();
  const [decision, setDecision] = useState<'upheld' | 'overturned' | null>(null);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { action } = appeal;

  const submit = async () => {
    if (!decision) return;
    setProblem(null);
    setBusy(true);
    try {
      await decideAppeal(appeal.id, { decision, reason: reason.trim() });
      await queryClient.invalidateQueries({ queryKey: keys.admin.all() });
      void showToast((toast) => toast.success(t('admin:moderation.appeals.done')));
      onClose();
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('admin:moderation.appeals.decideTitle')}</DialogTitle>
        </DialogHeader>
        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted-foreground">{t('admin:moderation.appeals.action')}</dt>
          <dd>
            {[
              t(`moderation:actions.${action.action}`),
              t(`moderation:itemTypes.${action.targetType}`),
              action.reasonCode && t(`moderation:reasons.${action.reasonCode}.label`),
              formatDate(new Date(action.createdAt)),
            ]
              .filter(Boolean)
              .join(' · ')}
          </dd>
          <dt className="text-muted-foreground">{t('admin:moderation.appeals.record')}</dt>
          <dd className="break-words">{action.reason}</dd>
          <dt className="text-muted-foreground">{t('admin:moderation.appeals.message')}</dt>
          <dd className="break-words whitespace-pre-wrap">{appeal.message}</dd>
          <dt className="text-muted-foreground">{t('admin:moderation.appeals.dueLabel')}</dt>
          <dd>{formatRelative(new Date(appeal.reviewDueAt))}</dd>
        </dl>
        {action.caseId && (
          <Link
            to={`/admin/moderation/cases/${action.caseId}`}
            className="self-start text-sm underline"
          >
            {t('admin:moderation.appeals.openCase')}
          </Link>
        )}
        <RadioGroup
          value={decision ?? ''}
          onValueChange={(value) => setDecision(value as 'upheld' | 'overturned')}
          aria-label={t('admin:moderation.appeals.decision')}
        >
          {DECISIONS.map((d) => (
            <div key={d} className="flex items-start gap-3">
              <RadioGroupItem id={`appeal-${d}`} value={d} className="mt-1" />
              <div className="flex flex-col">
                <Label htmlFor={`appeal-${d}`}>
                  {t(`admin:moderation.appeals.choices.${d}.label`)}
                </Label>
                <span className="text-sm text-muted-foreground">
                  {t(`admin:moderation.appeals.choices.${d}.hint`)}
                </span>
              </div>
            </div>
          ))}
        </RadioGroup>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="appeal-reason">{t('admin:moderation.form.reason')}</Label>
          <Textarea
            id="appeal-reason"
            rows={3}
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
            disabled={busy || !decision || reason.trim().length < MIN_REASON}
            onClick={() => void submit()}
          >
            {t(
              decision === 'overturned'
                ? 'admin:moderation.appeals.overturn'
                : 'admin:moderation.appeals.uphold',
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
