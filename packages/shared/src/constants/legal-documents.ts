import type { LegalDocumentType } from '../schemas/legal.js';

// Published legal documents (PP1.1-S01, LEG-04): the one list the API seed and the web pages both
// read, so they can't disagree. A new version = a row here + its Markdown file in the web app
// (apps/web/src/content/legal/<slug>/<version>.<locale>.md). Version "0" is the placeholder draft:
// shown only in dev and test builds; production waits for v1 (D-229).

export type PublishedLegalDocument = {
  type: LegalDocumentType;
  /** URL segment: /legal/<slug> and /legal/<slug>/<version>. */
  slug: 'terms' | 'privacy' | 'conduct' | 'ip';
  version: string;
  locale: string;
  /** Publication date, YYYY-MM-DD. */
  publishedAt: string;
};

export const publishedLegalDocuments: readonly PublishedLegalDocument[] = Object.freeze([
  { type: 'terms', slug: 'terms', version: '0', locale: 'en', publishedAt: '2026-10-28' },
  { type: 'privacy', slug: 'privacy', version: '0', locale: 'en', publishedAt: '2026-10-28' },
  {
    type: 'code_of_conduct',
    slug: 'conduct',
    version: '0',
    locale: 'en',
    publishedAt: '2026-10-28',
  },
  { type: 'ip_notice', slug: 'ip', version: '0', locale: 'en', publishedAt: '2026-10-28' },
]);

/** True for the placeholder drafts that must never appear in production (D-229). */
export const isDraftLegalVersion = (version: string): boolean => version === '0';
