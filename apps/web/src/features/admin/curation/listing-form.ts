import {
  opportunityFieldsSchema,
  type CurationOpportunityDto,
  type OpportunityFieldsInput,
} from '@ayoungvest/shared';

// The listing form's values (PP1.10-S08b; OPP-01, OPP-04): plain strings and lists, turned into
// the shared contract on save and checked with the same schema as the API. Errors land on the
// field the curator sees (the deadline's on its date, the geography's on the regions).

export const ZONES = [
  'Africa/Addis_Ababa',
  'Africa/Nairobi',
  'Africa/Kampala',
  'Africa/Dar_es_Salaam',
  'Africa/Kigali',
  'Africa/Lagos',
  'Africa/Accra',
  'Africa/Cairo',
  'Africa/Johannesburg',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'Asia/Dubai',
  'UTC',
] as const;
export const DEFAULT_ZONE = 'Africa/Addis_Ababa';

/** Fields a curator can mark "Unconfirmed — check the source" (the API's list). */
export const UNCONFIRMABLE = [
  'deadline',
  'eligibleGeography',
  'eligibility',
  'benefits',
  'requirements',
  'applicationUrl',
  'publicationDate',
] as const;
export type Unconfirmable = (typeof UNCONFIRMABLE)[number];

export type ListingValues = {
  title: string;
  organizationName: string;
  type: string;
  sourceId: string;
  sourceUrl: string;
  applicationUrl: string;
  regions: string[];
  countries: string[];
  sectors: string[];
  stages: string[];
  rolling: boolean;
  deadlineDate: string;
  deadlineTime: string;
  deadlineTimezone: string;
  publicationDate: string;
  description: string;
  eligibility: string;
  benefits: string;
  requirements: string;
  unconfirmed: Unconfirmable[];
};
export type ListingField = keyof ListingValues;

export const emptyListing = (): ListingValues => ({
  title: '',
  organizationName: '',
  type: '',
  sourceId: '',
  sourceUrl: '',
  applicationUrl: '',
  regions: [],
  countries: [],
  sectors: [],
  stages: [],
  rolling: false,
  deadlineDate: '',
  deadlineTime: '',
  deadlineTimezone: DEFAULT_ZONE,
  publicationDate: '',
  description: '',
  eligibility: '',
  benefits: '',
  requirements: '',
  unconfirmed: [],
});

export function valuesOf(listing: CurationOpportunityDto): ListingValues {
  const [date = '', time = ''] = (listing.deadline ?? '').split('T');
  return {
    title: listing.title,
    organizationName: listing.organizationName,
    type: listing.type,
    sourceId: listing.sourceId ?? '',
    sourceUrl: listing.sourceUrl,
    applicationUrl: listing.applicationUrl ?? '',
    regions: listing.eligibleGeography.filter((code) => !/^[A-Z]{2}$/.test(code)),
    countries: listing.eligibleGeography.filter((code) => /^[A-Z]{2}$/.test(code)),
    sectors: listing.sectors,
    stages: listing.stages,
    rolling: listing.rolling,
    deadlineDate: date,
    deadlineTime: time,
    deadlineTimezone: listing.deadlineTimezone ?? DEFAULT_ZONE,
    publicationDate: listing.publicationDate ?? '',
    description: listing.description ?? '',
    eligibility: listing.eligibility ?? '',
    benefits: listing.benefits ?? '',
    requirements: listing.requirements ?? '',
    unconfirmed: listing.unconfirmedFields,
  };
}

export function toFields(values: ListingValues): OpportunityFieldsInput {
  const dated = !values.rolling && values.deadlineDate !== '';
  return {
    title: values.title,
    organizationName: values.organizationName,
    type: values.type,
    sourceId: values.sourceId || null,
    sourceUrl: values.sourceUrl.trim(),
    applicationUrl: values.applicationUrl.trim() || null,
    eligibleGeography: [...values.regions, ...values.countries],
    sectors: values.sectors,
    stages: values.stages,
    rolling: values.rolling,
    deadline: dated
      ? values.deadlineTime
        ? `${values.deadlineDate}T${values.deadlineTime}`
        : values.deadlineDate
      : null,
    deadlineTimezone: dated ? values.deadlineTimezone : null,
    publicationDate: values.publicationDate || null,
    description: values.description,
    eligibility: values.eligibility,
    benefits: values.benefits,
    requirements: values.requirements,
    unconfirmedFields: values.rolling
      ? values.unconfirmed.filter((f) => f !== 'deadline')
      : values.unconfirmed,
  };
}

/** The form field that shows an error for a contract path (`deadline`, `fields.title`…). */
export function fieldFor(path: string): ListingField {
  const name = path.replace(/^fields\./, '').split('.')[0] ?? '';
  const map: Record<string, ListingField> = {
    eligibleGeography: 'regions',
    deadline: 'deadlineDate',
    unconfirmedFields: 'unconfirmed',
  };
  return (map[name] ?? name) as ListingField;
}

/** Client-side check with the API's schema: the problems per form field, or none. */
export function check(values: ListingValues): Partial<Record<ListingField, string>> {
  const result = opportunityFieldsSchema.safeParse(toFields(values));
  if (result.success) return {};
  const problems: Partial<Record<ListingField, string>> = {};
  for (const issue of result.error.issues) {
    const field = fieldFor(issue.path.join('.'));
    problems[field] ??= issue.message;
  }
  return problems;
}
