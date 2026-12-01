import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { OfferRow, OwnershipRepository } from '../application/ownership-ports.js';

// Ownership offers (PP1.7-S06). Any answer clears `activeKey`.

const OFFER = {
  id: true,
  projectId: true,
  fromUserId: true,
  toUserId: true,
  status: true,
  createdAt: true,
  respondedAt: true,
} as const;
const PERSON = { id: true, profile: { select: { displayName: true, avatarKey: true } } } as const;
type PersonRow = { id: string; profile: { displayName: string; avatarKey: string | null } | null };
const person = (u: PersonRow) => ({
  id: u.id,
  displayName: u.profile?.displayName ?? '',
  avatarKey: u.profile?.avatarKey ?? null,
});

export class PrismaOwnershipRepository implements OwnershipRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private db(tx: Tx | null) {
    return tx ? asPrismaTx(tx) : this.prisma;
  }

  findOffer(tx: Tx | null, id: string) {
    return this.db(tx).projectOwnershipOffer.findUnique({ where: { id }, select: OFFER });
  }

  pendingOffers(tx: Tx | null, projectId: string) {
    return this.db(tx).projectOwnershipOffer.findMany({
      where: { projectId, status: 'pending' },
      orderBy: { createdAt: 'desc' },
      select: OFFER,
    });
  }

  async releaseExpiredKey(tx: Tx, projectId: string, createdBefore: Date) {
    await this.db(tx).projectOwnershipOffer.updateMany({
      where: { activeKey: projectId, status: 'pending', createdAt: { lte: createdBefore } },
      data: { activeKey: null },
    });
  }

  async insertOffer(tx: Tx, row: OfferRow & { activeKey: string }) {
    await this.db(tx).projectOwnershipOffer.create({ data: row });
  }

  async setStatus(tx: Tx, id: string, status: OfferRow['status'], at: Date) {
    const { count } = await this.db(tx).projectOwnershipOffer.updateMany({
      where: { id, status: 'pending' },
      data: { status, respondedAt: at, activeKey: null },
    });
    return count === 1;
  }

  async openOffers(where: { projectId: string } | { toUserId: string }, since: Date) {
    const rows = await this.prisma.projectOwnershipOffer.findMany({
      where: {
        ...where,
        status: 'pending',
        createdAt: { gt: since },
        project: { deletedAt: null },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        ...OFFER,
        project: { select: { id: true, title: true } },
        toUser: { select: PERSON },
      },
    });
    const fromIds = [...new Set(rows.map((r) => r.fromUserId))];
    const senders = await this.prisma.user.findMany({
      where: { id: { in: fromIds } },
      select: PERSON,
    });
    const byId = new Map(senders.map((s) => [s.id, person(s)]));
    return rows.map(({ toUser, ...r }) => ({
      ...r,
      to: person(toUser),
      from: byId.get(r.fromUserId) ?? { id: r.fromUserId, displayName: '', avatarKey: null },
    }));
  }

  expiredOffers(before: Date, limit: number) {
    return this.prisma.projectOwnershipOffer.findMany({
      where: { status: 'pending', createdAt: { lte: before } },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: OFFER,
    });
  }

  pendingOffersTo(tx: Tx, projectId: string, toUserId: string) {
    return this.db(tx).projectOwnershipOffer.findMany({
      where: { projectId, toUserId, status: 'pending' },
      select: OFFER,
    });
  }

  pendingOffersBetween(tx: Tx, a: string, b: string) {
    return this.db(tx).projectOwnershipOffer.findMany({
      where: {
        status: 'pending',
        OR: [
          { fromUserId: a, toUserId: b },
          { fromUserId: b, toUserId: a },
        ],
      },
      select: OFFER,
    });
  }

  async transfer(tx: Tx, projectId: string, from: string, to: string) {
    const db = this.db(tx);
    await db.project.update({ where: { id: projectId }, data: { ownerId: to } });
    await db.projectMember.update({
      where: { projectId_userId: { projectId, userId: to } },
      data: { permission: 'owner' },
    });
    await db.projectMember.update({
      where: { projectId_userId: { projectId, userId: from } },
      data: { permission: 'admin' },
    });
  }

  async longestServingMember(tx: Tx, projectId: string, ownerId: string) {
    const row = await this.db(tx).projectMember.findFirst({
      where: { projectId, userId: { not: ownerId } },
      orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
      select: { userId: true },
    });
    return row?.userId ?? null;
  }

  async longestServingAdmin(tx: Tx, projectId: string) {
    const row = await this.db(tx).projectMember.findFirst({
      where: { projectId, permission: 'admin' },
      orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
      select: { userId: true },
    });
    return row?.userId ?? null;
  }
}
