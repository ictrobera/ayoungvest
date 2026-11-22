import type { DeadlineLabelDto, OpportunitySummaryDto } from '@ayoungvest/shared';
import { CalendarClockIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { opportunityPath } from '@/app/routes';

// A Hub result (PP1.10-S06a; OPP-02, OPP-05): the title (opening the listing), organization and
// type, and how long is left, in the viewer's days. S06b adds the verification label, the deadline
// in the source's zone, the "Unconfirmed" tags, "Last checked" and the review state.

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

export function OpportunityCard({ listing }: { listing: OpportunitySummaryDto }) {
  const { t } = useTranslation(['opportunities', 'vocab']);
  const deadline = useDeadlineText();
  return (
    <li className="flex flex-col gap-2 rounded-lg border p-4">
      <h2 className="min-w-0 text-lg font-semibold break-words">
        <Link to={opportunityPath(listing.id)} className="hover:underline">
          {listing.title}
        </Link>
      </h2>
      <p className="text-sm break-words text-muted-foreground">
        {[listing.organizationName, t(`vocab:opportunityTypes.${listing.type}`)].join(' · ')}
      </p>
      <p className="flex items-center gap-1.5 text-sm">
        <CalendarClockIcon aria-hidden className="size-4 text-muted-foreground" />
        {deadline(listing.deadline.label)}
      </p>
    </li>
  );
}
