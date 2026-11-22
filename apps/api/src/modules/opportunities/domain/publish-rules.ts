import { limits, type PermittedUse } from '@ayoungvest/shared';

import { domainMatches } from './source-url.js';

// Publishing a listing (PP1.10-S01b; OPP-01, C-6, LEG-05, D-422). Drafts may be incomplete and
// may have a source of unknown use; going live (draft → open, or an import row published) needs
// every required field, exactly one of a deadline and rolling, and a registered source that
// permits use and whose domains include the source URL. Descriptions stay summaries unless the
// source permits full text.

export type PublishInput = {
  title: string;
  organizationName: string;
  type: string;
  sourceUrl: string;
  eligibleGeography: readonly string[];
  sectors: readonly string[];
  stages: readonly string[];
  deadlineAt: Date | null;
  isRolling: boolean;
  description: string | null;
};

export type PublishSource = { permittedUse: PermittedUse; domains: readonly string[] };

export type PublishCheck = { ok: true } | { ok: false; problems: string[] };

const TEXT_FIELDS = ['title', 'organizationName', 'type', 'sourceUrl'] as const;
const LIST_FIELDS = ['eligibleGeography', 'sectors', 'stages'] as const;
const PUBLISHABLE: ReadonlySet<PermittedUse> = new Set(['link_and_summary', 'full_text_permitted']);

/** The description's limit for a source: a summary, or the full text when its terms permit. */
export function descriptionLimit(permittedUse: PermittedUse | null): number {
  return permittedUse === 'full_text_permitted'
    ? limits.opportunity.fullTextMax
    : limits.opportunity.descriptionMax;
}

export function checkPublish(listing: PublishInput, source: PublishSource | null): PublishCheck {
  const problems: string[] = [];
  for (const field of TEXT_FIELDS) {
    if (!listing[field].trim()) problems.push(`REQUIRED:${field}`);
  }
  for (const field of LIST_FIELDS) {
    if (listing[field].length === 0) problems.push(`REQUIRED:${field}`);
  }
  if (listing.isRolling === (listing.deadlineAt !== null)) problems.push('DEADLINE_OR_ROLLING');
  if (!source) {
    problems.push('SOURCE_REQUIRED');
  } else {
    if (!PUBLISHABLE.has(source.permittedUse)) problems.push('SOURCE_NOT_PERMITTED');
    if (listing.sourceUrl.trim() && !domainMatches(listing.sourceUrl, source.domains)) {
      problems.push('SOURCE_DOMAIN_MISMATCH');
    }
  }
  if ((listing.description?.length ?? 0) > descriptionLimit(source?.permittedUse ?? null)) {
    problems.push('DESCRIPTION_TOO_LONG');
  }
  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}
