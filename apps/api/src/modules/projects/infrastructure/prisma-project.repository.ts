import { PROJECT_SECTIONS, type ProjectStatus } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type {
  MyProject,
  NewProject,
  ProjectRecord,
  ProjectRepository,
} from '../application/ports.js';
import type { Permission } from '../domain/project.policy.js';

// Projects in Prisma (PP1.6-S03). A new project is a private draft with its owner on the team,
// every section at version 0, and a first revision.

const INCLUDE = {
  owner: { select: { profile: { select: { displayName: true } } } },
  tags: { select: { kind: true, code: true } },
  skills: { select: { skill: { select: { name: true } } }, orderBy: { position: 'asc' as const } },
  links: { select: { label: true, url: true }, orderBy: { position: 'asc' as const } },
} as const;

type Row = NonNullable<Awaited<ReturnType<PrismaClient['project']['findUnique']>>> & {
  owner: { profile: { displayName: string } | null };
  tags: { kind: string; code: string }[];
  skills: { skill: { name: string } }[];
  links: { label: string; url: string }[];
};

const toRecord = (r: Row): ProjectRecord => {
  const tags = (kind: string) => r.tags.filter((t) => t.kind === kind).map((t) => t.code);
  return {
    id: r.id,
    ownerId: r.ownerId,
    ownerName: r.owner.profile?.displayName ?? '',
    title: r.title,
    summary: r.summary,
    type: r.type,
    stage: r.stage,
    primarySector: r.primarySector,
    extraSectors: tags('sector'),
    status: r.status,
    visibility: r.visibility,
    problem: r.problem,
    solution: r.solution,
    targetUsers: r.targetUsers,
    evidence: r.evidence,
    countryCode: r.countryCode,
    city: r.city,
    supportNeeded: tags('support_needed'),
    impactTags: tags('impact'),
    skills: r.skills.map((s) => s.skill.name),
    links: r.links,
    publishedAt: r.publishedAt,
    deletedAt: r.deletedAt,
    moderationStatus: r.moderationStatus,
    sectionVersions: (r.sectionVersions ?? {}) as ProjectRecord['sectionVersions'],
  };
};

export class PrismaProjectRepository implements ProjectRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(tx: Tx, p: NewProject): Promise<void> {
    await asPrismaTx(tx).project.create({
      data: {
        id: p.id,
        ownerId: p.ownerId,
        title: p.title,
        summary: p.summary,
        type: p.type,
        stage: p.stage,
        primarySector: p.primarySector,
        lastActivityAt: p.at,
        createdAt: p.at,
        sectionVersions: Object.fromEntries(PROJECT_SECTIONS.map((s) => [s, 0])),
        members: { create: { userId: p.ownerId, permission: 'owner', joinedAt: p.at } },
        revisions: {
          create: {
            id: p.revisionId,
            editorId: p.ownerId,
            section: 'create',
            changedFields: {
              title: p.title,
              summary: p.summary,
              type: p.type,
              stage: p.stage,
              primarySector: p.primarySector,
            },
            createdAt: p.at,
          },
        },
      },
    });
  }

  async find(id: string): Promise<ProjectRecord | null> {
    const row = await this.prisma.project.findUnique({ where: { id }, include: INCLUDE });
    return row ? toRecord(row as Row) : null;
  }

  async facts(ids: readonly string[]): Promise<ProjectRecord[]> {
    const rows = await this.prisma.project.findMany({
      where: { id: { in: [...ids] } },
      include: INCLUDE,
    });
    return rows.map((r) => toRecord(r as Row));
  }

  async memberships(userId: string, projectIds: readonly string[]) {
    const rows = await this.prisma.projectMember.findMany({
      where: { userId, projectId: { in: [...projectIds] } },
      select: { projectId: true, permission: true },
    });
    return new Map(rows.map((r) => [r.projectId, r.permission as Permission]));
  }

  async listMine(userId: string, status?: ProjectStatus): Promise<MyProject[]> {
    return this.prisma.project.findMany({
      where: { members: { some: { userId } }, ...(status ? { status } : {}) },
      orderBy: [{ lastActivityAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        title: true,
        status: true,
        visibility: true,
        updatedAt: true,
        deletedAt: true,
      },
      take: 100,
    });
  }
}
