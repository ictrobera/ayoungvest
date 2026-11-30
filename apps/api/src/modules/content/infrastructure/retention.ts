import type { Storage, TransactionRunner } from '../../../shared/application/ports.js';
import { asPrismaTx, type PrismaClient } from '../../../shared/infrastructure/prisma.js';

import { removeThreads } from './update-remover.js';

// Deleted content past retention (PP1.12-S05c; SRS §5.2; P1.8 commitment; D-549): posts, updates and
// comments their owner deleted, or a post author or project team removed, more than
// RETENTION_DELETED_CONTENT_DAYS ago go for good, with everything on them, unless an open
// moderation case holds them. A deleted comment that still has other people's replies stays as the
// empty placeholder (text erased) so the replies stay. A bounded batch per night.

const BATCH = 200;
type Holds = {
  hasOpenCase(targetType: 'post' | 'comment' | 'project_update', id: string): Promise<boolean>;
};

export async function purgeDeletedContent(
  deps: { prisma: PrismaClient; tx: TransactionRunner; storage: Storage; holds: Holds },
  cutoff: Date,
): Promise<{ posts: number; updates: number; comments: number }> {
  const { prisma, tx, storage, holds } = deps;
  const old = { lt: cutoff };
  const free = async (type: 'post' | 'comment' | 'project_update', ids: string[]) => {
    const out: string[] = [];
    for (const id of ids) if (!(await holds.hasOpenCase(type, id))) out.push(id);
    return out;
  };

  const posts = await free(
    'post',
    (
      await prisma.post.findMany({ where: { deletedAt: old }, select: { id: true }, take: BATCH })
    ).map((r) => r.id),
  );
  for (const id of posts) await tx.run((t) => removeThreads(t, storage, 'post', [id]));

  const updates = await free(
    'project_update',
    (
      await prisma.projectUpdate.findMany({
        where: { OR: [{ deletedAt: old }, { removedAt: old }] },
        select: { id: true },
        take: BATCH,
      })
    ).map((r) => r.id),
  );
  for (const id of updates) await tx.run((t) => removeThreads(t, storage, 'project_update', [id]));

  // Replies first, so a top comment knows whether anyone's replies remain; placeholders already
  // emptied are not picked again.
  const candidates = await prisma.comment.findMany({
    where: {
      OR: [{ deletedAt: old }, { removedAt: old }],
      NOT: { body: '', replies: { some: {} } },
    },
    orderBy: [{ parentId: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
    select: { id: true },
    take: BATCH,
  });
  const comments = await free(
    'comment',
    candidates.map((c) => c.id),
  );
  for (const id of comments) {
    await tx.run(async (t) => {
      const db = asPrismaTx(t);
      if ((await db.comment.count({ where: { parentId: id } })) > 0) {
        await db.comment.update({ where: { id }, data: { body: '' } });
        return;
      }
      await db.like.deleteMany({ where: { targetType: 'comment', targetId: id } });
      await db.mention.deleteMany({ where: { sourceType: 'comment', sourceId: id } });
      await db.contentRevision.deleteMany({
        where: { targetType: 'comment', targetId: id, frozenForCaseId: null },
      });
      await db.comment.delete({ where: { id } });
    });
  }
  return { posts: posts.length, updates: updates.length, comments: comments.length };
}
