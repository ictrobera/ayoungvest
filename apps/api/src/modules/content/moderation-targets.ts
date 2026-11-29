import type { Container } from '../../container.js';
import type { Tx } from '../../shared/application/ports.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import {
  canOpen,
  hiddenReason,
  registerAccountContent,
  registerModerationTarget,
  type ModerationTarget,
  type StatusChange,
} from '../moderation/index.js';
import type { HiddenReason } from '../moderation/index.js';

import { commentService, postService, projectUpdateService, revisionService } from './index.js';

// Posts, comments and project updates as moderation targets (PP1.11-S02a; TRS-01, TRS-04, NET-14;
// D-457). Outside the content index to avoid a cycle. Deleted items count as missing; a comment a
// post's author or the team removed (P1.8) is missing too.

const live = { deletedAt: null } as const;
const images = (media: { storageKey: string }[]) =>
  media.map((m) => ({ bucket: 'private' as const, key: m.storageKey }));
const statusData = (change: StatusChange) => ({
  moderationStatus: change.status,
  hiddenBy: change.status === 'visible' ? null : change.hiddenBy,
});

export function registerContentModerationTargets(container: Container): void {
  const { prisma } = container;
  // The P1.8 version freeze (kept while the case is open, then under P1.12 rules, D-457).
  const freeze = async (
    tx: Tx,
    type: 'post' | 'comment' | 'project_update',
    id: string,
    caseId: string,
  ) => {
    await revisionService(container).freeze(tx, type, id, caseId);
  };

  const post: ModerationTarget = {
    async facts(id) {
      const row = await prisma.post.findFirst({ where: { id, ...live } });
      return row && { ownerId: row.authorId, status: row.moderationStatus };
    },
    canReport: (viewer, id) => canOpen(() => postService(container).get(viewer, id)),
    async snapshot(id) {
      const row = await prisma.post.findFirst({
        where: { id, ...live },
        include: {
          links: { orderBy: { position: 'asc' } },
          media: { orderBy: { position: 'asc' } },
        },
      });
      return (
        row && {
          title: null,
          text: row.body,
          links: row.links.map((l) => l.url),
          images: images(row.media),
        }
      );
    },
    async setStatus(tx: Tx, id, change) {
      await asPrismaTx(tx).post.update({ where: { id }, data: statusData(change) });
    },
    freeze: (tx, id, caseId) => freeze(tx, 'post', id, caseId),
    link: async (id) => `/posts/${id}`,
  };

  const comment: ModerationTarget = {
    async facts(id) {
      const row = await prisma.comment.findFirst({ where: { id, ...live, removedAt: null } });
      return row && { ownerId: row.authorId, status: row.moderationStatus };
    },
    canReport: (viewer, id) => canOpen(() => commentService(container).visible(viewer, id)),
    async snapshot(id) {
      const row = await prisma.comment.findFirst({ where: { id, ...live, removedAt: null } });
      return row && { title: null, text: row.body, links: [], images: [] };
    },
    async setStatus(tx: Tx, id, change) {
      await asPrismaTx(tx).comment.update({ where: { id }, data: statusData(change) });
    },
    freeze: (tx, id, caseId) => freeze(tx, 'comment', id, caseId),
    async link(id) {
      const row = await prisma.comment.findUnique({ where: { id } });
      if (!row) return null;
      if (row.targetType === 'post') return `/posts/${row.targetId}`;
      const update = await prisma.projectUpdate.findUnique({ where: { id: row.targetId } });
      return update ? `/projects/${update.projectId}` : null;
    },
  };

  const update: ModerationTarget = {
    async facts(id) {
      const row = await prisma.projectUpdate.findFirst({ where: { id, ...live, removedAt: null } });
      return row && { ownerId: row.authorId, status: row.moderationStatus };
    },
    canReport: (viewer, id) => canOpen(() => projectUpdateService(container).get(viewer, id)),
    async snapshot(id) {
      const row = await prisma.projectUpdate.findFirst({
        where: { id, ...live, removedAt: null },
        include: { media: { orderBy: { position: 'asc' } } },
      });
      return row && { title: null, text: row.body, links: [], images: images(row.media) };
    },
    async setStatus(tx: Tx, id, change) {
      await asPrismaTx(tx).projectUpdate.update({ where: { id }, data: statusData(change) });
    },
    freeze: (tx, id, caseId) => freeze(tx, 'project_update', id, caseId),
    async link(id) {
      const row = await prisma.projectUpdate.findUnique({ where: { id } });
      return row ? `/projects/${row.projectId}` : null;
    },
  };

  registerModerationTarget('post', post);
  registerModerationTarget('comment', comment);
  registerModerationTarget('project_update', update);

  // A suspension, ban or pending deletion hides the person's posts, comments and updates (S05a,
  // D-485; PP1.12-S03a); lifting it shows only what it hid (A-7).
  const setAll = async (
    tx: Tx,
    where: Record<string, unknown>,
    data: { moderationStatus: 'visible' | 'hidden'; hiddenBy: HiddenReason | null },
  ) => {
    const db = asPrismaTx(tx);
    await db.post.updateMany({ where, data });
    await db.comment.updateMany({ where, data });
    await db.projectUpdate.updateMany({ where, data });
  };
  registerAccountContent('content', {
    hide: (tx, userId, kind) =>
      setAll(
        tx,
        { authorId: userId, moderationStatus: 'visible' },
        { moderationStatus: 'hidden' as const, hiddenBy: hiddenReason(kind) },
      ),
    restore: (tx, userId, reason) =>
      setAll(
        tx,
        { authorId: userId, hiddenBy: reason },
        { moderationStatus: 'visible' as const, hiddenBy: null },
      ),
  });
}
