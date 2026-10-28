import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx } from '../../../shared/infrastructure/prisma.js';
import type { ConsentRepository, NewConsent } from '../application/ports.js';

// Consent records (PP1.1-S04, TRS-08, LEG-01): what was accepted, which version, and when.
export class PrismaConsentRepository implements ConsentRepository {
  async createMany(consents: NewConsent[], tx: Tx): Promise<void> {
    await asPrismaTx(tx).consent.createMany({ data: consents });
  }
}
