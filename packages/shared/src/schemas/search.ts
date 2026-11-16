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
