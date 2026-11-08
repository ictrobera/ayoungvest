import type { NotificationActor } from '@ayoungvest/shared';

import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { ActorLookup } from '../application/query-ports.js';

// Names and photos for a page of notifications in one query (PP1.4-S02, PERF-02, D-d). Only
// active accounts with a live profile are returned; anyone else shows as "Someone".

export class PrismaActorLookup implements ActorLookup {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly publicUrl: (key: string) => string,
  ) {}

  async find(ids: readonly string[]): Promise<Map<string, NotificationActor>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.profile.findMany({
      where: { userId: { in: [...ids] }, deletedAt: null, user: { status: 'active' } },
      select: { userId: true, displayName: true, avatarKey: true },
    });
    return new Map(
      rows.map((row) => [
        row.userId,
        {
          id: row.userId,
          displayName: row.displayName,
          avatarUrl: row.avatarKey ? this.publicUrl(row.avatarKey) : null,
        },
      ]),
    );
  }
}
