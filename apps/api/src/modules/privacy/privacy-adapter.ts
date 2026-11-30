import type { Container } from '../../container.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';

import { registerEraser, registerExporter } from './application/deletion-plan.registry.js';
import { iso } from './infrastructure/display-names.js';

// The privacy module's own tables in account deletion and export (PP1.12-S02d2; D-532). Data
// exports go with their ZIP files and download log; a processing restriction on the account goes.
// Data-subject requests stay as the legal record, text included, under the pseudonymous ID. The
// deletion record itself is kept as is (RETAINED_MODELS); only its cancel link is cleared. It
// runs just before identity.

export const PRIVACY_MODELS = [
  'DataExport',
  'DataExportDownload',
  'DataSubjectRequest',
  'UserProcessingRestriction',
];

export function registerPrivacyTables(container: Container): void {
  const { prisma, storage } = container;

  registerEraser('privacy', {
    models: PRIVACY_MODELS,
    order: 85,
    async plan(userId) {
      const requests = await prisma.dataSubjectRequest.count({ where: { userId } });
      return { module: 'privacy', deleted: {}, kept: { requests } };
    },
    async erase(tx, userId, { pseudonym }) {
      const db = asPrismaTx(tx);
      const exports = await db.dataExport.findMany({
        where: { userId },
        select: { id: true, storageKey: true },
      });
      for (const { storageKey } of exports) {
        if (storageKey) await storage.delete({ bucket: 'private', key: storageKey });
      }
      await db.dataExportDownload.deleteMany({ where: { userId } });
      await db.dataExport.deleteMany({ where: { userId } });
      await db.userProcessingRestriction.deleteMany({ where: { userId } });
      await db.userProcessingRestriction.updateMany({
        where: { appliedBy: userId },
        data: { appliedBy: pseudonym },
      });
      await db.dataSubjectRequest.updateMany({ where: { userId }, data: { userId: pseudonym } });
      await db.dataSubjectRequest.updateMany({
        where: { handledBy: userId },
        data: { handledBy: pseudonym },
      });
      await db.accountDeletion.updateMany({ where: { userId }, data: { cancelTokenHash: null } });
    },
  });

  registerExporter({
    module: 'privacy',
    async export(userId) {
      const [exports, requests, restriction] = await Promise.all([
        prisma.dataExport.findMany({ where: { userId }, orderBy: { requestedAt: 'asc' } }),
        prisma.dataSubjectRequest.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
        prisma.userProcessingRestriction.findUnique({ where: { userId } }),
      ]);
      return {
        json: {
          dataExports: exports.map((e) => ({
            status: e.status,
            requestedAt: iso(e.requestedAt),
            readyAt: iso(e.readyAt),
            expiresAt: iso(e.expiresAt),
          })),
          requests: requests.map((r) => ({
            type: r.type,
            details: r.details,
            status: r.status,
            resolution: r.resolution,
            createdAt: iso(r.createdAt),
            closedAt: iso(r.closedAt),
          })),
          processingRestriction: restriction
            ? { reason: restriction.reason, appliedAt: iso(restriction.appliedAt) }
            : null,
        },
        csv: [],
        files: [],
      };
    },
  });
}
