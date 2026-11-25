import type { OpportunitySummaryDto } from '@ayoungvest/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import {
  DeadlineLabel,
  FieldValue,
  LastChecked,
  StatusBadges,
  VerificationLabel,
} from './ListingLabels';

import { opportunityPath } from '@/app/routes';
import { useDisplayNames } from '@/shared/hooks/useDisplayNames';

// A Hub result (PP1.10-S06; OPP-01, OPP-02, OPP-04, OPP-05): the title (opening the listing) with
// "Closed" and "Under review", organization and type, who may apply, the verification label, the
// deadline in the source's zone with the time left, and when it was last checked.

export function OpportunityCard({ listing }: { listing: OpportunitySummaryDto }) {
  const { t } = useTranslation(['opportunities', 'vocab']);
  const names = useDisplayNames();
  const place = (code: string) =>
    /^[A-Z]{2}$/.test(code) ? names.country(code) : t(`vocab:geographyRegions.${code}`);
  return (
    <li className="flex flex-col gap-2 rounded-lg border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="min-w-0 text-lg font-semibold break-words">
          <Link to={opportunityPath(listing.id)} className="hover:underline">
            {listing.title}
          </Link>
        </h2>
        <StatusBadges listing={listing} />
      </div>
      <p className="text-sm break-words text-muted-foreground">
        {[listing.organizationName, t(`vocab:opportunityTypes.${listing.type}`)].join(' · ')}
      </p>
      <p className="text-sm break-words">
        <span className="text-muted-foreground">{t('opportunities:labels.eligible')}: </span>
        <FieldValue field={listing.eligibleGeography}>
          {(codes) => codes.map(place).join(', ')}
        </FieldValue>
      </p>
      <VerificationLabel listing={listing} />
      <DeadlineLabel listing={listing} />
      <LastChecked at={listing.lastCheckedAt} />
    </li>
  );
}
