import type { Container } from '../../container.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import { iso, registerEraser, registerExporter } from '../privacy/index.js';

// Search's part in account deletion and export (PP1.12-S02a; PRF-08, PRF-09; D-523). The person's
// profile document is removed (projects' documents follow their projects); search-abuse records
// keep the pseudonymous ID instead of the account ID and expire as before (D-489). Outside the
// search index to avoid a cycle with privacy.

export const SEARCH_MODELS = ['SearchAbuseEvent'];

export function registerSearchPrivacy(container: Container): void {
  const { prisma } = container;

  registerEraser('search', {
    models: SEARCH_MODELS,
    order: 50,
    async plan(userId) {
      const documents = await prisma.searchDocument.count({
        where: { entityType: 'profile', entityId: userId },
      });
      const abuseRecords = await prisma.searchAbuseEvent.count({ where: { userId } });
      return { module: 'search', deleted: { documents }, kept: { abuseRecords } };
    },
    async erase(tx, userId, { pseudonym }) {
      const db = asPrismaTx(tx);
      await db.searchDocument.deleteMany({ where: { entityType: 'profile', entityId: userId } });
      await db.searchAbuseEvent.updateMany({ where: { userId }, data: { userId: pseudonym } });
    },
  });

  registerExporter({
    module: 'search',
    async export(userId) {
      const rows = await prisma.searchAbuseEvent.findMany({
        where: { userId },
        orderBy: { windowStart: 'asc' },
      });
      return {
        json: {
          searchLimitRecords: rows.map((r) => ({
            tier: r.tier,
            searches: r.hits,
            from: iso(r.windowStart),
            lastAt: iso(r.lastHitAt),
          })),
        },
        csv: [],
        files: [],
      };
    },
  });
}
