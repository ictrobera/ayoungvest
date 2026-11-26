import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  IpBlockRow,
  RestrictionRow,
  SearchBlockRepository,
} from '../application/search-blocks.service.js';

// IP blocks (search scope only, A-1) and account search restrictions (PP1.11-S05c).

const shown = { until: true, reason: true, createdAt: true } as const;

export class PrismaSearchBlocks implements SearchBlockRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async setIpBlock(tx: Tx, row: IpBlockRow & { createdBy: string }) {
    const data = {
      until: row.until,
      reason: row.reason,
      createdBy: row.createdBy,
      createdAt: row.createdAt,
    };
    await asPrismaTx(tx).ipBlock.upsert({
      where: { ipHash_scope: { ipHash: row.ipHash, scope: 'search' } },
      create: { ipHash: row.ipHash, scope: 'search', ...data },
      update: data,
    });
  }

  async liftIpBlock(tx: Tx, ipHash: string) {
    const { count } = await asPrismaTx(tx).ipBlock.deleteMany({
      where: { ipHash, scope: 'search' },
    });
    return count > 0;
  }

  async setRestriction(tx: Tx, row: RestrictionRow & { createdBy: string }) {
    const { userId, ...data } = row;
    await asPrismaTx(tx).userSearchRestriction.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
  }

  async liftRestriction(tx: Tx, userId: string) {
    const { count } = await asPrismaTx(tx).userSearchRestriction.deleteMany({ where: { userId } });
    return count > 0;
  }

  async userExists(userId: string) {
    return (await this.prisma.user.count({ where: { id: userId } })) > 0;
  }

  async active(now: Date) {
    const [ipBlocks, restrictions] = await Promise.all([
      this.prisma.ipBlock.findMany({
        where: { scope: 'search', until: { gt: now } },
        orderBy: { until: 'asc' },
        select: { ipHash: true, ...shown },
      }),
      this.prisma.userSearchRestriction.findMany({
        where: { until: { gt: now } },
        orderBy: { until: 'asc' },
        select: { userId: true, ...shown },
      }),
    ]);
    return { ipBlocks, restrictions };
  }

  async isBlocked(userId: string | null, ipHash: string, now: Date) {
    const [ip, user] = await Promise.all([
      this.prisma.ipBlock.count({ where: { ipHash, scope: 'search', until: { gt: now } } }),
      userId
        ? this.prisma.userSearchRestriction.count({ where: { userId, until: { gt: now } } })
        : 0,
    ]);
    return ip + user > 0;
  }
}
