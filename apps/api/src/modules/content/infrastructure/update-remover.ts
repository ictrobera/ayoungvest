import type { Storage, TransactionRunner, Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';

// Removes project updates for good with everything that hangs on them (PP1.12-S02b1; D-525):
// comments and replies on them, likes on the updates and on those comments, mentions in both, the
// edit history (except versions frozen for an open moderation case, which are evidence) and the
// images. Comments and likes point at updates by type and ID, without a database link, so a
// project purge alone left them behind. Used by the account purge and the nightly project purge.
// A missing image is fine; a failing delete fails the step, which then runs again.

export async function removeUpdates(
  tx: Tx,
  storage: Storage,
  updateIds: readonly string[],
): Promise<void> {
  if (updateIds.length === 0) return;
  const db = asPrismaTx(tx);
  const ids = [...updateIds];
  const comments = await db.comment.findMany({
    where: { targetType: 'project_update', targetId: { in: ids } },
    select: { id: true },
  });
  const commentIds = comments.map((c) => c.id);
  await db.like.deleteMany({
    where: {
      OR: [
        { targetType: 'project_update', targetId: { in: ids } },
        { targetType: 'comment', targetId: { in: commentIds } },
      ],
    },
  });
  await db.mention.deleteMany({
    where: {
      OR: [
        { sourceType: 'project_update', sourceId: { in: ids } },
        { sourceType: 'comment', sourceId: { in: commentIds } },
      ],
    },
  });
  await db.contentRevision.deleteMany({
    where: {
      frozenForCaseId: null,
      OR: [
        { targetType: 'project_update', targetId: { in: ids } },
        { targetType: 'comment', targetId: { in: commentIds } },
      ],
    },
  });
  await db.comment.deleteMany({ where: { id: { in: commentIds } } });
  const media = await db.postMedia.findMany({
    where: { projectUpdateId: { in: ids } },
    select: { storageKey: true },
  });
  for (const { storageKey } of media) await storage.delete({ bucket: 'private', key: storageKey });
  await db.projectUpdate.deleteMany({ where: { id: { in: ids } } });
}

/** All of one project's updates, in their own transaction (the nightly project purge). */
export async function removeProjectUpdates(
  deps: { prisma: PrismaClient; tx: TransactionRunner; storage: Storage },
  projectId: string,
): Promise<void> {
  const rows = await deps.prisma.projectUpdate.findMany({
    where: { projectId },
    select: { id: true },
  });
  await deps.tx.run((tx) =>
    removeUpdates(
      tx,
      deps.storage,
      rows.map((r) => r.id),
    ),
  );
}
