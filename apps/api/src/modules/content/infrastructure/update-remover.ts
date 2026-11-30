import type { Storage, TransactionRunner, Tx } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';

// Removes posts or project updates for good with everything that hangs on them (PP1.12-S02b1,
// S02c1; D-525, D-529): comments and replies on them, likes on them and on those comments,
// mentions in both, the edit history (except versions frozen for an open moderation case, which
// are evidence) and the images. Comments and likes point at them by type and ID, without a
// database link, so deleting the rows alone left them behind. Used by the account purge and the
// nightly project purge. A missing image is fine; a failing delete fails the step, which then
// runs again.

type Kind = 'post' | 'project_update';

export async function removeThreads(
  tx: Tx,
  storage: Storage,
  kind: Kind,
  targetIds: readonly string[],
): Promise<void> {
  if (targetIds.length === 0) return;
  const db = asPrismaTx(tx);
  const ids = [...targetIds];
  const comments = await db.comment.findMany({
    where: { targetType: kind, targetId: { in: ids } },
    select: { id: true },
  });
  const commentIds = comments.map((c) => c.id);
  const on = (forKind: { targetType: Kind; targetId: { in: string[] } }) => [
    forKind,
    { targetType: 'comment' as const, targetId: { in: commentIds } },
  ];
  await db.like.deleteMany({ where: { OR: on({ targetType: kind, targetId: { in: ids } }) } });
  await db.mention.deleteMany({
    where: {
      OR: [
        { sourceType: kind, sourceId: { in: ids } },
        { sourceType: 'comment', sourceId: { in: commentIds } },
      ],
    },
  });
  await db.contentRevision.deleteMany({
    where: { frozenForCaseId: null, OR: on({ targetType: kind, targetId: { in: ids } }) },
  });
  await db.comment.deleteMany({ where: { id: { in: commentIds } } });
  const media = await db.postMedia.findMany({
    where: kind === 'post' ? { postId: { in: ids } } : { projectUpdateId: { in: ids } },
    select: { storageKey: true },
  });
  for (const { storageKey } of media) await storage.delete({ bucket: 'private', key: storageKey });
  if (kind === 'post') await db.post.deleteMany({ where: { id: { in: ids } } });
  else await db.projectUpdate.deleteMany({ where: { id: { in: ids } } });
}

/** Project updates with everything on them (S02b1). */
export const removeUpdates = (tx: Tx, storage: Storage, updateIds: readonly string[]) =>
  removeThreads(tx, storage, 'project_update', updateIds);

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
