import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { MemberSummary, Page } from '../application/connection-ports.js';
import type {
  FollowRepository,
  FollowTargetType,
  Listed,
  NetworkReader,
} from '../application/network-ports.js';
import { pairKey } from '../domain/pair.js';

// Connections, counts and follows in Prisma (PP1.5-S04). Lists are newest first, keyset on
// (time, id); people to leave out (blocks) are filtered in the query, so pages stay full.

const keyset = (field: string, page: Page) =>
  page.after
    ? {
        OR: [
          { [field]: { lt: page.after.at } },
          { [field]: page.after.at, id: { lt: page.after.id } },
        ],
      }
    : {};
const live = { status: 'active' as const, profile: { deletedAt: null } };

export class PrismaNetworkReader implements NetworkReader, FollowRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly newId: () => string,
  ) {}

  async profileAccess(userId: string) {
    const row = await this.prisma.profile.findUnique({
      where: { userId },
      select: { visibility: true, deletedAt: true, user: { select: { status: true } } },
    });
    if (!row) return null;
    return { active: row.user.status === 'active' && !row.deletedAt, visibility: row.visibility };
  }

  async areConnected(a: string, b: string) {
    const row = await this.prisma.connection.findUnique({
      where: { pairKey: pairKey(a, b) },
      select: { status: true },
    });
    return row?.status === 'accepted';
  }

  async connectedIds(userId: string) {
    const rows = await this.prisma.connection.findMany({
      where: { status: 'accepted', OR: [{ requesterId: userId }, { addresseeId: userId }] },
      select: { requesterId: true, addresseeId: true },
    });
    return rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId));
  }

  private connectionsWhere(ownerId: string, exclude: readonly string[]) {
    const notExcluded = { notIn: [...exclude] };
    return {
      status: 'accepted' as const,
      OR: [
        { requesterId: ownerId, addresseeId: notExcluded, addressee: live },
        { addresseeId: ownerId, requesterId: notExcluded, requester: live },
      ],
    };
  }

  async connections(ownerId: string, exclude: readonly string[], page: Page): Promise<Listed[]> {
    const rows = await this.prisma.connection.findMany({
      where: { AND: [this.connectionsWhere(ownerId, exclude), keyset('respondedAt', page)] },
      orderBy: [{ respondedAt: 'desc' }, { id: 'desc' }],
      take: page.limit,
      select: { id: true, requesterId: true, addresseeId: true, respondedAt: true },
    });
    const others = rows.map((r) => (r.requesterId === ownerId ? r.addresseeId : r.requesterId));
    const people = await this.members(others);
    return rows.flatMap((r, i) => {
      const member = people.get(others[i]!);
      // The cursor is the connection row's (time, id).
      return member ? [{ ...member, cursorId: r.id, at: r.respondedAt ?? new Date(0) }] : [];
    });
  }

  countConnections(ownerId: string, exclude: readonly string[]) {
    return this.prisma.connection.count({ where: this.connectionsWhere(ownerId, exclude) });
  }

  private followersWhere(
    targetId: string,
    exclude: readonly string[],
    targetType: FollowTargetType = 'user',
  ) {
    return {
      targetType,
      targetId,
      followerId: { notIn: [...exclude] },
      follower: live,
    };
  }

  countFollowers(
    targetId: string,
    exclude: readonly string[],
    targetType: FollowTargetType = 'user',
  ) {
    return this.prisma.follow.count({ where: this.followersWhere(targetId, exclude, targetType) });
  }

  async followers(
    targetId: string,
    exclude: readonly string[],
    page: Page,
    targetType: FollowTargetType = 'user',
  ): Promise<Listed[]> {
    const rows = await this.prisma.follow.findMany({
      where: {
        AND: [this.followersWhere(targetId, exclude, targetType), keyset('createdAt', page)],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: page.limit,
      select: { id: true, followerId: true, createdAt: true },
    });
    return this.withMembers(rows.map((r) => ({ id: r.id, person: r.followerId, at: r.createdAt })));
  }

  async following(userId: string, page: Page): Promise<Listed[]> {
    const rows = await this.prisma.follow.findMany({
      where: { followerId: userId, targetType: 'user', ...keyset('createdAt', page) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: page.limit,
      select: { id: true, targetId: true, createdAt: true },
    });
    return this.withMembers(rows.map((r) => ({ id: r.id, person: r.targetId, at: r.createdAt })));
  }

  private async withMembers(rows: { id: string; person: string; at: Date }[]) {
    const people = await this.members(rows.map((r) => r.person));
    return rows.flatMap((r) => {
      const member = people.get(r.person);
      return member ? [{ ...member, cursorId: r.id, at: r.at }] : [];
    });
  }

  async members(ids: readonly string[]): Promise<Map<string, MemberSummary>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.profile.findMany({
      where: { userId: { in: [...ids] }, deletedAt: null, user: { status: 'active' } },
      select: { userId: true, displayName: true, avatarKey: true },
    });
    return new Map(
      rows.map((r) => [
        r.userId,
        { id: r.userId, displayName: r.displayName, avatarKey: r.avatarKey },
      ]),
    );
  }

  async followedIds(followerId: string, ids: readonly string[]) {
    const rows = await this.prisma.follow.findMany({
      where: { followerId, targetType: 'user', targetId: { in: [...ids] } },
      select: { targetId: true },
    });
    return new Set(rows.map((r) => r.targetId));
  }

  async follow(followerId: string, targetType: FollowTargetType, targetId: string, at: Date) {
    await this.prisma.follow.createMany({
      data: [
        { id: this.newId(), followerId, targetType, targetId, source: 'manual', createdAt: at },
      ],
      skipDuplicates: true,
    });
  }

  /** Whether this member follows the target (PP1.6-S15: the Follow button on project pages). */
  async isFollowing(followerId: string, targetType: FollowTargetType, targetId: string) {
    const row = await this.prisma.follow.findUnique({
      where: { followerId_targetType_targetId: { followerId, targetType, targetId } },
      select: { id: true },
    });
    return row !== null;
  }

  async unfollow(followerId: string, targetType: FollowTargetType, targetId: string) {
    const row = await this.prisma.follow.findUnique({
      where: { followerId_targetType_targetId: { followerId, targetType, targetId } },
      select: { id: true, source: true },
    });
    if (!row) return null;
    await this.prisma.follow.deleteMany({ where: { id: row.id } });
    return row.source;
  }

  async optOut(followerId: string, targetId: string) {
    const key = pairKey(followerId, targetId);
    await this.prisma.connection.updateMany({
      where: { pairKey: key, requesterId: followerId },
      data: { requesterFollowOptOut: true },
    });
    await this.prisma.connection.updateMany({
      where: { pairKey: key, addresseeId: followerId },
      data: { addresseeFollowOptOut: true },
    });
  }
}
