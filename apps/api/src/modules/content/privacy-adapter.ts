import { extname } from 'node:path';

import { forgetMention } from '@ayoungvest/shared';

import type { Container } from '../../container.js';
import type { Tx } from '../../shared/application/ports.js';
import { asPrismaTx } from '../../shared/infrastructure/prisma.js';
import { iso, registerEraser, registerExporter } from '../privacy/index.js';

import { removeThreads } from './infrastructure/update-remover.js';

// Content in account deletion and export (PP1.12-S02c1; PRF-08, PRF-09; D-d, D-e, D-529). It runs
// after projects (their updates are settled there):
// - Posts go with the threads under them; comments go, except one with other people's replies,
//   which stays as the "This comment was deleted." placeholder with its text erased; likes go.
//   Counters follow, as when someone deletes their own comment; versions frozen for an open case
//   stay (evidence).
// - Mentions of the person in anyone's posts, comments, updates and edit history become the
//   former-member token, so the name leaves the database.
// Edit history (content_revisions) has no account column: it goes with its comments and posts.
// Outside the content index to avoid a cycle with privacy.

export const CONTENT_MODELS = ['Post', 'PostMedia', 'Comment', 'Like', 'Mention'];

type Db = ReturnType<typeof asPrismaTx>;
const live = { deletedAt: null, removedAt: null };
const commentCount = { commentCount: { decrement: 1 } };

/** One comment fewer on its post or update (and its parent), as markGone does. */
async function uncount(
  db: Db,
  c: { targetType: string; targetId: string; parentId: string | null },
) {
  if (c.targetType === 'post') {
    await db.post.updateMany({ where: { id: c.targetId }, data: commentCount });
  } else {
    await db.projectUpdate.updateMany({ where: { id: c.targetId }, data: commentCount });
  }
  if (c.parentId) {
    await db.comment.updateMany({
      where: { id: c.parentId },
      data: { replyCount: { decrement: 1 } },
    });
  }
}

/** Likes, mentions and unfrozen history of one comment. */
async function clearAround(db: Db, commentId: string) {
  await db.like.deleteMany({ where: { targetType: 'comment', targetId: commentId } });
  await db.mention.deleteMany({ where: { sourceType: 'comment', sourceId: commentId } });
  await db.contentRevision.deleteMany({
    where: { targetType: 'comment', targetId: commentId, frozenForCaseId: null },
  });
}

async function eraseComments(db: Db, userId: string, now: Date) {
  const mine = await db.comment.findMany({
    where: { authorId: userId },
    select: { id: true },
    // Replies first, so a top comment knows whether anyone else's replies remain.
    orderBy: [{ parentId: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
  });
  for (const { id } of mine) {
    const c = await db.comment.findUniqueOrThrow({ where: { id } });
    const isLive = !c.deletedAt && !c.removedAt;
    const replies = await db.comment.count({ where: { parentId: id } });
    if (isLive) await uncount(db, c);
    await clearAround(db, id);
    if (replies > 0) {
      await db.comment.update({
        where: { id },
        data: { body: '', likeCount: 0, ...(c.deletedAt ? {} : { deletedAt: now }) },
      });
    } else {
      await db.comment.delete({ where: { id } });
    }
  }
}

async function eraseLikes(db: Db, userId: string) {
  const likes = await db.like.findMany({ where: { userId } });
  const likeCount = { likeCount: { decrement: 1 } };
  for (const like of likes) {
    const where = { id: like.targetId };
    if (like.targetType === 'post') await db.post.updateMany({ where, data: likeCount });
    else if (like.targetType === 'project_update') {
      await db.projectUpdate.updateMany({ where, data: likeCount });
    } else await db.comment.updateMany({ where, data: likeCount });
  }
  await db.like.deleteMany({ where: { userId } });
}

/** Rewrites the person's mention tokens wherever they appear (D-529). */
async function forgetMentions(db: Db, userId: string) {
  const token = { contains: `(${userId})` };
  const rewrite = <T extends { id: string; body: string }>(rows: T[]) =>
    rows
      .map((r) => ({ id: r.id, body: forgetMention(r.body, userId) }))
      .filter((r, i) => r.body !== rows[i]!.body);
  const select = { id: true, body: true };
  for (const r of rewrite(await db.post.findMany({ where: { body: token }, select }))) {
    await db.post.update({ where: { id: r.id }, data: { body: r.body } });
  }
  for (const r of rewrite(await db.comment.findMany({ where: { body: token }, select }))) {
    await db.comment.update({ where: { id: r.id }, data: { body: r.body } });
  }
  for (const r of rewrite(await db.projectUpdate.findMany({ where: { body: token }, select }))) {
    await db.projectUpdate.update({ where: { id: r.id }, data: { body: r.body } });
  }
  for (const r of rewrite(await db.contentRevision.findMany({ where: { body: token }, select }))) {
    await db.contentRevision.update({ where: { id: r.id }, data: { body: r.body } });
  }
  await db.mention.deleteMany({ where: { mentionedUserId: userId } });
}

export function registerContentPrivacy(container: Container): void {
  const { prisma, storage } = container;

  registerEraser('content', {
    models: CONTENT_MODELS,
    order: 20,
    async plan(userId) {
      const [posts, comments, likes] = await Promise.all([
        prisma.post.count({ where: { authorId: userId, deletedAt: null } }),
        prisma.comment.count({ where: { authorId: userId, ...live } }),
        prisma.like.count({ where: { userId } }),
      ]);
      return { module: 'content', deleted: { posts, comments, likes }, kept: {} };
    },
    async erase(tx: Tx, userId, { now }) {
      const db = asPrismaTx(tx);
      const posts = await db.post.findMany({ where: { authorId: userId }, select: { id: true } });
      await removeThreads(
        tx,
        storage,
        'post',
        posts.map((p) => p.id),
      );
      await eraseComments(db, userId, now);
      await eraseLikes(db, userId);
      await forgetMentions(db, userId);
    },
  });

  registerExporter({
    module: 'content',
    async export(userId) {
      const [posts, comments, likes] = await Promise.all([
        prisma.post.findMany({
          where: { authorId: userId, deletedAt: null },
          orderBy: { createdAt: 'asc' },
          include: {
            links: { orderBy: { position: 'asc' } },
            media: { orderBy: { position: 'asc' } },
          },
        }),
        prisma.comment.findMany({
          where: { authorId: userId, deletedAt: null },
          orderBy: { createdAt: 'asc' },
        }),
        prisma.like.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      ]);
      const files: { path: string; bucket: 'private'; key: string }[] = [];
      const postRows = posts.map((p) => ({
        body: p.body,
        category: p.category,
        links: p.links.map((l) => l.url),
        images: p.media.map((m) => {
          const path = `files/posts/${p.id}/${m.position + 1}${extname(m.storageKey)}`;
          files.push({ path, bucket: 'private', key: m.storageKey });
          return path;
        }),
        createdAt: iso(p.createdAt),
        editedAt: iso(p.editedAt),
      }));
      const commentRows = comments.map((c) => ({
        body: c.body,
        on: c.targetType,
        reply: c.parentId !== null,
        // Hidden by moderators, or removed by the post's author or the project team.
        hiddenOrRemoved: c.moderationStatus !== 'visible' || c.removedAt !== null,
        createdAt: iso(c.createdAt),
        editedAt: iso(c.editedAt),
      }));
      const likeRows = likes.map((l) => ({ on: l.targetType, at: iso(l.createdAt) }));
      return {
        json: { posts: postRows, comments: commentRows, likes: likeRows },
        csv: [
          {
            name: 'posts',
            rows: postRows.map(({ links, images, ...row }) => ({
              ...row,
              links: links.length,
              images: images.length,
            })),
          },
          { name: 'comments', rows: commentRows },
        ],
        files,
      };
    },
  });
}
