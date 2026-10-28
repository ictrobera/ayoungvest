import type { LegalDocumentType } from '@ayoungvest/shared';

import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';

// Published legal documents (PP1.1-S01, LEG-04). A new version = a new Markdown file in the web
// app (apps/web/src/content/legal/<slug>/<version>.<locale>.md) + a row here. Version 0 is the
// placeholder draft: it renders only in dev and test builds (D-229); public sign-up waits for v1.

export const LEGAL_DOCUMENTS: readonly {
  type: LegalDocumentType;
  slug: string;
  version: string;
  locale: string;
}[] = [
  { type: 'terms', slug: 'terms', version: '0', locale: 'en' },
  { type: 'privacy', slug: 'privacy', version: '0', locale: 'en' },
  { type: 'code_of_conduct', slug: 'conduct', version: '0', locale: 'en' },
  { type: 'ip_notice', slug: 'ip', version: '0', locale: 'en' },
];

/** Idempotent: creates missing rows; an existing row (and its publication date) is left as is. */
export async function seedLegalDocuments(
  prisma: PrismaClient,
  now: Date,
  newId: () => string,
): Promise<void> {
  for (const doc of LEGAL_DOCUMENTS) {
    await prisma.legalDocument.upsert({
      where: { type_version_locale: { type: doc.type, version: doc.version, locale: doc.locale } },
      create: {
        id: newId(),
        type: doc.type,
        version: doc.version,
        locale: doc.locale,
        url: `/legal/${doc.slug}`,
        publishedAt: now,
      },
      update: {},
    });
  }
}
