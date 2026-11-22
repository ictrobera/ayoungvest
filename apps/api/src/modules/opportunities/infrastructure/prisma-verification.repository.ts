import type { CheckMethod, SpotCheckResult } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  VerificationRepository,
  VerificationRow,
} from '../application/verification.service.js';

// Verifications in Prisma (PP1.10-S03b). Curator names come from profiles (a curator id is a
// plain column, so a deleted account shows no name).

export class PrismaVerificationRepository implements VerificationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listing(tx: Tx, id: string) {
    const row = await asPrismaTx(tx).opportunity.findUnique({
      where: { id },
      select: { createdBy: true, updatedBy: true, verificationStatus: true },
    });
    return row
      ? {
          createdBy: row.createdBy,
          updatedBy: row.updatedBy,
          verified: row.verificationStatus === 'verified',
        }
      : null;
  }

  async verify(
    tx: Tx,
    entry: {
      id: string;
      opportunityId: string;
      curatorId: string;
      method: CheckMethod;
      note: string;
    },
    at: Date,
  ): Promise<void> {
    const db = asPrismaTx(tx);
    await db.opportunityVerification.create({ data: { ...entry, createdAt: at } });
    await db.opportunity.update({
      where: { id: entry.opportunityId },
      data: {
        verificationStatus: 'verified',
        verifiedAt: at,
        verifiedBy: entry.curatorId,
        lastCheckedAt: at,
        lastCheckedBy: entry.curatorId,
      },
    });
  }

  async unverify(tx: Tx, opportunityId: string): Promise<void> {
    await asPrismaTx(tx).opportunity.update({
      where: { id: opportunityId },
      data: { verificationStatus: 'unverified', verifiedAt: null, verifiedBy: null },
    });
  }

  async list(
    curatorId: string | null,
    after: { at: Date; id: string } | null,
    limit: number,
  ): Promise<VerificationRow[]> {
    const rows = await this.prisma.opportunityVerification.findMany({
      where: {
        ...(curatorId ? { curatorId } : {}),
        ...(after
          ? {
              OR: [{ createdAt: { lt: after.at } }, { createdAt: after.at, id: { lt: after.id } }],
            }
          : {}),
      },
      include: { opportunity: { select: { title: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    const profiles = await this.prisma.profile.findMany({
      where: { userId: { in: [...new Set(rows.map((r) => r.curatorId))] } },
      select: { userId: true, displayName: true },
    });
    const names = new Map(profiles.map((p) => [p.userId, p.displayName]));
    return rows.map((r) => ({
      id: r.id,
      opportunityId: r.opportunityId,
      title: r.opportunity.title,
      curatorId: r.curatorId,
      curatorName: names.get(r.curatorId) ?? null,
      method: r.method as CheckMethod,
      note: r.note,
      createdAt: r.createdAt,
      spotCheck:
        r.spotCheckResult && r.spotCheckedAt
          ? { result: r.spotCheckResult, at: r.spotCheckedAt }
          : null,
    }));
  }

  async spotCheck(
    tx: Tx,
    id: string,
    check: { result: SpotCheckResult; by: string; at: Date },
  ): Promise<{ opportunityId: string } | null> {
    const db = asPrismaTx(tx);
    const found = await db.opportunityVerification.findUnique({
      where: { id },
      select: { opportunityId: true },
    });
    if (!found) return null;
    await db.opportunityVerification.update({
      where: { id },
      data: { spotCheckResult: check.result, spotCheckedBy: check.by, spotCheckedAt: check.at },
    });
    return found;
  }
}
