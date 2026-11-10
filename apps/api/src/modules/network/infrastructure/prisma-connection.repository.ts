import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { ConnectionRepository, NewRequest } from '../application/connection-ports.js';
import type { ConnectionRow, ConnectionStatus } from '../domain/connection.js';
import { pairKey } from '../domain/pair.js';

// Connections in Prisma (PP1.5-S02). The pair row is inserted with `skipDuplicates`, so two
// crossing requests never abort a transaction: the second one re-reads the row and accepts it.

const ROW = {
  id: true,
  requesterId: true,
  addresseeId: true,
  status: true,
  held: true,
  createdAt: true,
  declinedAt: true,
  requesterFollowOptOut: true,
  addresseeFollowOptOut: true,
} as const;

export class PrismaConnectionRepository implements ConnectionRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly newId: () => string,
  ) {}

  async canBeAsked(userId: string): Promise<boolean> {
    const count = await this.prisma.user.count({
      where: { id: userId, status: 'active', profile: { deletedAt: null } },
    });
    return count > 0;
  }

  async lockMember(tx: Tx, userId: string): Promise<void> {
    // An update takes a row lock in PostgreSQL and InnoDB alike (plan T4, no raw SQL).
    await asPrismaTx(tx).user.update({ where: { id: userId }, data: { updatedAt: new Date() } });
  }

  findPair(tx: Tx, a: string, b: string): Promise<ConnectionRow | null> {
    return asPrismaTx(tx).connection.findUnique({ where: { pairKey: pairKey(a, b) }, select: ROW });
  }

  findById(tx: Tx, id: string): Promise<ConnectionRow | null> {
    return asPrismaTx(tx).connection.findUnique({ where: { id }, select: ROW });
  }

  async insert(tx: Tx, r: NewRequest): Promise<boolean> {
    const { count } = await asPrismaTx(tx).connection.createMany({
      data: [
        {
          id: r.id,
          requesterId: r.requesterId,
          addresseeId: r.addresseeId,
          pairKey: pairKey(r.requesterId, r.addresseeId),
          note: r.note,
          status: 'pending',
          held: r.held,
          createdAt: r.at,
        },
      ],
      skipDuplicates: true,
    });
    return count === 1;
  }

  async reopen(tx: Tx, id: string, r: NewRequest): Promise<void> {
    const db = asPrismaTx(tx).connection;
    const old = await db.findUniqueOrThrow({
      where: { id },
      select: { requesterId: true, requesterFollowOptOut: true, addresseeFollowOptOut: true },
    });
    // The follow opt-outs belong to people, not roles: swap them when the other person asks now.
    const swapped = old.requesterId !== r.requesterId;
    await db.update({
      where: { id },
      data: {
        requesterId: r.requesterId,
        addresseeId: r.addresseeId,
        requesterFollowOptOut: swapped ? old.addresseeFollowOptOut : old.requesterFollowOptOut,
        addresseeFollowOptOut: swapped ? old.requesterFollowOptOut : old.addresseeFollowOptOut,
        note: r.note,
        status: 'pending',
        held: r.held,
        createdAt: r.at,
        respondedAt: null,
      },
    });
  }

  async setStatus(
    tx: Tx,
    id: string,
    status: ConnectionStatus,
    at: Date,
    extra: { declinedAt?: Date } = {},
  ): Promise<void> {
    await asPrismaTx(tx).connection.update({
      where: { id },
      data: {
        status,
        respondedAt: at,
        ...(status === 'accepted' ? { held: false } : {}),
        ...extra,
      },
    });
  }

  countLivePending(tx: Tx, requesterId: string, since: Date): Promise<number> {
    return asPrismaTx(tx).connection.count({
      where: { requesterId, status: { in: ['pending', 'declined'] }, createdAt: { gt: since } },
    });
  }

  async logRequest(tx: Tx, id: string, requesterId: string, at: Date): Promise<void> {
    await asPrismaTx(tx).connectionRequestLog.create({ data: { id, requesterId, createdAt: at } });
  }

  async sentSince(tx: Tx, requesterId: string, since: Date) {
    const where = { requesterId, createdAt: { gt: since } };
    const db = asPrismaTx(tx).connectionRequestLog;
    const count = await db.count({ where });
    const oldest = await db.findFirst({
      where,
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    });
    return { count, oldest: oldest?.createdAt ?? null };
  }

  async followEachOther(
    tx: Tx,
    follows: { followerId: string; targetId: string }[],
    at: Date,
  ): Promise<void> {
    if (follows.length === 0) return;
    await asPrismaTx(tx).follow.createMany({
      data: follows.map((f) => ({
        id: this.newId(),
        followerId: f.followerId,
        targetType: 'user' as const,
        targetId: f.targetId,
        source: 'connection' as const,
        createdAt: at,
      })),
      skipDuplicates: true, // an existing (manual) follow stays as it is
    });
  }

  async deleteConnectionFollows(tx: Tx, a: string, b: string): Promise<void> {
    await asPrismaTx(tx).follow.deleteMany({
      where: {
        targetType: 'user',
        source: 'connection',
        OR: [
          { followerId: a, targetId: b },
          { followerId: b, targetId: a },
        ],
      },
    });
  }
}
