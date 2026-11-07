import { publishedLegalDocuments } from '@ayoungvest/shared';

import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';

// Published legal documents (PP1.1-S01, LEG-04), from the shared list the web pages also read.
// Version 0 is the placeholder draft: the web shows it only in dev and test builds (D-229).

/** Idempotent: creates missing rows; an existing row is left as is. */
export async function seedLegalDocuments(prisma: PrismaClient, newId: () => string): Promise<void> {
  for (const doc of publishedLegalDocuments) {
    await prisma.legalDocument.upsert({
      where: { type_version_locale: { type: doc.type, version: doc.version, locale: doc.locale } },
      create: {
        id: newId(),
        type: doc.type,
        version: doc.version,
        locale: doc.locale,
        url: `/legal/${doc.slug}`,
        publishedAt: new Date(`${doc.publishedAt}T00:00:00.000Z`),
      },
      update: {},
    });
  }
}
