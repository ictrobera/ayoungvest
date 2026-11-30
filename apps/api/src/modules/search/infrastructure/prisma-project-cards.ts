import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { ProjectCard, ProjectCards } from '../application/project-search.service.js';

// What a project search result is built from (PP1.9-S06). The service decides what each reader
// gets: visitors only the summary fields; members also the owner, the follower count and a
// snippet from problem, solution or target users. Evidence and team names are never read here.

export class PrismaProjectCards implements ProjectCards {
  constructor(private readonly prisma: PrismaClient) {}

  async cards(ids: readonly string[]): Promise<ProjectCard[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.project.findMany({
      where: { id: { in: [...ids] } },
      select: {
        id: true,
        title: true,
        summary: true,
        type: true,
        stage: true,
        primarySector: true,
        countryCode: true,
        city: true,
        publishedAt: true,
        status: true,
        followersCount: true,
        problem: true,
        solution: true,
        targetUsers: true,
        tags: { select: { kind: true, code: true } },
        owner: { select: { id: true, profile: { select: { displayName: true } } } },
      },
    });
    return rows.map((r) => {
      const tags = (kind: string) => r.tags.filter((t) => t.kind === kind).map((t) => t.code);
      return {
        summary: {
          id: r.id,
          title: r.title,
          summary: r.summary,
          type: r.type,
          stage: r.stage,
          primarySector: r.primarySector,
          extraSectors: tags('sector'),
          countryCode: r.countryCode,
          city: r.city,
          supportNeeded: tags('support_needed'),
          publishedAt: r.publishedAt?.toISOString() ?? null,
          archived: r.status === 'archived',
        },
        owner: {
          id: r.owner.id,
          displayName: r.owner.profile?.displayName ?? '',
          former: !r.owner.profile,
        },
        followersCount: r.followersCount,
        hidden: { problem: r.problem, solution: r.solution, targetUsers: r.targetUsers },
      };
    });
  }
}
