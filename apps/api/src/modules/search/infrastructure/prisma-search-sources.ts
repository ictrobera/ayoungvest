import { countryName } from '@ayoungvest/shared';

import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { ProfileFacts, ProjectFacts } from '../application/documents.js';
import type { EntityType, SearchSources } from '../application/search-indexer.js';

// What the indexer reads (PP1.9-S01): the facts that decide whether a profile or project is
// searchable, and the text it may be found by. Country names in English (the index language).

export class PrismaSearchSources implements SearchSources {
  constructor(private readonly prisma: PrismaClient) {}

  async profile(userId: string): Promise<ProfileFacts | null> {
    const p = await this.prisma.profile.findUnique({
      where: { userId },
      include: {
        user: { select: { status: true, emailVerifiedAt: true } },
        tags: { select: { kind: true, code: true } },
        skills: { select: { skill: { select: { name: true } } } },
      },
    });
    if (!p) return null;
    const [restricted, preference] = await Promise.all([
      this.prisma.userProcessingRestriction.count({ where: { userId } }),
      this.prisma.userPreference.findUnique({ where: { userId }, select: { settings: true } }),
    ]);
    const settings = (preference?.settings ?? {}) as Record<string, unknown>;
    return {
      userId: p.userId,
      hiddenFromSearch: restricted > 0 || settings.showInPeopleSearch === false,
      accountActive: p.user.status === 'active',
      emailVerified: p.user.emailVerifiedAt !== null,
      deleted: p.deletedAt !== null,
      moderationVisible: p.moderationStatus === 'visible',
      visibility: p.visibility,
      displayName: p.displayName,
      headline: p.headline,
      city: p.city,
      countryName: p.countryCode ? countryName(p.countryCode) : null,
      skills: p.skills.map((s) => s.skill.name),
      tags: p.tags,
    };
  }

  async project(projectId: string): Promise<ProjectFacts | null> {
    const p = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: { tags: { select: { kind: true, code: true } } },
    });
    if (!p) return null;
    const tags = (kind: string) => p.tags.filter((t) => t.kind === kind).map((t) => t.code);
    return {
      projectId: p.id,
      status: p.status,
      visibility: p.visibility,
      deleted: p.deletedAt !== null,
      moderationVisible: p.moderationStatus === 'visible',
      title: p.title,
      summary: p.summary,
      stage: p.stage,
      primarySector: p.primarySector,
      sectors: tags('sector'),
      supportNeeded: tags('support_needed'),
      city: p.city,
      countryName: p.countryCode ? countryName(p.countryCode) : null,
      problem: p.problem,
      solution: p.solution,
      targetUsers: p.targetUsers,
      publishedAt: p.publishedAt,
      lastActivityAt: p.lastActivityAt,
      followersCount: p.followersCount,
    };
  }

  async ids(entityType: EntityType, after: string | null, limit: number): Promise<string[]> {
    if (entityType === 'profile') {
      const rows = await this.prisma.profile.findMany({
        where: after ? { userId: { gt: after } } : {},
        orderBy: { userId: 'asc' },
        take: limit,
        select: { userId: true },
      });
      return rows.map((r) => r.userId);
    }
    const rows = await this.prisma.project.findMany({
      where: after ? { id: { gt: after } } : {},
      orderBy: { id: 'asc' },
      take: limit,
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }
}
