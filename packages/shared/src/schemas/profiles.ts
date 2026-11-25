import { z } from 'zod';

import { limits } from '../constants/limits.js';
import { isValidCode, LANGUAGE_PROFICIENCY, type VocabKind } from '../vocab/index.js';

import type { ModerationNoticeDto } from './moderation.js';

// Profile contracts (PP1.3-S03 read; S04 adds the write schemas). Codes come from ../vocab.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `:userId` must be a UUID until handles exist (D-257 A-3); anything else is "not found". */
export const profileParamsSchema = z.object({ userId: z.string().regex(UUID) });

export const skillsQuerySchema = z.object({ q: z.string().trim().min(1).max(60) });

const tagsSchema = z.object({
  role: z.array(z.string()),
  interest: z.array(z.string()),
  sector: z.array(z.string()),
  lookingFor: z.array(z.string()),
  canHelpWith: z.array(z.string()),
});

/** Visitors and members get this; owners also get `visibility` and `onboardingCompleted`. */
export const profileSchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  headline: z.string().nullable(),
  bio: z.string().nullable(),
  statusLine: z.string().nullable(),
  countryCode: z.string().nullable(),
  city: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  tags: tagsSchema,
  languages: z.array(z.object({ code: z.string(), proficiency: z.string().nullable() })),
  skills: z.array(z.string()),
  links: z.array(z.object({ label: z.string(), url: z.string() })),
  experiences: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      organization: z.string(),
      countryCode: z.string().nullable(),
      startDate: z.string(),
      endDate: z.string().nullable(),
      isCurrent: z.boolean(),
      description: z.string().nullable(),
    }),
  ),
  educations: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['education', 'training']),
      institution: z.string(),
      qualification: z.string(),
      field: z.string().nullable(),
      startDate: z.string().nullable(),
      endDate: z.string().nullable(),
      description: z.string().nullable(),
    }),
  ),
  publications: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['research', 'publication']),
      title: z.string(),
      venue: z.string().nullable(),
      year: z.number().int().nullable(),
      url: z.string().nullable(),
      description: z.string().nullable(),
    }),
  ),
  /** Filled in P1.7. */
  projects: z.array(z.never()),
  visibility: z.enum(['public', 'members']).optional(),
  onboardingCompleted: z.boolean().optional(),
});
/**
 * `moderation`: only on the owner's own hidden or removed profile (PP1.11-S02b/c; D-459, D-465);
 * a removed one keeps only the display name (D-466).
 */
export type Profile = z.infer<typeof profileSchema> & { moderation?: ModerationNoticeDto };

export const skillsResponseSchema = z.array(z.string());

// Writes (PP1.3-S04). Field errors are codes the web app translates; a count over its cap says
// which cap (`limit:<name>:<max>`, D-i).

const p = limits.profile;
const limit = (name: string, max: number) => `limit:${name}:${max}`;
const vocabCode = (kind: VocabKind) =>
  z.string().refine((code) => isValidCode(kind, code), 'VOCAB_INVALID');
/** Unique values, first occurrence kept. */
const unique = <T>(values: T[]) => [...new Set(values)];
const codes = (kind: VocabKind) =>
  z.array(vocabCode(kind)).max(p.tagsPerKindMax, limit('tags', p.tagsPerKindMax)).transform(unique);
/** Optional text: trimmed; empty means "clear it" (null). */
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, 'TOO_LONG')
    .transform((value) => value || null)
    .nullable();
const httpUrl = z
  .string()
  .trim()
  .max(p.links.urlMax, 'TOO_LONG')
  // http(s), a host, no spaces (no URL class here: the shared package also runs in the browser).
  .refine(
    (value) => /^https?:\/\/[^\s/?#.]+(\.[^\s/?#.]+)*(:\d+)?([/?#]\S*)?$/i.test(value),
    'URL_INVALID',
  );

export const profilePatchSchema = z
  .object({
    displayName: z.string().trim().min(1, 'REQUIRED').max(p.nameMax, 'TOO_LONG'),
    headline: text(p.headlineMax),
    bio: text(p.bioMax),
    statusLine: text(p.statusLineMax),
    city: text(p.cityMax),
    countryCode: vocabCode('countries').nullable(),
    /** A kind that is present replaces that kind; an empty list clears it; absent kinds stay. */
    tags: z
      .object({
        role: codes('roles'),
        interest: codes('sectors'), // interests use the sector codes (plan Q-6)
        sector: codes('sectors'),
        lookingFor: codes('lookingFor'),
        canHelpWith: codes('canHelpWith'),
      })
      .partial()
      .strict(),
    languages: z
      .array(
        z.object({
          code: vocabCode('languages'),
          proficiency: z.enum(LANGUAGE_PROFICIENCY).nullable().default(null),
        }),
      )
      .max(p.languagesMax, limit('languages', p.languagesMax))
      // The same language twice keeps the first.
      .transform((list) => list.filter((l, i) => list.findIndex((x) => x.code === l.code) === i)),
    skills: z
      .array(z.string().trim().min(1, 'REQUIRED').max(p.skills.nameMax, 'TOO_LONG'))
      .max(p.skills.max, limit('skills', p.skills.max)),
    links: z
      .array(
        z.object({
          label: z.string().trim().min(1, 'REQUIRED').max(p.links.labelMax, 'TOO_LONG'),
          url: httpUrl,
        }),
      )
      .max(p.links.max, limit('links', p.links.max)),
    visibility: z.enum(['public', 'members']),
    /**
     * Sent only by the onboarding visibility step (D-263): records `visibility` as consent even
     * when it doesn't change. Without it, only a real change is recorded.
     */
    confirmVisibility: z.literal(true),
  })
  .partial()
  .strict()
  .refine((patch) => !patch.confirmVisibility || patch.visibility !== undefined, {
    path: ['visibility'],
    message: 'REQUIRED',
  });
export type ProfilePatch = z.infer<typeof profilePatchSchema>;
export type ProfilePatchInput = z.input<typeof profilePatchSchema>;

/** Interface languages switched on in this release (keep in step with the web app's LANGUAGES). */
export const enabledLocales = ['en'] as const;

export const settingsPatchSchema = z
  .object({
    locale: z.enum(enabledLocales),
    calendar: z.enum(['gregorian', 'ethiopian']),
    theme: z.enum(['light', 'dark', 'system']),
  })
  .partial()
  .strict();
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

// Entries (PP1.3-S05, PRF-02): experience, education and training, research and publications.
// Create takes the whole entry; PATCH takes any fields, and the merged entry must still be valid.

const yearMonth = z.string().regex(/^(19\d{2}|20\d{2}|2100)-(0[1-9]|1[0-2])$/, 'DATE_INVALID');
const required = (max: number) => z.string().trim().min(1, 'REQUIRED').max(max, 'TOO_LONG');

export const experienceSchema = z
  .object({
    title: required(p.entryTitleMax),
    organization: required(p.entryTitleMax),
    countryCode: vocabCode('countries').nullable().default(null),
    startDate: yearMonth,
    endDate: yearMonth.nullable().default(null),
    isCurrent: z.boolean().default(false),
    description: text(p.entryDescriptionMax).default(null),
  })
  .strict()
  .superRefine((e, ctx) => {
    if (e.isCurrent && e.endDate)
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'CURRENT_WITH_END' });
    if (e.endDate && e.endDate < e.startDate) {
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'END_BEFORE_START' });
    }
  });

export const educationSchema = z
  .object({
    kind: z.enum(['education', 'training']),
    institution: required(p.entryTitleMax),
    qualification: required(p.entryTitleMax),
    field: text(p.entryTitleMax).default(null),
    startDate: yearMonth.nullable().default(null),
    endDate: yearMonth.nullable().default(null),
    description: text(p.entryDescriptionMax).default(null),
  })
  .strict()
  .superRefine((e, ctx) => {
    if (e.startDate && e.endDate && e.endDate < e.startDate) {
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'END_BEFORE_START' });
    }
  });

export const publicationSchema = z
  .object({
    kind: z.enum(['research', 'publication']),
    title: required(p.entryTitleMax),
    venue: text(p.entryTitleMax).default(null),
    // Up to next year: work accepted for publication.
    year: z
      .number()
      .int()
      .min(1900, 'YEAR_INVALID')
      .refine((y) => y <= new Date().getUTCFullYear() + 1, 'YEAR_INVALID')
      .nullable()
      .default(null),
    url: httpUrl.nullable().default(null),
    description: text(p.entryDescriptionMax).default(null),
  })
  .strict();

export type ExperienceInput = z.infer<typeof experienceSchema>;
export type EducationInput = z.infer<typeof educationSchema>;
export type PublicationInput = z.infer<typeof publicationSchema>;

/** The three entry lists, by their URL segment, with their caps. */
export const ENTRY_TYPES = {
  experiences: { schema: experienceSchema, max: p.experiencesMax },
  educations: { schema: educationSchema, max: p.educationsMax },
  publications: { schema: publicationSchema, max: p.publicationsMax },
} as const;
export type EntryType = keyof typeof ENTRY_TYPES;

/** PATCH: any of the fields, checked again after merging with the stored entry. */
export const entryPatchSchema = z.record(z.string(), z.unknown());
export const entryOrderSchema = z.object({ ids: z.array(z.string().min(1)).max(100) });
export const entryParamsSchema = z.object({ id: z.string().min(1).max(64) });

// Share previews (PP1.3-S07): the same `{ indexable: false }` for every non-public case.
export const profileMetaSchema = z.discriminatedUnion('indexable', [
  z.object({
    indexable: z.literal(true),
    name: z.string(),
    headline: z.string().nullable(),
    avatarUrl: z.string().nullable(),
  }),
  z.object({ indexable: z.literal(false) }),
]);
export type ProfileMeta = z.infer<typeof profileMetaSchema>;
