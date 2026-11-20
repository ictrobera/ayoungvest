import { z } from 'zod';

import { isValidCode, LANGUAGE_PROFICIENCY, type VocabKind } from '../vocab/index.js';

// Search contracts (PP1.9-S03, NET-09). Filters come as comma-separated codes in the query string
// ("sectors=agritech,fintech"); within a filter any value matches, and every filter given must
// match. Results come 20 a page, at most 500 in all (A-5); totals above 500 read "500+".

export const SEARCH_PAGE_SIZE = 20;
export const SEARCH_RESULT_CAP = 500;
const MAX_PAGE = SEARCH_RESULT_CAP / SEARCH_PAGE_SIZE;

/** "a,b" → ["a", "b"], each checked against a vocabulary; at most 20 values. */
const codes = (kind: VocabKind) =>
  z
    .string()
    .max(500)
    .transform((value) => [
      ...new Set(
        value
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ])
    .pipe(z.array(z.string().refine((code) => isValidCode(kind, code), 'VOCAB_INVALID')).max(20))
    .optional();

export const peopleSearchQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    skills: z
      .string()
      .max(500)
      .transform((value) => [
        ...new Set(
          value
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        ),
      ])
      .pipe(z.array(z.string().max(60)).max(20))
      .optional(),
    sectors: codes('sectors'),
    interests: codes('sectors'),
    roles: codes('roles'),
    canHelpWith: codes('canHelpWith'),
    lookingFor: codes('lookingFor'),
    languages: codes('languages'),
    languageMinLevel: z.enum(LANGUAGE_PROFICIENCY).optional(),
    country: z
      .string()
      .refine((code) => isValidCode('countries', code), 'VOCAB_INVALID')
      .optional(),
    city: z.string().trim().max(100).optional(),
    /** "Open to co-found" (FD-5c): looking for a co-founder, or offering co-founding. */
    openToCofound: z.enum(['true', 'false']).optional(),
    page: z.coerce.number().int().min(1).max(MAX_PAGE).default(1),
  })
  .strict()
  .refine((q) => !q.languageMinLevel || (q.languages?.length ?? 0) > 0, {
    message: 'LANGUAGE_REQUIRED',
    path: ['languageMinLevel'],
  });
export type PeopleSearchQuery = z.output<typeof peopleSearchQuerySchema>;

export type PersonResultDto = {
  userId: string;
  displayName: string;
  headline: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  city: string | null;
  /** In the person's order, with their level (null when not stated). */
  languages: { code: string; proficiency: string | null }[];
  /** The searched skills this person has. */
  matchedSkills: string[];
  /** Shown as "Connected"; connections stay in results (PP1.9-S04, D-g). */
  connected: boolean;
};

export type SearchPageDto<T> = {
  data: T[];
  /** Exact up to 500, then "500+". */
  total: number | '500+';
  page: number;
};

// Project search and the Marketplace (PP1.9-S06, PRJ-09, PRJ-06; D-b, D-c, D-f, A-5). Visitors
// and members use it; visitors see Public summary projects only, by summary fields. Sorts newest,
// most active and most followed page by cursor; relevance (the default with a keyword) by page,
// at most 500 results.

export const PROJECT_SORTS = ['relevance', 'newest', 'active', 'followed'] as const;
export type ProjectSort = (typeof PROJECT_SORTS)[number];

export const projectSearchQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    types: codes('projectTypes'),
    stages: codes('projectStages'),
    sectors: codes('sectors'),
    supportNeeded: codes('supportNeeded'),
    skills: z
      .string()
      .max(500)
      .transform((value) => [
        ...new Set(
          value
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        ),
      ])
      .pipe(z.array(z.string().max(60)).max(20))
      .optional(),
    country: z
      .string()
      .refine((code) => isValidCode('countries', code), 'VOCAB_INVALID')
      .optional(),
    city: z.string().trim().max(100).optional(),
    includeArchived: z.enum(['true', 'false']).optional(),
    sort: z.enum(PROJECT_SORTS).optional(),
    cursor: z.string().max(200).optional(),
    page: z.coerce.number().int().min(1).max(MAX_PAGE).default(1),
  })
  .strict();
export type ProjectSearchQuery = z.output<typeof projectSearchQuerySchema>;

/** What anyone, visitors included, may see of a found project: summary fields only. */
export type ProjectResultDto = {
  id: string;
  title: string;
  summary: string;
  type: string;
  stage: string;
  primarySector: string;
  extraSectors: string[];
  countryCode: string | null;
  city: string | null;
  supportNeeded: string[];
  publishedAt: string | null;
  /** Archived projects show "Archived" and no join or support actions (D-c). */
  archived: boolean;
  /** Members only: the owner's name and the follower count. Never sent to visitors. */
  owner?: { id: string; displayName: string };
  followersCount?: number;
  /** Members only, with a keyword: where it matched in text the card doesn't show. */
  snippet?: { field: 'problem' | 'solution' | 'targetUsers'; text: string };
};

export type ProjectSearchPageDto = {
  data: ProjectResultDto[];
  total: number | '500+';
  /** Relevance pages by number; the other sorts by cursor. */
  page: number | null;
  nextCursor: string | null;
};

/**
 * A row of the admin search-abuse list (PP1.9-S02, S11; D-e, D-i): one account or hashed IP that
 * hit a search limit within one hour. Raw IPs are never stored or sent.
 */
export type SearchAbuseRowDto = {
  id: string;
  userId: string | null;
  displayName: string | null;
  ipHash: string | null;
  /** The limit tier: searchVisitor, searchNewAccount or searchMember. */
  tier: string;
  hits: number;
  /** The start of the hour the hits belong to. */
  windowStart: string;
  lastHitAt: string;
};

export type SearchAbusePageDto = { data: SearchAbuseRowDto[]; nextCursor: string | null };
