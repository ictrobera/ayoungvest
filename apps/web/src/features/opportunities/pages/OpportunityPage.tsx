import type { FieldView, OpportunityDto } from '@ayoungvest/shared';
import { useQuery } from '@tanstack/react-query';
import { ExternalLinkIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { getOpportunity } from '../api';
import {
  DeadlineLabel,
  FieldValue,
  LastChecked,
  StatusBadges,
  VerificationLabel,
} from '../components/ListingLabels';
import { SaveButton } from '../components/SaveButton';

import { ReportMenu } from '@/features/reports/components/ReportMenu';
import { isApiError } from '@/shared/api/api-error';
import { keys } from '@/shared/api/keys';
import { NotFoundPage } from '@/shared/components/NotFoundPage';
import { PageMeta } from '@/shared/components/PageMeta';
import type { SkeletonVariant } from '@/shared/components/states/LoadingSkeleton';
import { QueryBoundary } from '@/shared/components/states/QueryBoundary';
import { useDisplayNames } from '@/shared/hooks/useDisplayNames';
import { useFormat } from '@/shared/lib/useFormat';
import { buttonVariants } from '@/shared/ui/button';

// /opportunities/:id (PP1.10-S07a; OPP-01–04, OPP-06; D-422 A-4): an open or closed listing with
// every field as stated, "Unconfirmed — check the source" or "Not stated by source", the
// verification label, the deadline, when it was last checked, "Closed" and "Under review", and the
// links to the source and to apply there. Summaries link to the full details on the source (LEG-05).
// Drafts, hidden and archived listings, and unknown links, are the generic "not found".

/** The reportable type of a listing (PP1.11-S07a). */
const OPPORTUNITY = 'opportunity';

// External sites: a new tab, no access back to us and no ranking credit (P1.8 rule).
const REL = 'noopener noreferrer nofollow ugc';
const DETAIL: SkeletonVariant = 'detail';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="break-words whitespace-pre-wrap">{children}</div>
    </section>
  );
}

function TextField({ title, field }: { title: string; field: FieldView<string> }) {
  return (
    <Section title={title}>
      <FieldValue field={field}>{(value) => value}</FieldValue>
    </Section>
  );
}

function Listing({ listing }: { listing: OpportunityDto }) {
  const { t } = useTranslation(['opportunities', 'vocab']);
  const names = useDisplayNames();
  const { formatDate } = useFormat();
  const place = (code: string) =>
    /^[A-Z]{2}$/.test(code) ? names.country(code) : t(`vocab:geographyRegions.${code}`);
  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageMeta title={listing.title} />
      {listing.status === 'closed' && (
        <div role="status" className="rounded-md border border-dashed p-4">
          <p className="font-medium">{t('opportunities:detail.closedTitle')}</p>
          <p className="text-sm text-muted-foreground">{t('opportunities:detail.closedText')}</p>
        </div>
      )}
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">
            {listing.title}
          </h1>
          <StatusBadges listing={listing} />
        </div>
        <p className="text-muted-foreground">
          {[listing.organizationName, t(`vocab:opportunityTypes.${listing.type}`)].join(' · ')}
        </p>
        <VerificationLabel listing={listing} />
        <DeadlineLabel listing={listing} />
        <LastChecked at={listing.lastCheckedAt} />
        <div className="flex flex-wrap gap-2 pt-1">
          <SaveButton id={listing.id} />
          <ReportMenu targetType={OPPORTUNITY} targetId={listing.id} />
          <a
            href={listing.sourceUrl}
            target="_blank"
            rel={REL}
            className={buttonVariants({ variant: 'outline' })}
          >
            <ExternalLinkIcon aria-hidden />
            {t('opportunities:viewSource')}
          </a>
          {listing.applicationUrl.value && listing.status === 'open' && (
            <a
              href={listing.applicationUrl.value}
              target="_blank"
              rel={REL}
              className={buttonVariants()}
            >
              <ExternalLinkIcon aria-hidden />
              {t('opportunities:applyOnSite')}
            </a>
          )}
        </div>
      </header>
      <Section title={t('opportunities:detail.about')}>
        <FieldValue field={listing.description}>{(value) => value}</FieldValue>
        {!listing.fullTextPermitted && (
          <p className="mt-2 text-sm">
            <a
              href={listing.sourceUrl}
              target="_blank"
              rel={REL}
              className="text-primary underline underline-offset-4"
            >
              {t('opportunities:detail.readFull')}
            </a>
          </p>
        )}
      </Section>
      <Section title={t('opportunities:labels.eligible')}>
        <FieldValue field={listing.eligibleGeography}>
          {(codes) => codes.map(place).join(', ')}
        </FieldValue>
      </Section>
      <TextField title={t('opportunities:detail.eligibility')} field={listing.eligibility} />
      <TextField title={t('opportunities:detail.benefits')} field={listing.benefits} />
      <TextField title={t('opportunities:detail.requirements')} field={listing.requirements} />
      <Section title={t('opportunities:detail.sectorsStages')}>
        {[
          ...listing.sectors.map((code) => t(`vocab:sectors.${code}`)),
          ...listing.stages.map((code) => t(`vocab:projectStages.${code}`)),
        ].join(', ')}
      </Section>
      <Section title={t('opportunities:detail.published')}>
        <FieldValue field={listing.publicationDate}>
          {(value) => formatDate(new Date(`${value}T12:00:00Z`))}
        </FieldValue>
      </Section>
    </article>
  );
}

export function OpportunityPage() {
  const { id = '' } = useParams();
  const query = useQuery({
    queryKey: keys.opportunities.detail(id),
    queryFn: () => getOpportunity(id),
    retry: (count, error) => !(isApiError(error) && error.status === 404) && count < 2,
  });
  if (isApiError(query.error) && query.error.status === 404) return <NotFoundPage />;
  return (
    <QueryBoundary query={query} skeleton={DETAIL}>
      {(listing) => <Listing listing={listing} />}
    </QueryBoundary>
  );
}
