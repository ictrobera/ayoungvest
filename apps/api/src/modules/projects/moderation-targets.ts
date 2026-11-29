import type { Container } from '../../container.js';
import type { Tx } from '../../shared/application/ports.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import {
  canOpen,
  hiddenReason,
  registerAccountContent,
  registerModerationTarget,
  type ModerationTarget,
} from '../moderation/index.js';

import { joinRequestService, projectService } from './index.js';

// Projects, join-request messages and decline notes as moderation targets (PP1.11-S02a; TRS-01,
// D-455 to D-457). Outside the projects index to avoid a cycle. A note can be reported only by its
// recipient, while they can see it (D-456): a join-request message by the project's deciders while
// the request is listed for them; a decline note by the person who asked, during their cooldown.
// Their moderation status since S02c.

const noUrl = () => '';

export function registerProjectModerationTargets(container: Container): void {
  const { prisma } = container;
  const findRequest = (id: string) =>
    prisma.projectJoinRequest.findFirst({ where: { id, project: { deletedAt: null } } });

  const project: ModerationTarget = {
    link: async (id) => `/projects/${id}`,
    async facts(id) {
      const row = await prisma.project.findFirst({ where: { id, deletedAt: null } });
      return row && { ownerId: row.ownerId, status: row.moderationStatus };
    },
    async canReport(viewer, id) {
      let removed = false;
      const opened = await canOpen(async () => {
        removed = (await projectService(container).get(viewer, id)).view === 'removed';
      });
      return opened && !removed; // the team's placeholder is not the project (D-465)
    },
    async snapshot(id) {
      const row = await prisma.project.findFirst({
        where: { id, deletedAt: null },
        include: {
          links: { orderBy: { position: 'asc' } },
          media: { where: { kind: 'image' }, orderBy: { position: 'asc' } },
        },
      });
      if (!row) return null;
      const parts = [row.summary, row.problem, row.solution, row.targetUsers, row.evidence];
      return {
        title: row.title,
        text: parts.filter(Boolean).join('\n\n'),
        links: row.links.map((l) => l.url),
        images: row.media.map((m) => ({ bucket: 'private' as const, key: m.storageKey })),
      };
    },
    async setStatus(tx: Tx, id, change) {
      await asPrismaTx(tx).project.update({
        where: { id },
        data: {
          moderationStatus: change.status,
          hiddenBy: change.status === 'visible' ? null : change.hiddenBy,
        },
      });
      // Search and previews refresh on the usual event (S02c).
      await container.events.publish(tx, {
        type: 'ProjectUpdated',
        payload: { projectId: id, sections: [] },
      });
    },
  };

  const message: ModerationTarget = {
    async facts(id) {
      const row = await findRequest(id);
      return row?.message ? { ownerId: row.userId, status: row.messageStatus } : null;
    },
    async canReport(viewer, id) {
      const row = await findRequest(id);
      if (!row?.message) return false;
      const service = joinRequestService(container);
      let listed = false;
      const opened = await canOpen(async () => {
        for (const kind of ['pending', 'history'] as const) {
          const rows = await service.list(viewer, row.projectId, kind, noUrl);
          if (rows.some((r) => r.id === id)) listed = true;
        }
      });
      return opened && listed;
    },
    async snapshot(id) {
      const row = await findRequest(id);
      return row?.message
        ? { title: row.roleTitle, text: row.message, links: [], images: [] }
        : null;
    },
    async setStatus(tx: Tx, id, change) {
      await asPrismaTx(tx).projectJoinRequest.update({
        where: { id },
        data: { messageStatus: change.status },
      });
    },
  };

  const declineNote: ModerationTarget = {
    async facts(id) {
      const row = await findRequest(id);
      return row?.declineNote && row.respondedBy
        ? { ownerId: row.respondedBy, status: row.declineNoteStatus }
        : null;
    },
    async canReport(viewer, id) {
      const row = await findRequest(id);
      if (!row?.declineNote || row.userId !== viewer.userId || row.status !== 'declined') {
        return false;
      }
      let shown = false;
      const opened = await canOpen(async () => {
        const status = await joinRequestService(container).status(viewer, row.projectId);
        shown = status.declineNote === row.declineNote;
      });
      return opened && shown;
    },
    async snapshot(id) {
      const row = await findRequest(id);
      return row?.declineNote
        ? { title: null, text: row.declineNote, links: [], images: [] }
        : null;
    },
    async setStatus(tx: Tx, id, change) {
      await asPrismaTx(tx).projectJoinRequest.update({
        where: { id },
        data: { declineNoteStatus: change.status },
      });
    },
  };

  registerModerationTarget('project', project);
  registerModerationTarget('join_request_message', message);
  registerModerationTarget('join_request_decline_note', declineNote);

  // A ban hides the projects the person owns alone (S05a, D-485); shared projects stay, the
  // person showing as "A member" (A-8). Search and previews follow.
  const changed = (tx: Tx, ids: string[]) =>
    Promise.all(
      ids.map((projectId) =>
        container.events.publish(tx, {
          type: 'ProjectUpdated',
          payload: { projectId, sections: [] },
        }),
      ),
    );
  registerAccountContent('projects', {
    async hide(tx, userId, kind) {
      if (kind === 'suspend') return; // a ban or a deletion (PP1.12-S03a)
      const db = asPrismaTx(tx);
      const alone = await db.project.findMany({
        where: {
          ownerId: userId,
          deletedAt: null,
          moderationStatus: 'visible',
          members: { none: { userId: { not: userId } } },
        },
        select: { id: true },
      });
      const ids = alone.map((p) => p.id);
      await db.project.updateMany({
        where: { id: { in: ids } },
        data: { moderationStatus: 'hidden' as const, hiddenBy: hiddenReason(kind) },
      });
      await changed(tx, ids);
      // Their pending join requests and invitations end silently (S05b, D-487).
      const now = container.clock.now();
      await db.projectJoinRequest.updateMany({
        where: { userId, status: 'pending' },
        data: { status: 'withdrawn', respondedAt: now, activeKey: null },
      });
      await db.projectInvitation.updateMany({
        where: { status: 'pending', OR: [{ inviteeId: userId }, { invitedBy: userId }] },
        data: { status: 'revoked' },
      });
    },
    async restore(tx, userId, reason) {
      const db = asPrismaTx(tx);
      const rows = await db.project.findMany({
        where: { ownerId: userId, hiddenBy: reason },
        select: { id: true },
      });
      const ids = rows.map((p) => p.id);
      await db.project.updateMany({
        where: { id: { in: ids } },
        data: { moderationStatus: 'visible' as const, hiddenBy: null },
      });
      await changed(tx, ids);
    },
  });
}
