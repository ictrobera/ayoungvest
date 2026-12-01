import { useQuery } from '@tanstack/react-query';
import { ArchiveIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { getRetentionReview } from '../api';

import { keys } from '@/shared/api/keys';
import { PageMeta } from '@/shared/components/PageMeta';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useFormat } from '@/shared/lib/useFormat';

// Admin → Retention review (PP1.12-S07b; SRS §5.2; D-551): the monthly counts of moderation records
// and audit events past the review period, and the oldest records still held. Nothing is deleted.

export function RetentionReviewPage() {
  const { t } = useTranslation('admin');
  const { formatDate } = useFormat();
  const query = useQuery({ queryKey: keys.admin.retentionReview(), queryFn: getRetentionReview });
  const date = (iso: string | null) =>
    iso ? formatDate(new Date(iso)) : t('privacy.retention.none');
  return (
    <section className="flex flex-col gap-4">
      <PageMeta title={t('privacy.retention.title')} />
      <h1 className="text-2xl font-semibold tracking-tight">{t('privacy.retention.title')}</h1>
      <QueryBoundary query={query}>
        {(review) => (
          <div className="flex flex-col gap-4">
            <p className="text-muted-foreground">
              {t('privacy.retention.intro', { count: review.reviewDays })}
            </p>
            <ul className="flex flex-col gap-1">
              <li>
                {t('privacy.retention.oldestModeration', { date: date(review.oldestModerationAt) })}
              </li>
              <li>{t('privacy.retention.oldestAudit', { date: date(review.oldestAuditAt) })}</li>
            </ul>
            <h2 className="text-lg font-semibold">{t('privacy.retention.runsTitle')}</h2>
            {review.runs.length === 0 ? (
              <div className="flex flex-col items-start gap-1 rounded-md border p-4">
                <ArchiveIcon aria-hidden className="size-6 text-muted-foreground" />
                <p className="font-medium">{t('privacy.retention.emptyTitle')}</p>
                <p className="text-muted-foreground">{t('privacy.retention.emptyText')}</p>
              </div>
            ) : (
              <ul className="flex flex-col divide-y rounded-md border">
                {review.runs.map((run) => (
                  <li key={run.id} className="px-4 py-3">
                    {t('privacy.retention.runLine', {
                      date: formatDate(new Date(run.ranAt)),
                      moderation: run.moderationCount,
                      audit: run.auditCount,
                    })}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </QueryBoundary>
    </section>
  );
}
