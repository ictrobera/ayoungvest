import { z } from 'zod';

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
export type Profile = z.infer<typeof profileSchema>;

export const skillsResponseSchema = z.array(z.string());
