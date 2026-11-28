import type { ModerationNoticeDto } from '@ayoungvest/shared';
import { ShieldAlertIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

// What the owner sees on their own hidden or removed item (PP1.11-S10b; TRS-05; D-459, D-513):
// hidden ("only you can see this") or removed, the reason in plain words, and "Appeal" (always;
// the appeal page says when it is too late, already appealed or reversed). Others never see it.

export function ModerationNotice({ notice }: { notice: ModerationNoticeDto }) {
  const { t } = useTranslation('moderation');
  return (
    <div
      role="status"
      className="flex flex-wrap items-start gap-x-3 gap-y-1 rounded-md border border-amber-500 p-3 text-sm"
    >
      <ShieldAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1">
        <span className="font-medium">{t(`moderation:notice.${notice.state}`)}</span>
        {notice.reasonCode && (
          <>
            {' '}
            {t('moderation:notice.reason', {
              reason: t(`moderation:reasons.${notice.reasonCode}.label`),
            })}
          </>
        )}
      </p>
      {notice.actionId && (
        <Link to={`/appeals/${notice.actionId}`} className="font-medium underline">
          {t('moderation:notice.appeal')}
        </Link>
      )}
    </div>
  );
}
