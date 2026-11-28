import type { ReportReason, ReportTargetType } from '@ayoungvest/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { sendReport } from '../api';

import { ReasonList } from './ReportDialog';

import { errorMessage } from '@/shared/api/error-messages';
import { i18next } from '@/shared/i18n';
import { Checkbox } from '@/shared/ui/checkbox';
import { Label } from '@/shared/ui/label';
import { showToast } from '@/shared/ui/toast';

// "Also report" inside another dialog (PP1.11-S07b, D-497): removing a comment or an update, or
// blocking someone. Ticking it shows the reasons; one is required. `send` reports, or does nothing
// when the box is unticked.

const PREFIX = 'also-report';

export function useAlsoReport(targetType: ReportTargetType, targetId: string, label: string) {
  const [on, setOn] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  return {
    /** Ticked without a reason: the dialog's button waits. */
    incomplete: on && !reason,
    send: () =>
      on && reason
        ? sendReport({ targetType, targetId, reason, details: '' }).then(() => undefined)
        : Promise.resolve(),
    field: (
      <AlsoReportField label={label} on={on} setOn={setOn} reason={reason} setReason={setReason} />
    ),
  };
}

/** The removal went ahead; the report didn't (its own error text). */
export function reportFailed(error: unknown): void {
  const { key, values } = errorMessage(error);
  void showToast((toast) => toast.error(i18next.t(key, values ?? {})));
}

function AlsoReportField({
  label,
  on,
  setOn,
  reason,
  setReason,
}: {
  label: string;
  on: boolean;
  setOn: (on: boolean) => void;
  reason: ReportReason | null;
  setReason: (reason: ReportReason) => void;
}) {
  const { t } = useTranslation('moderation');
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Checkbox id={PREFIX} checked={on} onCheckedChange={(next) => setOn(next === true)} />
        <Label htmlFor={PREFIX}>{label}</Label>
      </div>
      {on && (
        <>
          <ReasonList value={reason} onChange={setReason} idPrefix={PREFIX} />
          <p className="text-sm text-muted-foreground">{t('moderation:report.alsoPrivate')}</p>
        </>
      )}
    </div>
  );
}
