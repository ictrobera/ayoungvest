import {
  limits,
  REPORT_REASONS,
  type ReportReason,
  type ReportTargetType,
} from '@ayoungvest/shared';
import { FlagIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { sendReport } from '../api';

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
import { DropdownMenuItem } from '@/shared/ui/dropdown-menu';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// Reporting (PP1.11-S07a; TRS-01; D-495): one dialog for every reportable item, opened from the
// item's ⋯ menu (never a visible button) and never on your own items. A reason (label and hint)
// and optional details; the answer is a generic thanks. Limits, "already reported" and the rest
// come from the API's error texts.

const MAX = limits.moderation.reportDetailsMax;
const COUNT_ID = 'report-details-count';

export function ReportDialog({
  targetType,
  targetId,
  onClose,
}: {
  targetType: ReportTargetType;
  targetId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation(['moderation', 'common', 'errors']);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reason) return setProblem(t('moderation:report.chooseReason'));
    setProblem(null);
    setBusy(true);
    try {
      await sendReport({ targetType, targetId, reason, details });
      onClose();
      void showToast((toast) => toast.success(t('moderation:report.thanks')));
    } catch (error) {
      const { key, values } = errorMessage(error);
      setProblem(t(key, values ?? {}));
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(`moderation:report.title.${targetType}`)}</DialogTitle>
          <DialogDescription>{t('moderation:report.intro')}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
          <ReasonList value={reason} onChange={setReason} />
          <div className="flex flex-col gap-2">
            <Label htmlFor="report-details">{t('moderation:report.details')}</Label>
            <Textarea
              id="report-details"
              rows={3}
              maxLength={MAX}
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              aria-describedby={COUNT_ID}
            />
            <p id={COUNT_ID} className="text-sm text-muted-foreground">
              {t('moderation:report.detailsCount', { used: details.length, max: MAX })}
            </p>
          </div>
          <div role="alert" className="text-sm text-destructive empty:hidden">
            {problem}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common:actions.cancel')}
            </Button>
            <Button type="submit" disabled={busy}>
              {t('common:report.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The seven reasons with their hints (also inside the remove and block dialogs, S07b). */
export function ReasonList({
  value,
  onChange,
  idPrefix = 'report',
}: {
  value: ReportReason | null;
  onChange: (reason: ReportReason) => void;
  idPrefix?: string;
}) {
  const { t } = useTranslation('moderation');
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{t('moderation:report.reason')}</legend>
      <RadioGroup value={value ?? ''} onValueChange={(next) => onChange(next as ReportReason)}>
        {REPORT_REASONS.map((code) => (
          <div key={code} className="flex items-start gap-3">
            <RadioGroupItem
              id={`${idPrefix}-${code}`}
              value={code}
              aria-describedby={`${idPrefix}-${code}-hint`}
              className="mt-1"
            />
            <div className="flex flex-col">
              <Label htmlFor={`${idPrefix}-${code}`}>{t(`moderation:reasons.${code}.label`)}</Label>
              <span id={`${idPrefix}-${code}-hint`} className="text-sm text-muted-foreground">
                {t(`moderation:reasons.${code}.hint`)}
              </span>
            </div>
          </div>
        ))}
      </RadioGroup>
    </fieldset>
  );
}

/**
 * "Report" for an item's ⋯ menu, and its dialog (rendered outside the menu, which closes):
 * `const report = useReport('post', id)`, then `{report.item}` in the menu and `{report.dialog}`.
 */
export function useReport(targetType: ReportTargetType, targetId: string) {
  const { t } = useTranslation('common');
  const [open, setOpen] = useState(false);
  return {
    item: (
      <DropdownMenuItem onSelect={() => setOpen(true)}>
        <FlagIcon aria-hidden />
        {t('common:report.open')}
      </DropdownMenuItem>
    ),
    dialog: open ? (
      <ReportDialog targetType={targetType} targetId={targetId} onClose={() => setOpen(false)} />
    ) : null,
  };
}
