import { z } from 'zod';

import { limits } from '../constants/limits.js';
import {
  CHECK_METHODS,
  isGeographyCode,
  isValidCode,
  type CheckMethod,
  type OpportunityType,
  type VocabKind,
} from '../vocab/index.js';

// Opportunity Hub contracts (PP1.10-S01a; OPP-01–04, C-6, LEG-05; D-422). The rules that need
// the database or the clock (publishing, the source's domains, deadlines as UTC instants,
// key-field changes) live in the API's domain (S01b); these schemas check the shape only.

const o = limits.opportunity;

export const OPPORTUNITY_STATUSES = ['draft', 'open', 'closed', 'archived'] as const;
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];
export const VERIFICATION_STATUSES = ['verified', 'unverified'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];
/** `under_review` is set by P1.11's report rules (3 distinct reporters). */
export const REVIEW_STATES = ['normal', 'under_review'] as const;
export type ReviewState = (typeof REVIEW_STATES)[number];
/** What a source's terms allow (C-6, LEG-05). Only the first two may publish. */
export const PERMITTED_USES = [
  'link_and_summary',
  'full_text_permitted',
  'unknown',
  'not_permitted',
] as const;
export type PermittedUse = (typeof PERMITTED_USES)[number];
export const SPOT_CHECK_RESULTS = ['pass', 'fail'] as const;
export type SpotCheckResult = (typeof SPOT_CHECK_RESULTS)[number];

/** Fields a curator may mark "Unconfirmed — check the source" (OPP-04). */
export const UNCONFIRMABLE_FIELDS = [
  'deadline',
  'eligibleGeography',
  'eligibility',
  'benefits',
  'requirements',
  'applicationUrl',
  'publicationDate',
] as const;
export type UnconfirmableField = (typeof UNCONFIRMABLE_FIELDS)[number];

const required = (max: number) => z.string().trim().min(1, 'REQUIRED').max(max, 'TOO_LONG');
/** Optional text: trimmed; empty means "not stated by source" (null). */
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, 'TOO_LONG')
    .transform((value) => value || null)
    .nullable();
const unique = <T>(list: T[]) => new Set(list).size === list.length;
const codes = (kind: VocabKind, max: number) =>
  z
    .array(z.string().refine((value) => isValidCode(kind, value), 'VOCAB_INVALID'))
    .min(1, 'REQUIRED')
    .max(max, `limit:${kind}:${max}`)
    .refine(unique, 'DUPLICATE');
export const httpsUrlSchema = z
  .string()
  .trim()
  .max(o.urlMax, 'TOO_LONG')
  .refine(
    (value) => /^https?:\/\/[^\s/?#.]+(\.[^\s/?#.]+)+(:\d+)?([/?#]\S*)?$/i.test(value),
    'URL_INVALID',
  );

/** An IANA time zone the runtime knows, e.g. `Africa/Addis_Ababa`. */
export const timeZoneSchema = z
  .string()
  .max(64)
  .refine((zone) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: zone });
      // Region/City names only (plus UTC): Intl also accepts abbreviations like "EAT" and offsets.
      return /^(UTC|[A-Za-z_]+(\/[A-Za-z0-9_+-]+)+)$/.test(zone);
    } catch {
      return false;
    }
  }, 'TIMEZONE_INVALID');

/**
 * The deadline as the source states it, in its own time zone: a date (`2026-12-15`, meaning the
 * end of that day) or a date and time (`2026-12-15T17:00`). S01b turns it into a UTC instant.
 */
export const localDeadlineSchema = z
  .string()
  .regex(
    /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(T([01]\d|2[0-3]):[0-5]\d)?$/,
    'DATE_INVALID',
  );
const isoDate = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'DATE_INVALID');

/** OPP-01: the listing's fields. Exactly one of a deadline (with its time zone) and rolling. */
export const opportunityFieldsSchema = z
  .object({
    title: required(o.titleMax),
    organizationName: required(o.organizationMax),
    type: z.string().refine((value) => isValidCode('opportunityTypes', value), 'VOCAB_INVALID'),
    sourceId: z.string().min(1).nullable().default(null),
    sourceUrl: httpsUrlSchema,
    applicationUrl: httpsUrlSchema.nullable().default(null),
    eligibleGeography: z
      .array(z.string().refine(isGeographyCode, 'VOCAB_INVALID'))
      .min(1, 'REQUIRED')
      .max(o.geographiesMax, `limit:geography:${o.geographiesMax}`)
      .refine(unique, 'DUPLICATE'),
    sectors: codes('sectors', o.sectorsMax),
    stages: codes('projectStages', o.stagesMax),
    rolling: z.boolean().default(false),
    deadline: localDeadlineSchema.nullable().default(null),
    deadlineTimezone: timeZoneSchema.nullable().default(null),
    publicationDate: isoDate.nullable().default(null),
    // The length rule depends on the source (1,500 unless full text is permitted): S01b.
    description: text(o.fullTextMax).default(null),
    eligibility: text(o.longTextMax).default(null),
    benefits: text(o.longTextMax).default(null),
    requirements: text(o.longTextMax).default(null),
    unconfirmedFields: z
      .array(z.enum(UNCONFIRMABLE_FIELDS))
      .refine(unique, 'DUPLICATE')
      .default([]),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.rolling) {
      if (value.deadline !== null || value.deadlineTimezone !== null) {
        ctx.addIssue({ code: 'custom', path: ['deadline'], message: 'ROLLING_WITH_DEADLINE' });
      }
      if (value.unconfirmedFields.includes('deadline')) {
        ctx.addIssue({
          code: 'custom',
          path: ['unconfirmedFields'],
          message: 'ROLLING_WITH_DEADLINE',
        });
      }
    } else {
      if (value.deadline === null) {
        ctx.addIssue({ code: 'custom', path: ['deadline'], message: 'REQUIRED' });
      }
      if (value.deadline !== null && value.deadlineTimezone === null) {
        ctx.addIssue({ code: 'custom', path: ['deadlineTimezone'], message: 'REQUIRED' });
      }
    }
  });
export type OpportunityFieldsInput = z.input<typeof opportunityFieldsSchema>;
export type OpportunityFields = z.output<typeof opportunityFieldsSchema>;

/** A domain as registered for a source: lowercase host, no scheme, port, path or `www.`. */
export const sourceDomainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(o.source.domainMax, 'TOO_LONG')
  .refine(
    (value) =>
      !value.startsWith('www.') &&
      /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(value),
    'DOMAIN_INVALID',
  );

/** C-6, LEG-05: a source with its domains and what its terms permit. */
export const opportunitySourceSchema = z
  .object({
    name: required(o.source.nameMax),
    domains: z
      .array(sourceDomainSchema)
      .min(1, 'REQUIRED')
      .max(o.source.domainsMax, `limit:domains:${o.source.domainsMax}`)
      .refine(unique, 'DUPLICATE'),
    permittedUse: z.enum(PERMITTED_USES),
    termsUrl: httpsUrlSchema.nullable().default(null),
    termsNote: text(o.source.termsNoteMax).default(null),
    termsCheckedAt: isoDate.nullable().default(null),
  })
  .strict();
export type OpportunitySourceInput = z.input<typeof opportunitySourceSchema>;

/** OPP-04: how a field is shown: its value, "Not stated by source" or "Unconfirmed". */
export type FieldView<T> =
  | { state: 'stated'; value: T }
  | { state: 'unconfirmed'; value: T }
  | { state: 'not_stated'; value: null };

// Curation (PP1.10-S02a): create and edit send every field; a duplicate source URL among open
// and draft listings needs a short reason to save anyway (D-422, stored in the audit log).

const overrideReason = z
  .string()
  .trim()
  .min(5, 'TOO_SHORT')
  .max(o.reasonMax, 'TOO_LONG')
  .optional();

export const curationSaveSchema = z
  .object({ fields: opportunityFieldsSchema, duplicateOverrideReason: overrideReason })
  .strict();
export type CurationSaveInput = z.input<typeof curationSaveSchema>;

export const curationListQuerySchema = z.object({
  status: z.enum(OPPORTUNITY_STATUSES).optional(),
  verification: z.enum(VERIFICATION_STATUSES).optional(),
  reviewState: z.enum(REVIEW_STATES).optional(),
  hidden: z.enum(['true', 'false']).optional(),
  /** Open listings not checked against their source for 30 days. */
  stale: z.enum(['true', 'false']).optional(),
  q: z.string().trim().max(100).optional(),
  cursor: z.string().max(200).optional(),
});

/** A listing as curators see it: every field, plus its state. */
export type CurationOpportunityDto = OpportunityFields & {
  id: string;
  status: OpportunityStatus;
  verificationStatus: VerificationStatus;
  verifiedAt: string | null;
  reviewState: ReviewState;
  hidden: boolean;
  /** The deadline as a UTC instant (the form shows `deadline` in `deadlineTimezone`). */
  deadlineAt: string | null;
  lastCheckedAt: string;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

/** 409 DUPLICATE_SOURCE_URL: the open and draft listings with the same source URL. */
export type DuplicateMatchDto = { id: string; title: string; status: OpportunityStatus };

/** Hide and unhide (PP1.10-S02b): a reason is always required and audited. */
export const curationReasonSchema = z
  .object({ reason: z.string().trim().min(5, 'TOO_SHORT').max(o.reasonMax, 'TOO_LONG') })
  .strict();

/** A source as curators see it (PP1.10-S03a). */
export type OpportunitySourceDto = {
  id: string;
  name: string;
  domains: string[];
  permittedUse: PermittedUse;
  termsUrl: string | null;
  termsNote: string | null;
  termsCheckedAt: string | null;
  /** Listings that use this source, any state. */
  listingCount: number;
  createdAt: string;
  updatedAt: string;
};

export const sourceListQuerySchema = z.object({ q: z.string().trim().max(100).optional() });

// Verification (PP1.10-S03b, D-422): a check method and a short note; admins spot-check.

export const verifySchema = z
  .object({
    method: z.enum(CHECK_METHODS),
    note: z.string().trim().min(5, 'TOO_SHORT').max(o.checkNoteMax, 'TOO_LONG'),
  })
  .strict();

export const spotCheckSchema = z
  .object({
    result: z.enum(SPOT_CHECK_RESULTS),
    note: z.string().trim().max(o.checkNoteMax, 'TOO_LONG').optional(),
  })
  .strict();

export const verificationListQuerySchema = z.object({
  curatorId: z.string().uuid().optional(),
  cursor: z.string().max(200).optional(),
});

/** A row of the admin verifications list. */
export type VerificationRowDto = {
  id: string;
  opportunity: { id: string; title: string };
  curator: { id: string; displayName: string | null };
  method: CheckMethod;
  note: string;
  createdAt: string;
  spotCheck: { result: SpotCheckResult; at: string } | null;
};

// The public Hub (PP1.10-S04a; OPP-02–05; D-422). Filters come as comma-separated codes; every
// filter given must match, any value within one. Pages of 20, at most 500 (as people search).

const codeList = (valid: (code: string) => boolean) =>
  z
    .string()
    .max(500)
    .transform((value) => [
      ...new Set(
        value
          .split(',')
          .map((part) => part.trim())
          .filter(Boolean),
      ),
    ])
    .pipe(z.array(z.string().refine(valid, 'VOCAB_INVALID')).max(20))
    .optional();

export const OPPORTUNITY_STATUS_FILTERS = ['open', 'closed', 'all'] as const;

export const publicOpportunityQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  types: codeList((code) => isValidCode('opportunityTypes', code)),
  sectors: codeList((code) => isValidCode('sectors', code)),
  stages: codeList((code) => isValidCode('projectStages', code)),
  geographies: codeList(isGeographyCode),
  /** Confirmed deadlines within this many days (rolling and unconfirmed ones are left out). */
  deadlineWithinDays: z.coerce.number().int().min(1).max(366).optional(),
  status: z.enum(OPPORTUNITY_STATUS_FILTERS).default('open'),
  verifiedOnly: z.enum(['true', 'false']).optional(),
  /** The viewer's time zone, for the deadline label; an unknown one falls back to Addis Ababa. */
  tz: z.string().max(64).optional(),
  page: z.coerce.number().int().min(1).max(25).default(1),
});
export type PublicOpportunityQuery = z.output<typeof publicOpportunityQuerySchema>;

/** The deadline label, worked out for the viewer's zone (S01b). */
export type DeadlineLabelDto =
  | { kind: 'rolling' }
  | { kind: 'closed' }
  | { kind: 'deadline_unconfirmed' }
  | { kind: 'closes_in_hours'; hours: number; today: boolean }
  | { kind: 'days_left'; days: number };

/** A card in the Hub. `status` is what readers see: past its deadline a listing is closed. */
export type OpportunitySummaryDto = {
  id: string;
  title: string;
  organizationName: string;
  type: OpportunityType;
  eligibleGeography: FieldView<string[]>;
  sectors: string[];
  stages: string[];
  status: 'open' | 'closed';
  deadline: {
    /** UTC instant; null when rolling. */
    at: string | null;
    timezone: string | null;
    dateOnly: boolean;
    unconfirmed: boolean;
    label: DeadlineLabelDto;
  };
  verification: { verified: boolean; verifiedAt: string | null };
  /** The "Under review" badge (P1.11). */
  underReview: boolean;
  lastCheckedAt: string;
};

/** The listing page: every field as stated, unconfirmed or not stated (OPP-04). */
export type OpportunityDto = OpportunitySummaryDto & {
  sourceUrl: string;
  applicationUrl: FieldView<string>;
  description: FieldView<string>;
  eligibility: FieldView<string>;
  benefits: FieldView<string>;
  requirements: FieldView<string>;
  publicationDate: FieldView<string>;
  /** The source permits reusing its full text; otherwise the description is a summary. */
  fullTextPermitted: boolean;
  closedAt: string | null;
};

// Saved listings and the "Include unverified" preference (PP1.10-S04b; OPP-06; D-422 A-5, A-8).

/** A saved listing: the card, or "No longer available" once it isn't public (A-8). */
export type SavedOpportunityDto =
  | { id: string; available: true; savedAt: string; listing: OpportunitySummaryDto }
  | { id: string; available: false; savedAt: string };

export const savedListQuerySchema = z.object({ tz: z.string().max(64).optional() });

/** Off by default: picks show verified listings only; search always shows both. */
export const opportunityPreferencesSchema = z.object({ includeUnverified: z.boolean() }).strict();
export type OpportunityPreferencesDto = z.output<typeof opportunityPreferencesSchema>;

/** A pick in a new member's empty feed (P1.8 commitment). */
export type OpportunityPickDto = { id: string; title: string };

/**
 * Link-preview data for `/opportunities/:id` (PP1.10-S05b, D-422): `indexable` (open, verified,
 * not under review), `preview_only` (open, unverified: tags but noindex) or `none` (generic tags,
 * noindex). The texts are English, as in the index.
 */
export type OpportunityMetaDto =
  | {
      preview: 'indexable' | 'preview_only';
      title: string;
      organizationName: string;
      type: string;
      deadline: string;
      verification: string;
      description: string | null;
      imageUrl: string;
    }
  | { preview: 'none' };
