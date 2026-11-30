import type { Container } from '../../container.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import { iso, registerEraser, registerExporter } from '../privacy/index.js';

// The Opportunity Hub in account deletion and export (PP1.12-S02d1; PRF-08, PRF-09). Saved items
// go. Listings, sources and verifications stay for members, with the curator's account ID replaced
// by the pseudonymous ID wherever it is recorded (A-3). The export has the saved items and, for a
// curator, the listings they created and the checks they wrote. Outside the opportunities index to
// avoid a cycle with privacy.

export const OPPORTUNITY_MODELS = [
  'Opportunity',
  'OpportunitySource',
  'OpportunityVerification',
  'SavedOpportunity',
];

const CURATOR_COLUMNS = [
  'createdBy',
  'updatedBy',
  'lastCheckedBy',
  'verifiedBy',
  'hiddenBy',
] as const;

export function registerOpportunityPrivacy(container: Container): void {
  const { prisma } = container;

  registerEraser('opportunities', {
    models: OPPORTUNITY_MODELS,
    order: 70,
    async plan(userId) {
      const saved = await prisma.savedOpportunity.count({ where: { userId } });
      const listings = await prisma.opportunity.count({ where: { createdBy: userId } });
      return { module: 'opportunities', deleted: { saved }, kept: { listings } };
    },
    async erase(tx, userId, { pseudonym }) {
      const db = asPrismaTx(tx);
      await db.savedOpportunity.deleteMany({ where: { userId } });
      for (const column of CURATOR_COLUMNS) {
        await db.opportunity.updateMany({
          where: { [column]: userId },
          data: { [column]: pseudonym },
        });
      }
      await db.opportunitySource.updateMany({
        where: { createdBy: userId },
        data: { createdBy: pseudonym },
      });
      await db.opportunityVerification.updateMany({
        where: { curatorId: userId },
        data: { curatorId: pseudonym },
      });
      await db.opportunityVerification.updateMany({
        where: { spotCheckedBy: userId },
        data: { spotCheckedBy: pseudonym },
      });
    },
  });

  registerExporter({
    module: 'opportunities',
    async export(userId) {
      const [saved, listings, checks] = await Promise.all([
        prisma.savedOpportunity.findMany({
          where: { userId },
          orderBy: { createdAt: 'asc' },
          include: { opportunity: { select: { title: true } } },
        }),
        prisma.opportunity.findMany({
          where: { createdBy: userId },
          orderBy: { createdAt: 'asc' },
          select: { title: true, status: true, createdAt: true },
        }),
        prisma.opportunityVerification.findMany({
          where: { curatorId: userId },
          orderBy: { createdAt: 'asc' },
          include: { opportunity: { select: { title: true } } },
        }),
      ]);
      const savedRows = saved.map((s) => ({
        title: s.opportunity.title,
        savedAt: iso(s.createdAt),
      }));
      return {
        json: {
          saved: savedRows,
          listingsCreated: listings.map((l) => ({
            title: l.title,
            status: l.status,
            createdAt: iso(l.createdAt),
          })),
          checksWritten: checks.map((v) => ({
            listing: v.opportunity.title,
            note: v.note,
            at: iso(v.createdAt),
          })),
        },
        csv: [{ name: 'saved-opportunities', rows: savedRows }],
        files: [],
      };
    },
  });
}
