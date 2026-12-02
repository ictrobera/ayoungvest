import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { DsrRow } from '../application/dsr.service.js';

// Data-subject requests in Prisma (PP1.12-S05a). The queue reads the requester's display name and
// email for the admin; a purged requester's request has a pseudonymous ID and no account.

/** Still open (or in progress) after the due date. */
const overdueAt = (now: Date) => ({
  status: { in: ['open' as const, 'in_progress' as const] },
  dueAt: { lt: now },
});

export class PrismaDsrRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(tx: Tx, row: DsrRow) {
    await asPrismaTx(tx).dataSubjectRequest.create({ data: row });
  }

  mine(userId: string): Promise<DsrRow[]> {
    return this.prisma.dataSubjectRequest.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  find(id: string): Promise<DsrRow | null> {
    return this.prisma.dataSubjectRequest.findUnique({ where: { id } });
  }

  /** How many requests are overdue at `now` (the admin home warning, PP1.13-S02c). */
  countOverdue(now: Date): Promise<number> {
    return this.prisma.dataSubjectRequest.count({ where: overdueAt(now) });
  }

  async queue(input: {
    status?: DsrRow['status'];
    overdueAt?: Date;
    after: { dueAt: Date; id: string } | null;
    limit: number;
  }) {
    const rows = await this.prisma.dataSubjectRequest.findMany({
      where: {
        ...(input.status ? { status: input.status } : {}),
        ...(input.overdueAt ? overdueAt(input.overdueAt) : {}),
        ...(input.after
          ? {
              OR: [
                { dueAt: { gt: input.after.dueAt } },
                { dueAt: input.after.dueAt, id: { gt: input.after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
      take: input.limit,
    });
    const ids = [...new Set(rows.flatMap((r) => (r.userId ? [r.userId] : [])))];
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids }, status: { not: 'deleted' } },
      select: { id: true, email: true, profile: { select: { displayName: true } } },
    });
    const byId = new Map(users.map((u) => [u.id, u]));
    return rows.map((r) => {
      const user = r.userId ? byId.get(r.userId) : undefined;
      return {
        ...r,
        displayName: user?.profile?.displayName ?? null,
        email: user?.email ?? null,
      };
    });
  }

  async decide(
    tx: Tx,
    id: string,
    change: {
      status: DsrRow['status'];
      resolution: string | null;
      handledBy: string;
      closedAt: Date | null;
    },
  ) {
    await asPrismaTx(tx).dataSubjectRequest.update({ where: { id }, data: change });
  }
}
