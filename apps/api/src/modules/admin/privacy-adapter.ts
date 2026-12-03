import type { Container } from '../../container.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import { iso, registerEraser, registerExporter } from '../privacy/index.js';

import { PrismaBannerDismissals } from './infrastructure/prisma-banner-dismissals.js';

// The admin module's personal data in account deletion and export (PP1.13-S01a; PRF-08, PRF-09):
// activation events and banner dismissals go; a setting the person changed as an admin keeps the
// pseudonymous ID instead of the account ID. Aggregated metrics hold no person. Outside the admin
// index to avoid a cycle with privacy.

export const ADMIN_MODELS = ['UserActivationEvent', 'BannerDismissal', 'PlatformSetting'];

export function registerAdminPrivacy(container: Container): void {
  const { prisma } = container;

  registerEraser('admin', {
    models: ADMIN_MODELS,
    order: 75,
    async plan(userId) {
      const activation = await prisma.userActivationEvent.count({ where: { userId } });
      return { module: 'admin', deleted: { activation }, kept: {} };
    },
    async erase(tx, userId, { pseudonym }) {
      const db = asPrismaTx(tx);
      await db.userActivationEvent.deleteMany({ where: { userId } });
      await db.bannerDismissal.deleteMany({ where: { userId } });
      await db.platformSetting.updateMany({
        where: { updatedBy: userId },
        data: { updatedBy: pseudonym },
      });
    },
  });

  registerExporter({
    module: 'admin',
    async export(userId) {
      const events = await prisma.userActivationEvent.findMany({
        where: { userId },
        orderBy: { occurredAt: 'asc' },
      });
      // The announcement they dismissed (PP1.13-S03b, D-576 answer 4).
      const dismissals = await new PrismaBannerDismissals(prisma).forUser(userId);
      return {
        json: {
          firstActions: events.map((e) => ({ action: e.action, at: iso(e.occurredAt) })),
          bannerDismissals: dismissals.map((d) => ({
            bannerId: d.bannerId,
            at: iso(d.dismissedAt),
          })),
        },
        csv: [],
        files: [],
      };
    },
  });
}
