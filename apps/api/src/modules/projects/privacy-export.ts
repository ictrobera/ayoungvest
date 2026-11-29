import { extname } from 'node:path';

import type { Container } from '../../container.js';
import { displayNames, iso, registerExporter, type ExportPart } from '../privacy/index.js';

// Projects and teams in a person's data export (PP1.12-S02b2; PRF-09; D-g, D-527). Projects they
// own come in full (every section, the team by display name, the files); projects owned by others
// only by title with the person's role and dates. Always: memberships, join requests (their own
// message and the decline note they were shown, never who answered), invitations, ownership
// offers, their edits (section and date), IP acknowledgements and their own updates with images.

type Files = ExportPart['files'];

export function registerProjectExport(container: Container): void {
  const { prisma } = container;

  registerExporter({
    module: 'projects',
    async export(userId) {
      const memberships = await prisma.projectMember.findMany({
        where: { userId },
        orderBy: { joinedAt: 'asc' },
        include: { project: { select: { id: true, title: true, ownerId: true, deletedAt: true } } },
      });
      const ownedIds = memberships
        .filter((m) => m.project.ownerId === userId && !m.project.deletedAt)
        .map((m) => m.projectId);
      const [owned, requests, invitations, offers, revisions, acks, updates] = await Promise.all([
        prisma.project.findMany({
          where: { id: { in: ownedIds } },
          orderBy: { createdAt: 'asc' },
          include: {
            tags: true,
            skills: { include: { skill: true }, orderBy: { position: 'asc' } },
            links: { orderBy: { position: 'asc' } },
            media: { orderBy: { position: 'asc' } },
            members: { orderBy: { joinedAt: 'asc' } },
          },
        }),
        prisma.projectJoinRequest.findMany({
          where: { userId },
          orderBy: { createdAt: 'asc' },
          include: { project: { select: { title: true } } },
        }),
        prisma.projectInvitation.findMany({
          where: { inviteeId: userId },
          orderBy: { createdAt: 'asc' },
          include: { project: { select: { title: true } } },
        }),
        prisma.projectOwnershipOffer.findMany({
          where: { OR: [{ fromUserId: userId }, { toUserId: userId }] },
          orderBy: { createdAt: 'asc' },
          include: { project: { select: { title: true } } },
        }),
        prisma.projectRevision.findMany({
          where: { editorId: userId },
          orderBy: { createdAt: 'asc' },
          include: { project: { select: { title: true } } },
        }),
        prisma.projectIpAck.findMany({
          where: { userId },
          orderBy: { createdAt: 'asc' },
          include: { project: { select: { title: true } } },
        }),
        prisma.projectUpdate.findMany({
          where: { authorId: userId, deletedAt: null },
          orderBy: { createdAt: 'asc' },
          include: {
            project: { select: { title: true } },
            media: { orderBy: { position: 'asc' } },
          },
        }),
      ]);
      const names = await displayNames(prisma, [
        ...owned.flatMap((p) => p.members.map((m) => m.userId)),
        ...offers.flatMap((o) => [o.fromUserId, o.toUserId]),
      ]);
      const files: Files = [];

      const ownedProjects = owned.map((p) => ({
        title: p.title,
        summary: p.summary,
        type: p.type,
        stage: p.stage,
        primarySector: p.primarySector,
        status: p.status,
        visibility: p.visibility,
        problem: p.problem,
        solution: p.solution,
        targetUsers: p.targetUsers,
        evidence: p.evidence,
        countryCode: p.countryCode,
        city: p.city,
        tags: p.tags.map((t) => ({ kind: t.kind, code: t.code })),
        skills: p.skills.map((s) => s.skill.name),
        links: p.links.map((l) => ({ label: l.label, url: l.url })),
        team: p.members.map((m) => ({
          person: m.userId === userId ? 'you' : (names.get(m.userId) ?? null),
          permission: m.permission,
          roleTitle: m.roleTitle,
          joinedAt: iso(m.joinedAt),
        })),
        files: p.media.map((m) => {
          const path = `files/projects/${p.id}/${m.position + 1}-${m.filename}`;
          files.push({ path, bucket: 'private', key: m.storageKey });
          return { path, kind: m.kind, mime: m.mime, sizeBytes: m.sizeBytes };
        }),
        createdAt: iso(p.createdAt),
        publishedAt: iso(p.publishedAt),
      }));
      const membershipRows = memberships.map((m) => ({
        project: m.project.title,
        owner: m.project.ownerId === userId,
        permission: m.permission,
        roleTitle: m.roleTitle,
        contribution: m.contribution,
        hiddenOnProfile: m.hiddenOnProfile,
        joinedAt: iso(m.joinedAt),
      }));
      const updateRows = updates.map((u) => ({
        project: u.project.title,
        body: u.body,
        createdAt: iso(u.createdAt),
        editedAt: iso(u.editedAt),
        images: u.media.map((m) => {
          const path = `files/updates/${u.id}/${m.position + 1}${extname(m.storageKey)}`;
          files.push({ path, bucket: 'private', key: m.storageKey });
          return path;
        }),
      }));

      return {
        json: {
          ownedProjects,
          memberships: membershipRows,
          joinRequests: requests.map((r) => ({
            project: r.project.title,
            roleTitle: r.roleTitle,
            message: r.message,
            status: r.status,
            declineNote: r.declineNote,
            createdAt: iso(r.createdAt),
            respondedAt: iso(r.respondedAt),
          })),
          invitations: invitations.map((i) => ({
            project: i.project.title,
            permission: i.permission,
            roleTitle: i.roleTitle,
            status: i.status,
            createdAt: iso(i.createdAt),
            respondedAt: iso(i.respondedAt),
          })),
          ownershipOffers: offers.map((o) => ({
            project: o.project.title,
            direction: o.fromUserId === userId ? 'offered' : 'received',
            person: names.get(o.fromUserId === userId ? o.toUserId : o.fromUserId) ?? null,
            status: o.status,
            createdAt: iso(o.createdAt),
          })),
          edits: revisions.map((r) => ({
            project: r.project.title,
            section: r.section,
            at: iso(r.createdAt),
          })),
          ipAcknowledgements: acks.map((a) => ({
            project: a.project.title,
            visibility: a.visibility,
            noticeVersion: a.noticeVersion,
            at: iso(a.createdAt),
          })),
          updates: updateRows,
        },
        csv: [
          { name: 'project-memberships', rows: membershipRows },
          {
            name: 'project-updates',
            rows: updateRows.map(({ images, ...row }) => ({ ...row, images: images.length })),
          },
        ],
        files,
      };
    },
  });
}
