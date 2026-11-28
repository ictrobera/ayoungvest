import { PROJECT_SECTIONS, type ProjectSection, type ProjectStatus } from '@ayoungvest/shared';

import type { Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';
import { normalizeSkillName } from '../../profiles/index.js';
import type {
  MediaRecord,
  MyProject,
  TeamMembership,
  NewProject,
  ProjectRecord,
  ProjectRepository,
} from '../application/ports.js';
import type { Permission } from '../domain/project.policy.js';

// Projects in Prisma (PP1.6-S03, S04). A new project is a private draft with its owner on the
// team, every section at version 0, and a first revision. Saving a section replaces its lists
// (tags, skills, links) and writes the versions map whole, under the row lock (A-3).

const INCLUDE = {
  owner: { select: { profile: { select: { displayName: true } } } },
  tags: { select: { kind: true, code: true } },
  skills: { select: { skill: { select: { name: true } } }, orderBy: { position: 'asc' as const } },
  links: { select: { label: true, url: true }, orderBy: { position: 'asc' as const } },
  media: { orderBy: { position: 'asc' as const } },
} as const;

type Row = NonNullable<Awaited<ReturnType<PrismaClient['project']['findUnique']>>> & {
  owner: { profile: { displayName: string } | null };
  tags: { kind: string; code: string }[];
  skills: { skill: { name: string } }[];
  links: { label: string; url: string }[];
  media: MediaRecord[];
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
    coverMediaId: r.coverMediaId,
    acceptingJoinRequests: r.acceptingJoinRequests,
    teamCapOverride: r.teamCapOverride,
    featureOptOut: r.featureOptOut,
    media: r.media.map((m) => ({
      id: m.id,
      kind: m.kind,
      storageKey: m.storageKey,
      filename: m.filename,
      mime: m.mime,
      sizeBytes: m.sizeBytes,
      width: m.width,
      height: m.height,
      position: m.position,
    })),
  };
};

export class PrismaProjectRepository implements ProjectRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly newId: () => string,
  ) {}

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

  /**
   * A project moderators removed counts as missing for every page and action (D-465), unless
   * `includeRemoved` (its placeholder and the owner's delete).
   */
  async find(id: string, includeRemoved = false): Promise<ProjectRecord | null> {
    const row = await this.prisma.project.findUnique({ where: { id }, include: INCLUDE });
    return row && (includeRemoved || row.moderationStatus !== 'removed')
      ? toRecord(row as Row)
      : null;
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

  async openInvitations(userId: string, projectIds: readonly string[], since: Date) {
    const rows = await this.prisma.projectInvitation.findMany({
      where: {
        inviteeId: userId,
        projectId: { in: [...projectIds] },
        status: 'pending',
        createdAt: { gt: since },
      },
      select: { projectId: true },
    });
    return new Set(rows.map((r) => r.projectId));
  }

  async members(projectId: string) {
    const rows = await this.prisma.projectMember.findMany({
      where: { projectId },
      orderBy: [{ joinedAt: 'asc' }, { userId: 'asc' }],
      select: { userId: true, permission: true },
    });
    return rows.map((r) => ({ userId: r.userId, permission: r.permission as Permission }));
  }

  async teamOf(userId: string): Promise<TeamMembership[]> {
    const rows = await this.prisma.projectMember.findMany({
      where: { userId, project: { deletedAt: null } },
      orderBy: [{ joinedAt: 'desc' }, { projectId: 'desc' }],
      select: {
        projectId: true,
        permission: true,
        roleTitle: true,
        contribution: true,
        hiddenOnProfile: true,
        joinedAt: true,
      },
    });
    return rows.map((r) => ({ ...r, permission: r.permission as Permission }));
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

  // Section saves (PP1.6-S04).

  async lockAndRead(tx: Tx, id: string, includeRemoved = false): Promise<ProjectRecord | null> {
    const db = asPrismaTx(tx);
    // An update takes the row lock in PostgreSQL and InnoDB alike (no raw SQL); then read.
    const { count } = await db.project.updateMany({
      where: { id },
      data: { followersCount: { increment: 0 } },
    });
    if (count === 0) return null;
    const row = await db.project.findUnique({ where: { id }, include: INCLUDE });
    return row && (includeRemoved || row.moderationStatus !== 'removed')
      ? toRecord(row as Row)
      : null;
  }

  async saveSection(
    tx: Tx,
    id: string,
    _section: ProjectSection,
    values: Record<string, unknown>,
    versions: Record<string, number>,
    at: Date,
  ): Promise<void> {
    const db = asPrismaTx(tx);
    const { extraSectors, supportNeeded, impactTags, skills, links, ...columns } = values as {
      extraSectors?: string[];
      supportNeeded?: string[];
      impactTags?: string[];
      skills?: string[];
      links?: { label: string; url: string }[];
    } & Record<string, unknown>;
    await db.project.update({
      where: { id },
      data: { ...columns, sectionVersions: versions, lastActivityAt: at },
    });
    const replaceTags = async (kind: 'sector' | 'support_needed' | 'impact', codes?: string[]) => {
      if (!codes) return;
      await db.projectTag.deleteMany({ where: { projectId: id, kind } });
      await db.projectTag.createMany({
        data: codes.map((code) => ({ projectId: id, kind, code })),
      });
    };
    await replaceTags('sector', extraSectors);
    await replaceTags('support_needed', supportNeeded);
    await replaceTags('impact', impactTags);
    if (skills) {
      const ids: string[] = [];
      for (const name of skills) {
        const normalized = normalizeSkillName(name);
        const skill = await db.skill.upsert({
          where: { nameNormalized: normalized },
          create: { id: this.newId(), name, nameNormalized: normalized },
          update: {},
          select: { id: true },
        });
        if (!ids.includes(skill.id)) ids.push(skill.id);
      }
      await db.projectSkill.deleteMany({ where: { projectId: id } });
      await db.projectSkill.createMany({
        data: ids.map((skillId, position) => ({ projectId: id, skillId, position })),
      });
    }
    if (links) {
      await db.projectLink.deleteMany({ where: { projectId: id } });
      await db.projectLink.createMany({
        data: links.map((l, position) => ({ id: this.newId(), projectId: id, ...l, position })),
      });
    }
  }

  async lastRevisionAt(tx: Tx, id: string, editorId: string, section: ProjectSection) {
    const row = await asPrismaTx(tx).projectRevision.findFirst({
      where: { projectId: id, editorId, section },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    return row?.createdAt ?? null;
  }

  async appendRevision(
    tx: Tx,
    r: Parameters<ProjectRepository['appendRevision']>[1],
  ): Promise<void> {
    await asPrismaTx(tx).projectRevision.create({
      data: {
        id: r.id,
        projectId: r.projectId,
        editorId: r.editorId,
        section: r.section,
        changedFields: r.changedFields as object,
        createdAt: r.at,
      },
    });
  }

  // Publishing (PP1.6-S05).

  ipAcks(tx: Tx, id: string) {
    return asPrismaTx(tx).projectIpAck.findMany({
      where: { projectId: id },
      select: { visibility: true, noticeVersion: true },
    });
  }

  async addIpAck(tx: Tx, a: Parameters<ProjectRepository['addIpAck']>[1]): Promise<void> {
    await asPrismaTx(tx).projectIpAck.create({
      data: {
        id: a.id,
        projectId: a.projectId,
        userId: a.userId,
        visibility: a.visibility,
        noticeVersion: a.noticeVersion,
        createdAt: a.at,
      },
    });
  }

  async setPublishState(
    tx: Tx,
    id: string,
    state: Parameters<ProjectRepository['setPublishState']>[2],
    at: Date,
  ): Promise<void> {
    await asPrismaTx(tx).project.update({ where: { id }, data: { ...state, lastActivityAt: at } });
  }

  // Archive, delete, restore and purge (PP1.6-S06).

  async setTeamCap(tx: Tx, id: string, cap: number | null): Promise<void> {
    await asPrismaTx(tx).project.update({ where: { id }, data: { teamCapOverride: cap } });
  }

  async setDeleted(tx: Tx, id: string, deletedAt: Date | null): Promise<void> {
    await asPrismaTx(tx).project.update({ where: { id }, data: { deletedAt } });
  }

  async teamIds(tx: Tx, id: string): Promise<string[]> {
    const rows = await asPrismaTx(tx).projectMember.findMany({
      where: { projectId: id },
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
  }

  async purgeCandidates(before: Date, limit: number) {
    const rows = await this.prisma.project.findMany({
      where: { deletedAt: { lt: before } },
      orderBy: { deletedAt: 'asc' },
      take: limit,
      select: { id: true, media: { select: { storageKey: true } } },
    });
    return rows.map((r) => ({ id: r.id, mediaKeys: r.media.map((m) => m.storageKey) }));
  }

  async purge(id: string): Promise<void> {
    await this.prisma.project.deleteMany({ where: { id } });
  }

  async addMedia(tx: Tx, m: MediaRecord & { projectId: string; uploadedBy: string; at: Date }) {
    const { at, ...data } = m;
    await asPrismaTx(tx).projectMedia.create({ data: { ...data, createdAt: at } });
  }

  async deleteMedia(tx: Tx, mediaId: string): Promise<void> {
    await asPrismaTx(tx).projectMedia.deleteMany({ where: { id: mediaId } });
  }

  async orderMedia(tx: Tx, mediaIds: readonly string[]): Promise<void> {
    const t = asPrismaTx(tx);
    for (const [position, id] of mediaIds.entries()) {
      await t.projectMedia.update({ where: { id }, data: { position } });
    }
  }

  async setCover(tx: Tx, id: string, mediaId: string | null): Promise<void> {
    await asPrismaTx(tx).project.update({ where: { id }, data: { coverMediaId: mediaId } });
  }
}
