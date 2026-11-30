import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx } from '../../../shared/infrastructure/prisma.js';
import type { ConsentKind, ConsentRepository, NewConsent } from '../application/ports.js';

// Consent records (PP1.1-S04, TRS-08, LEG-01): what was accepted, which version, and when.
export class PrismaConsentRepository implements ConsentRepository {
  async createMany(consents: NewConsent[], tx: Tx): Promise<void> {
    await asPrismaTx(tx).consent.createMany({ data: consents });
  }

  async withdraw(userId: string, kind: ConsentKind, at: Date, tx: Tx): Promise<void> {
    await asPrismaTx(tx).consent.updateMany({
      where: { userId, kind, withdrawnAt: null },
      data: { withdrawnAt: at },
    });
  }
}
