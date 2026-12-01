import type { Container } from '../../container.js';
import type { Tx } from '../../shared/application/ports.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import { removeUpdates } from '../content/index.js';
import { moderationHolds } from '../moderation/index.js';
import { deleteFollowsOf } from '../network/index.js';
import { registerEraser } from '../privacy/index.js';

import { registerProjectExport } from './privacy-export.js';

import { ownershipService } from './index.js';

// Projects and teams in account deletion (PP1.12-S02b1; PRF-08; P1.6, P1.7; D-c, D-d, D-525).
// It runs first, while the account and its memberships still exist:
// - Solo projects (nobody else on the team) are deleted at once with their files, follows, updates
//   and everything on them; one under an open moderation case is only marked deleted, and the
//   nightly purge takes it when the case closes.
// - Shared projects pass to the longest-serving admin (P1.7), or, for a draft, the longest-serving
//   member (D-525); a published one without an admin is archived. The new owner is told (S03).
// - The person leaves every other team silently; their requests, invitations and offers go.
// - Their updates in shared projects stay as "Former member", except the ones they chose (D-d).
// - Records kept for others (team history, IP acknowledgements, uploads, picks, decisions) carry
//   the pseudonymous ID instead of the account ID (A-2, A-3).
// The exporter is in privacy-export.ts (S02b2). Outside the projects index to avoid a cycle with
// privacy.

declare module '../../shared/application/events.js' {
  interface DomainEventMap {
    /** A deleted account's shared project has a new owner (the notice comes in S03). */
    ProjectOwnerAccountDeleted: { projectId: string; newOwnerId: string };
  }
}

export const PROJECT_MODELS = [
  'Project',
  'ProjectMedia',
  'ProjectMember',
  'ProjectIpAck',
  'ProjectRevision',
  'ProjectJoinRequest',
  'ProjectInvitation',
  'ProjectOwnershipOffer',
  'EmailInviteAttempt',
  'FeaturedProject',
  'ProjectUpdate',
];

export function registerProjectPrivacy(container: Container): void {
  const { prisma, storage, events } = container;
  registerProjectExport(container);

  /** Projects the person owns, each with whether anyone else is on the team. */
  async function owned(db: Pick<typeof prisma, 'project'>, userId: string) {
    const rows = await db.project.findMany({
      where: { ownerId: userId },
      select: {
        id: true,
        title: true,
        deletedAt: true,
        _count: { select: { members: { where: { userId: { not: userId } } } } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((p) => ({ ...p, solo: p._count.members === 0 || p.deletedAt !== null }));
  }

  async function deleteProject(tx: Tx, projectId: string, userId: string, now: Date) {
    const db = asPrismaTx(tx);
    const project = await db.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { deletedAt: true, media: { select: { storageKey: true } } },
    });
    if (!project.deletedAt) {
      await db.project.update({ where: { id: projectId }, data: { deletedAt: now } });
      // Search, previews and pending join requests follow, as for any deleted project.
      await events.publish(tx, {
        type: 'ProjectDeleted',
        payload: { projectId, actorId: userId, teamIds: [] },
      });
    }
    if (await moderationHolds(container).hasOpenCase('project', projectId)) return;
    const updates = await db.projectUpdate.findMany({ where: { projectId }, select: { id: true } });
    await removeUpdates(
      tx,
      storage,
      updates.map((u) => u.id),
    );
    for (const { storageKey } of project.media) {
      await storage.delete({ bucket: 'private', key: storageKey });
    }
    await deleteFollowsOf(container, 'project', projectId);
    await db.project.deleteMany({ where: { id: projectId } });
  }

  registerEraser('projects', {
    models: PROJECT_MODELS,
    order: 10,
    async plan(userId) {
      const projects = await owned(prisma, userId);
      const solo = projects.filter((p) => p.solo);
      const [memberships, sharedProjectUpdates] = await Promise.all([
        prisma.projectMember.count({ where: { userId, project: { ownerId: { not: userId } } } }),
        prisma.projectUpdate.count({
          where: { authorId: userId, deletedAt: null, project: { ownerId: { not: userId } } },
        }),
      ]);
      return {
        module: 'projects',
        deleted: { soloProjects: solo.length, memberships },
        kept: { sharedProjects: projects.length - solo.length, sharedProjectUpdates },
        soloProjects: solo.filter((p) => !p.deletedAt).map((p) => ({ id: p.id, title: p.title })),
      };
    },
    async erase(tx, userId, { pseudonym, selectedUpdateIds, now }) {
      const db = asPrismaTx(tx);
      const ownership = ownershipService(container);
      for (const project of await owned(db, userId)) {
        if (project.solo) {
          await deleteProject(tx, project.id, userId, now);
          continue;
        }
        const result = await ownership.systemTransferIn(tx, project.id, userId, 'account_deletion');
        if (result === 'transferred') {
          const { ownerId } = await db.project.findUniqueOrThrow({
            where: { id: project.id },
            select: { ownerId: true },
          });
          await events.publish(tx, {
            type: 'ProjectOwnerAccountDeleted',
            payload: { projectId: project.id, newOwnerId: ownerId },
          });
        }
      }
      // The updates the person chose to delete (D-d), only their own.
      const chosen = await db.projectUpdate.findMany({
        where: { id: { in: [...selectedUpdateIds] }, authorId: userId },
        select: { id: true },
      });
      await removeUpdates(
        tx,
        storage,
        chosen.map((u) => u.id),
      );
      await db.projectMember.deleteMany({ where: { userId } });
      await db.projectJoinRequest.deleteMany({ where: { userId } });
      await db.projectInvitation.deleteMany({ where: { inviteeId: userId } });
      await db.projectOwnershipOffer.deleteMany({
        where: { OR: [{ fromUserId: userId }, { toUserId: userId }] },
      });
      await db.emailInviteAttempt.deleteMany({ where: { inviterId: userId } });
      await db.projectRevision.updateMany({
        where: { editorId: userId },
        data: { editorId: pseudonym },
      });
      await db.projectIpAck.updateMany({ where: { userId }, data: { userId: pseudonym } });
      await db.projectMedia.updateMany({
        where: { uploadedBy: userId },
        data: { uploadedBy: pseudonym },
      });
      await db.featuredProject.updateMany({
        where: { pinnedBy: userId },
        data: { pinnedBy: pseudonym },
      });
      await db.projectInvitation.updateMany({
        where: { invitedBy: userId },
        data: { invitedBy: pseudonym },
      });
      await db.projectJoinRequest.updateMany({
        where: { respondedBy: userId },
        data: { respondedBy: pseudonym },
      });
    },
  });
}
