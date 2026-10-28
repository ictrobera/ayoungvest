import { z } from 'zod';

// Legal documents (PP1.1-S01, LEG-04): GET /api/v1/legal/current.

export const legalDocumentTypes = ['terms', 'privacy', 'code_of_conduct', 'ip_notice'] as const;
export type LegalDocumentType = (typeof legalDocumentTypes)[number];

/** `?locale=` defaults to English; other locales fall back to English when not published. */
export const legalCurrentQuerySchema = z.object({
  locale: z
    .string()
    .regex(/^[a-z]{2}(?:-[A-Z]{2})?$/)
    .default('en'),
});

/** The current version of one document: the web app renders `/legal/<slug>` from it. */
export const legalDocumentSchema = z.object({
  type: z.enum(legalDocumentTypes),
  version: z.string(),
  url: z.string(),
});
export type LegalDocumentSummary = z.infer<typeof legalDocumentSchema>;
