import type { Tx } from '../../../shared/application/ports.js';
import {
  asPrismaTx,
  insensitive,
  type PrismaClient,
} from '../../../shared/infrastructure/prisma.js';
import type { SourceData, SourceRecord, SourceRepository } from '../application/sources.service.js';

// Sources in Prisma (PP1.10-S03a). Domains are their own rows (the domain is the key, A-3);
// they are replaced whole on every save.

const include = { domains: true, _count: { select: { opportunities: true } } } as const;
type Row = Awaited<ReturnType<PrismaClient['opportunitySource']['findUniqueOrThrow']>> & {
  domains: { domain: string }[];
  _count: { opportunities: number };
};

function toRecord(row: Row): SourceRecord {
  return {
    id: row.id,
    name: row.name,
    domains: row.domains.map((d) => d.domain).sort(),
    permittedUse: row.permittedUse,
    termsUrl: row.termsUrl,
    termsNote: row.termsNote,
    termsCheckedAt: row.termsCheckedAt?.toISOString().slice(0, 10) ?? null,
    listingCount: row._count.opportunities,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const columns = (data: SourceData) => ({
  name: data.name,
  permittedUse: data.permittedUse,
  termsUrl: data.termsUrl,
  termsNote: data.termsNote,
  termsCheckedAt: data.termsCheckedAt ? new Date(`${data.termsCheckedAt}T00:00:00Z`) : null,
});

export class PrismaSourceRepository implements SourceRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(q: string | null): Promise<SourceRecord[]> {
    const rows = await this.prisma.opportunitySource.findMany({
      where: q
        ? {
            OR: [
              { name: { contains: q, ...insensitive() } },
              { domains: { some: { domain: { contains: q.toLowerCase() } } } },
            ],
          }
        : {},
      include,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: 200,
    });
    return rows.map(toRecord);
  }

  async find(tx: Tx | null, id: string): Promise<SourceRecord | null> {
    const db = tx ? asPrismaTx(tx) : this.prisma;
    const row = await db.opportunitySource.findUnique({ where: { id }, include });
    return row ? toRecord(row) : null;
  }

  async takenDomains(tx: Tx, domains: string[], exceptId: string | null): Promise<string[]> {
    const rows = await asPrismaTx(tx).opportunitySourceDomain.findMany({
      where: { domain: { in: domains }, ...(exceptId ? { sourceId: { not: exceptId } } : {}) },
      select: { domain: true },
    });
    return rows.map((r) => r.domain).sort();
  }

  async create(tx: Tx, id: string, data: SourceData, by: string, at: Date): Promise<void> {
    await asPrismaTx(tx).opportunitySource.create({
      data: {
        id,
        ...columns(data),
        createdBy: by,
        createdAt: at,
        domains: { create: data.domains.map((domain) => ({ domain })) },
      },
    });
  }

  async update(tx: Tx, id: string, data: SourceData): Promise<void> {
    const db = asPrismaTx(tx);
    await db.opportunitySourceDomain.deleteMany({ where: { sourceId: id } });
    await db.opportunitySource.update({
      where: { id },
      data: { ...columns(data), domains: { create: data.domains.map((domain) => ({ domain })) } },
    });
  }

  async unpublishOpen(tx: Tx, sourceId: string, by: string): Promise<string[]> {
    const db = asPrismaTx(tx);
    const open = await db.opportunity.findMany({
      where: { sourceId, status: 'open' },
      select: { id: true },
    });
    const ids = open.map((r) => r.id);
    if (ids.length > 0) {
      await db.opportunity.updateMany({
        where: { id: { in: ids } },
        data: { status: 'draft', updatedBy: by },
      });
    }
    return ids;
  }
}
