import type { DuplicateMatchDto, OpportunityStatus, PermittedUse } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  CurationFilter,
  ListingData,
  ListingRecord,
  ListingRepository,
} from '../application/ports.js';
import type { PublishSource } from '../domain/publish-rules.js';

// Listings in Prisma (PP1.10-S02a). Eligible geography, sectors and stages live in
// opportunity_tags; they are replaced whole on every save.

type Db = ReturnType<typeof asPrismaTx> | PrismaClient;
type Row = Awaited<ReturnType<PrismaClient['opportunity']['findUniqueOrThrow']>> & {
  tags: { kind: 'geography' | 'sector' | 'stage'; code: string }[];
  source: { permittedUse: PermittedUse } | null;
};

const INCLUDE = { tags: true, source: { select: { permittedUse: true } } } as const;

const dateOnly = (value: string | null) => (value ? new Date(`${value}T00:00:00Z`) : null);

function toRecord(row: Row): ListingRecord {
  const codes = (kind: Row['tags'][number]['kind']) =>
    row.tags
      .filter((tag) => tag.kind === kind)
      .map((tag) => tag.code)
      .sort();
  return {
    id: row.id,
    title: row.title,
    organizationName: row.organizationName,
    type: row.type,
    sourceId: row.sourceId,
    sourceUrl: row.sourceUrl,
    sourceUrlNormalized: row.sourceUrlNormalized,
    applicationUrl: row.applicationUrl,
    description: row.description,
    eligibility: row.eligibility,
    benefits: row.benefits,
    requirements: row.requirements,
    deadlineAt: row.deadlineAt,
    deadlineTimezone: row.deadlineTimezone,
    deadlineDateOnly: row.deadlineDateOnly,
    isRolling: row.isRolling,
    publicationDate: row.publicationDate?.toISOString().slice(0, 10) ?? null,
    unconfirmedFields: (row.unconfirmedFields as string[]) ?? [],
    eligibleGeography: codes('geography'),
    sectors: codes('sector'),
    stages: codes('stage'),
    status: row.status,
    verificationStatus: row.verificationStatus,
    verifiedAt: row.verifiedAt,
    reviewState: row.reviewState,
    hidden: row.hidden,
    sourcePermittedUse: row.source?.permittedUse ?? null,
    lastCheckedAt: row.lastCheckedAt,
    closedAt: row.closedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function columns(data: ListingData) {
  const { eligibleGeography, sectors, stages, publicationDate, ...rest } = data;
  void eligibleGeography;
  void sectors;
  void stages;
  return { ...rest, publicationDate: dateOnly(publicationDate) };
}

const tags = (data: ListingData) => [
  ...data.eligibleGeography.map((code) => ({ kind: 'geography' as const, code })),
  ...data.sectors.map((code) => ({ kind: 'sector' as const, code })),
  ...data.stages.map((code) => ({ kind: 'stage' as const, code })),
];

export class PrismaListingRepository implements ListingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private db(tx: Tx | null): Db {
    return tx ? asPrismaTx(tx) : this.prisma;
  }

  async find(tx: Tx | null, id: string): Promise<ListingRecord | null> {
    const row = await this.db(tx).opportunity.findUnique({
      where: { id },
      include: INCLUDE,
    });
    return row ? toRecord(row) : null;
  }

  async findMany(ids: readonly string[]): Promise<ListingRecord[]> {
    const rows = await this.prisma.opportunity.findMany({
      where: { id: { in: [...ids] } },
      include: INCLUDE,
    });
    const byId = new Map(rows.map((row) => [row.id, toRecord(row)]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  async duplicates(
    tx: Tx,
    normalizedUrl: string,
    exceptId: string | null,
  ): Promise<DuplicateMatchDto[]> {
    return asPrismaTx(tx).opportunity.findMany({
      where: {
        sourceUrlNormalized: normalizedUrl,
        status: { in: ['open', 'draft'] },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true, title: true, status: true },
      orderBy: { createdAt: 'asc' },
      take: 10,
    });
  }

  async sourceExists(tx: Tx, sourceId: string): Promise<boolean> {
    return (await asPrismaTx(tx).opportunitySource.count({ where: { id: sourceId } })) > 0;
  }

  async create(tx: Tx, id: string, data: ListingData, by: string, at: Date): Promise<void> {
    await asPrismaTx(tx).opportunity.create({
      data: {
        id,
        ...columns(data),
        lastCheckedAt: at,
        lastCheckedBy: by,
        createdBy: by,
        updatedBy: by,
        createdAt: at,
        tags: { create: tags(data) },
      },
    });
  }

  async update(
    tx: Tx,
    id: string,
    data: ListingData,
    by: string,
    options: { resetVerification: boolean },
  ): Promise<void> {
    const db = asPrismaTx(tx);
    await db.opportunityTag.deleteMany({ where: { opportunityId: id } });
    await db.opportunity.update({
      where: { id },
      data: {
        ...columns(data),
        updatedBy: by,
        ...(options.resetVerification
          ? { verificationStatus: 'unverified', verifiedAt: null, verifiedBy: null }
          : {}),
        tags: { create: tags(data) },
      },
    });
  }

  async markChecked(tx: Tx, id: string, by: string, at: Date): Promise<void> {
    await asPrismaTx(tx).opportunity.update({
      where: { id },
      data: { lastCheckedAt: at, lastCheckedBy: by },
    });
  }

  async source(tx: Tx, sourceId: string): Promise<PublishSource | null> {
    const row = await asPrismaTx(tx).opportunitySource.findUnique({
      where: { id: sourceId },
      include: { domains: true },
    });
    return row
      ? { permittedUse: row.permittedUse, domains: row.domains.map((d) => d.domain) }
      : null;
  }

  async setStatus(
    tx: Tx,
    id: string,
    status: OpportunityStatus,
    by: string,
    closedAt: Date | null,
  ): Promise<void> {
    await asPrismaTx(tx).opportunity.update({
      where: { id },
      data: { status, updatedBy: by, ...(closedAt ? { closedAt } : {}) },
    });
  }

  async expiredOpen(now: Date, limit: number): Promise<string[]> {
    const rows = await this.prisma.opportunity.findMany({
      where: { status: 'open', isRolling: false, deadlineAt: { lte: now } },
      select: { id: true },
      orderBy: [{ deadlineAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    return rows.map((r) => r.id);
  }

  async closeExpired(tx: Tx, ids: readonly string[], at: Date): Promise<void> {
    await asPrismaTx(tx).opportunity.updateMany({
      where: { id: { in: [...ids] }, status: 'open' },
      data: { status: 'closed', closedAt: at },
    });
  }

  async setHidden(
    tx: Tx,
    id: string,
    hide: { reason: string; by: string; at: Date } | null,
  ): Promise<void> {
    await asPrismaTx(tx).opportunity.update({
      where: { id },
      data: hide
        ? { hidden: true, hiddenReason: hide.reason, hiddenBy: hide.by, hiddenAt: hide.at }
        : { hidden: false, hiddenReason: null, hiddenBy: null, hiddenAt: null },
    });
  }

  async list(
    filter: CurationFilter,
    after: { at: Date; id: string } | null,
    limit: number,
  ): Promise<ListingRecord[]> {
    const rows = await this.prisma.opportunity.findMany({
      where: {
        ...(filter.status ? { status: filter.status } : {}),
        ...(filter.verification ? { verificationStatus: filter.verification } : {}),
        ...(filter.reviewState ? { reviewState: filter.reviewState } : {}),
        ...(filter.hidden !== undefined ? { hidden: filter.hidden } : {}),
        ...(filter.checkedBefore
          ? { status: 'open' as const, lastCheckedAt: { lt: filter.checkedBefore } }
          : {}),
        ...(filter.q
          ? {
              OR: [
                { title: { contains: filter.q, mode: 'insensitive' as const } },
                { organizationName: { contains: filter.q, mode: 'insensitive' as const } },
              ],
            }
          : {}),
        ...(after
          ? {
              AND: [
                {
                  OR: [
                    { updatedAt: { lt: after.at } },
                    { updatedAt: after.at, id: { lt: after.id } },
                  ],
                },
              ],
            }
          : {}),
      },
      include: INCLUDE,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return rows.map(toRecord);
  }
}
