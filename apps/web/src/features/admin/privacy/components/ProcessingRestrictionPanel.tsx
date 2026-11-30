import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  applyProcessingRestriction,
  getProcessingRestriction,
  liftProcessingRestriction,
} from '../api';

import { ReauthCancelledError, useReauth } from '@/features/auth/useReauth';
import { errorMessage } from '@/shared/api/error-messages';
import { keys } from '@/shared/api/keys';
import { useFormat } from '@/shared/lib/useFormat';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';

// An account's processing restriction on the admin user page (PP1.12-S07b; SRS §5.3; D-547):
// whether it is in force and why; restricting (with a reason the member sees) or lifting needs the
// admin's password again. Admins only.

const REASON_MIN = 3;

export function ProcessingRestrictionPanel({ userId }: { userId: string }) {
  const { t } = useTranslation(['admin', 'errors']);
  const { formatDate } = useFormat();
  const queryClient = useQueryClient();
  const { withReauth, dialog } = useReauth();
  const reasonId = useId();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const query = useQuery({
    queryKey: keys.admin.processingRestriction(userId),
    queryFn: () => getProcessingRestriction(userId),
  });
  if (query.isPending || query.isError) return null;
  const current = query.data;

  const act = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await withReauth(() =>
        current
          ? liftProcessingRestriction(userId)
          : applyProcessingRestriction(userId, reason.trim()),
      );
      setReason('');
      await queryClient.invalidateQueries({ queryKey: keys.admin.processingRestriction(userId) });
      void showToast((toast) => toast.success(t('admin:privacy.restriction.done')));
    } catch (error) {
      if (!(error instanceof ReauthCancelledError)) {
        const { key, values } = errorMessage(error);
        setProblem(t(key, values ?? {}));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-6 flex flex-col gap-3 rounded-md border p-4">
      {dialog}
      <h2 className="text-lg font-semibold">{t('admin:privacy.restriction.title')}</h2>
      <p>
        {current
          ? t('admin:privacy.restriction.active', {
              date: formatDate(new Date(current.appliedAt)),
              reason: current.reason,
            })
          : t('admin:privacy.restriction.none')}
      </p>
      {!current && (
        <div className="flex flex-col gap-2">
          <Label htmlFor={reasonId}>{t('admin:privacy.restriction.reason')}</Label>
          <Textarea
            id={reasonId}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            rows={3}
          />
        </div>
      )}
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      <Button
        variant="outline"
        className="self-start"
        onClick={() => void act()}
        disabled={busy || (!current && reason.trim().length < REASON_MIN)}
      >
        {current ? t('admin:privacy.restriction.lift') : t('admin:privacy.restriction.apply')}
      </Button>
    </section>
  );
}
