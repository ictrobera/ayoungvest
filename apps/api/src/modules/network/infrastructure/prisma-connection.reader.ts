import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  ConnectionReader,
  NoteStatus,
  Page,
  RequestListRow,
} from '../application/connection-ports.js';
import type { ConnectionRow } from '../domain/connection.js';
import { pairKey } from '../domain/pair.js';

// Reading requests and relationships in Prisma (PP1.5-S03). Lists are newest first, keyset on
// (sent at, id). Blocks delete the pair's row (S01), so blocked people never appear (A-4).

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
  note: true,
  noteStatus: true,
} as const;
const person = {
  select: { id: true, profile: { select: { displayName: true, avatarKey: true } } },
};
const before = (page: Page) =>
  page.after
    ? {
        OR: [
          { createdAt: { lt: page.after.at } },
          { createdAt: page.after.at, id: { lt: page.after.id } },
        ],
      }
    : {};

type Found = ConnectionRow & {
  note: string | null;
  noteStatus: NoteStatus;
  requester: { id: string; profile: { displayName: string; avatarKey: string | null } | null };
  addressee: { id: string; profile: { displayName: string; avatarKey: string | null } | null };
};
const toRow = (row: Found, otherSide: 'requester' | 'addressee'): RequestListRow => {
  const { requester, addressee, ...rest } = row;
  const other = otherSide === 'requester' ? requester : addressee;
  return {
    ...rest,
    other: {
      id: other.id,
      displayName: other.profile?.displayName ?? '',
      avatarKey: other.profile?.avatarKey ?? null,
    },
  };
};

export class PrismaConnectionReader implements ConnectionReader {
  constructor(private readonly prisma: PrismaClient) {}

  async incoming(userId: string, since: Date, page: Page) {
    const rows = await this.prisma.connection.findMany({
      where: {
        addresseeId: userId,
        status: 'pending',
        held: false,
        createdAt: { gt: since },
        ...before(page),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: page.limit,
      select: { ...ROW, requester: person, addressee: person },
    });
    return rows.map((r) => toRow(r, 'requester'));
  }

  async outgoing(userId: string, page: Page) {
    const rows = await this.prisma.connection.findMany({
      where: { requesterId: userId, status: { in: ['pending', 'declined'] }, ...before(page) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: page.limit,
      select: { ...ROW, requester: person, addressee: person },
    });
    return rows.map((r) => toRow(r, 'addressee'));
  }

  pair(a: string, b: string): Promise<ConnectionRow | null> {
    return this.prisma.connection.findUnique({ where: { pairKey: pairKey(a, b) }, select: ROW });
  }

  async follows(a: string, b: string) {
    const rows = await this.prisma.follow.findMany({
      where: {
        targetType: 'user',
        OR: [
          { followerId: a, targetId: b },
          { followerId: b, targetId: a },
        ],
      },
      select: { followerId: true },
    });
    return {
      aFollowsB: rows.some((r) => r.followerId === a),
      bFollowsA: rows.some((r) => r.followerId === b),
    };
  }

  async existingRequests(ids: readonly string[]) {
    const rows = await this.prisma.connection.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true },
    });
    return new Set(rows.map((r) => r.id));
  }

  async activeMembers(ids: readonly string[]) {
    const rows = await this.prisma.user.findMany({
      where: { id: { in: [...ids] }, status: 'active', profile: { deletedAt: null } },
      select: { id: true },
    });
    return new Set(rows.map((r) => r.id));
  }
}
