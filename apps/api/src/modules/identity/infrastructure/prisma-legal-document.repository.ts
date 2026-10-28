import type { LegalDocumentSummary } from '@ayoungvest/shared';

import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { LegalDocumentRepository } from '../application/ports.js';

// Current legal documents (PP1.1-S01): for each type, the version with the latest publication
// date in the requested locale; types not published in that locale fall back to English.

const FALLBACK_LOCALE = 'en';

export class PrismaLegalDocumentRepository implements LegalDocumentRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async current(locale: string): Promise<LegalDocumentSummary[]> {
    const rows = await this.prisma.legalDocument.findMany({
      where: { locale: { in: [...new Set([locale, FALLBACK_LOCALE])] } },
      orderBy: { publishedAt: 'desc' },
      select: { type: true, version: true, url: true, locale: true },
    });
    const latest = new Map<string, LegalDocumentSummary>();
    // Requested locale first, then English for anything still missing; rows are newest first.
    for (const wanted of [locale, FALLBACK_LOCALE]) {
      for (const row of rows) {
        if (row.locale !== wanted || latest.has(row.type)) continue;
        latest.set(row.type, { type: row.type, version: row.version, url: row.url });
      }
    }
    return [...latest.values()];
  }
}
