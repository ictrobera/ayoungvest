import { COUNTRIES } from './countries.js';

// Opportunity Hub vocabularies (PP1.10-S01a, OPP-01, D-422 A-1). Codes are stored in the database
// and append-only, like the other lists. English labels live in locales/en/vocab.json.

/** The SRS 1.5 list plus `incubator` (plan P1.10). */
export const OPPORTUNITY_TYPES = [
  'grant',
  'competition',
  'accelerator',
  'incubator',
  'training',
  'tender',
  'research_call',
  'fellowship',
  'event',
  'program',
] as const;

/** Eligible geography besides ISO country codes (A-1): `global` and regions. */
export const GEOGRAPHY_REGIONS = [
  'global',
  'africa',
  'east_africa',
  'west_africa',
  'north_africa',
  'southern_africa',
  'central_africa',
  'europe',
  'asia',
  'americas',
  'middle_east',
] as const;

/** How a curator verified a listing (the verification log, S03). */
export const CHECK_METHODS = [
  'official_source_page',
  'contacted_organization',
  'partner_submitted',
  'other',
] as const;

export type OpportunityType = (typeof OPPORTUNITY_TYPES)[number];
export type GeographyRegion = (typeof GEOGRAPHY_REGIONS)[number];
export type CheckMethod = (typeof CHECK_METHODS)[number];

/** An eligible-geography code: a region (lowercase) or an ISO country code (uppercase). */
export function isGeographyCode(code: string): boolean {
  return (
    (GEOGRAPHY_REGIONS as readonly string[]).includes(code) ||
    (COUNTRIES as readonly string[]).includes(code)
  );
}
