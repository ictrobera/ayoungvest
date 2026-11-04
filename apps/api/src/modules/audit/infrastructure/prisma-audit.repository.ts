import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { AuditFilters, AuditRepository, StoredAuditRow } from '../application/ports.js';
import type { ChainPosition } from '../domain/audit-chain.js';

// `audit_events` and `audit_chain_head` (PP1.2-S01). The head lock is a plain UPDATE of the single
// head row: it takes a row lock in PostgreSQL and in MySQL InnoDB alike, held until the caller's
// transaction ends, so writers queue and the chain stays linear (PORT-01, no raw SQL).
const HEAD_ID = 1;

export class PrismaAuditRepository implements AuditRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async lockHead(tx: Tx, at: Date): Promise<ChainPosition> {
    const head = await asPrismaTx(tx).auditChainHead.update({
      where: { id: HEAD_ID },
      data: { lockedAt: at },
    });
    return { seq: head.lastSeq, hash: head.lastHash };
  }

  async append(tx: Tx, row: StoredAuditRow): Promise<void> {
    const db = asPrismaTx(tx);
    await db.auditEvent.create({ data: { ...row, metadata: row.metadata as object } });
    await db.auditChainHead.update({
      where: { id: HEAD_ID },
      data: { lastSeq: row.seq, lastHash: row.hash },
    });
  }

  async head(): Promise<ChainPosition> {
    const head = await this.prisma.auditChainHead.findUniqueOrThrow({ where: { id: HEAD_ID } });
    return { seq: head.lastSeq, hash: head.lastHash };
  }

  async countsForUser(userId: string): Promise<{ onUser: number; byUser: number }> {
    const [onUser, byUser] = await Promise.all([
      this.prisma.auditEvent.count({ where: { targetType: 'user', targetId: userId } }),
      this.prisma.auditEvent.count({ where: { actorId: userId } }),
    ]);
    return { onUser, byUser };
  }

  readAfter(afterSeq: bigint, limit: number): Promise<StoredAuditRow[]> {
    return this.prisma.auditEvent.findMany({
      where: { seq: { gt: afterSeq } },
      orderBy: { seq: 'asc' },
      take: limit,
    });
  }

  list(
    filters: AuditFilters,
    beforeSeq: bigint | undefined,
    limit: number,
  ): Promise<StoredAuditRow[]> {
    return this.prisma.auditEvent.findMany({
      where: {
        ...(filters.actorId ? { actorId: filters.actorId } : {}),
        ...(filters.targetType ? { targetType: filters.targetType } : {}),
        ...(filters.targetId ? { targetId: filters.targetId } : {}),
        ...(filters.action ? { action: filters.action } : {}),
        ...(beforeSeq !== undefined ? { seq: { lt: beforeSeq } } : {}),
      },
      orderBy: { seq: 'desc' },
      take: limit,
    });
  }
}
