import type { DeadlineLabelDto, FieldView, OpportunitySummaryDto } from '@ayoungvest/shared';
import { CalendarClockIcon, CircleHelpIcon, ShieldCheckIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useFormat } from '@/shared/lib/useFormat';
import { Badge } from '@/shared/ui/badge';

// The labels a listing carries everywhere (PP1.10-S06b; OPP-01, OPP-02, OPP-04; D-422): who
// checked it, its deadline in the source's zone (and the reader's own time when that differs),
// "Unconfirmed — check the source" and "Not stated by source", "Last checked", "Closed" and
// "Under review". Never blank, never guessed.

/** The deadline label's text (D-422: "Closes today", "1 day left", "N days left", "Closed"…). */
export function useDeadlineText() {
  const { t } = useTranslation(['opportunities']);
  return (label: DeadlineLabelDto): string => {
    switch (label.kind) {
      case 'rolling':
        return t('opportunities:deadline.rolling');
      case 'closed':
        return t('opportunities:deadline.closed');
      case 'deadline_unconfirmed':
        return t('opportunities:deadline.unconfirmed');
      case 'closes_in_hours':
        return label.today
          ? t('opportunities:deadline.today')
          : t('opportunities:deadline.hours', { count: label.hours });
      case 'days_left':
        return t('opportunities:deadline.days', { count: label.days });
    }
  };
}

/** The calendar day at `at` in `zone`, as a Date at noon UTC (so formatting can't shift it). */
function dayIn(at: Date, zone: string): Date {
  const [year, month, day] = new Intl.DateTimeFormat('en-CA', { timeZone: zone })
    .format(at)
    .split('-')
    .map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day, 12));
}
const timeIn = (at: Date, zone: string) =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone }).format(
    at,
  );
const zoneName = (at: Date, zone: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: 'short' })
    .formatToParts(at)
    .find((part) => part.type === 'timeZoneName')?.value ?? zone;
const viewerZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function VerificationLabel({ listing }: { listing: OpportunitySummaryDto }) {
  const { t } = useTranslation(['opportunities']);
  const { formatDate } = useFormat();
  const { verified, verifiedAt } = listing.verification;
  return verified && verifiedAt ? (
    <p className="flex items-center gap-1.5 text-sm text-primary">
      <ShieldCheckIcon aria-hidden className="size-4" />
      {t('opportunities:labels.verified', { date: formatDate(new Date(verifiedAt)) })}
    </p>
  ) : (
    <p className="text-sm text-muted-foreground">{t('opportunities:labels.unverified')}</p>
  );
}

/** The deadline as the source states it, then the reader's own time when the zone differs. */
export function DeadlineLabel({ listing }: { listing: OpportunitySummaryDto }) {
  const { t } = useTranslation(['opportunities']);
  const { formatDate } = useFormat();
  const left = useDeadlineText()(listing.deadline.label);
  const { at, timezone, dateOnly, unconfirmed } = listing.deadline;
  const lines: string[] = [];
  if (at && timezone && !unconfirmed) {
    const when = new Date(at);
    const date = formatDate(dayIn(when, timezone));
    const zone = zoneName(when, timezone);
    lines.push(
      dateOnly
        ? t('opportunities:labels.deadlineEndOfDay', { date, zone })
        : t('opportunities:labels.deadlineAt', { date, time: timeIn(when, timezone), zone }),
    );
    const mine = viewerZone();
    if (zoneName(when, mine) !== zone) {
      lines.push(
        t('opportunities:labels.yourTime', {
          date: formatDate(dayIn(when, mine)),
          time: timeIn(when, mine),
        }),
      );
    }
  }
  return (
    <div className="flex flex-col gap-0.5 text-sm">
      <p className="flex flex-wrap items-center gap-x-1.5">
        <CalendarClockIcon aria-hidden className="size-4 text-muted-foreground" />
        {lines[0] ? <span>{lines[0]}</span> : null}
        <span className={lines[0] ? 'text-muted-foreground' : ''}>
          {lines[0] ? `· ${left}` : left}
        </span>
      </p>
      {lines[1] ? <p className="ps-5.5 text-muted-foreground">{lines[1]}</p> : null}
    </div>
  );
}

/** OPP-04: a value, the value with "Unconfirmed — check the source", or "Not stated by source". */
export function FieldValue<T>({
  field,
  children,
}: {
  field: FieldView<T>;
  children: (value: T) => ReactNode;
}) {
  const { t } = useTranslation(['opportunities']);
  if (field.state === 'not_stated') {
    return (
      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <CircleHelpIcon aria-hidden className="size-4" />
        {t('opportunities:labels.notStated')}
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      <span>{children(field.value)}</span>
      {field.state === 'unconfirmed' ? (
        <Badge variant="outline">{t('opportunities:labels.unconfirmed')}</Badge>
      ) : null}
    </span>
  );
}

export function LastChecked({ at }: { at: string }) {
  const { t } = useTranslation(['opportunities']);
  const { formatDate } = useFormat();
  return (
    <p className="text-xs text-muted-foreground">
      {t('opportunities:labels.lastChecked', { date: formatDate(new Date(at)) })}
    </p>
  );
}

/** "Closed" and "Under review" (P1.11 sets the review state). */
export function StatusBadges({ listing }: { listing: OpportunitySummaryDto }) {
  const { t } = useTranslation(['opportunities']);
  return (
    <>
      {listing.status === 'closed' ? (
        <Badge variant="outline">{t('opportunities:deadline.closed')}</Badge>
      ) : null}
      {listing.underReview ? (
        <Badge variant="secondary">{t('opportunities:labels.underReview')}</Badge>
      ) : null}
    </>
  );
}
