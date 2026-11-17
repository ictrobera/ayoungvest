import type { Container } from '../../container.js';
import { NotFoundError } from '../../shared/domain/errors.js';
import { registerNotificationHandler, registerTargetResolver } from '../notifications/index.js';

import { commentService, postService, projectUpdateService } from './index.js';

// Content notifications (PP1.8-S04, S06; NET-07, PRJ-08). A kept mention tells the person
// mentioned (the notification engine drops it across a block). A notification about a post or an
// update links to it while the reader may still see it; otherwise it shows as "no longer
// available". An owner or admin removing someone's update tells its author, linking to the project.

let mappersRegistered = false;

export function registerContentNotifications(container: Container): void {
  const posts = postService(container);
  registerTargetResolver('post', async (ids, viewerId) => {
    const reader = { userId: viewerId, roles: [], emailVerified: true, status: 'active' } as const;
    const entries = await Promise.all(
      ids.map(async (id) => {
        try {
          await posts.get(reader, id);
          return [id, { href: `/posts/${id}` }] as const;
        } catch (error) {
          if (error instanceof NotFoundError) return [id, null] as const;
          throw error;
        }
      }),
    );
    return new Map(entries);
  });
  const updates = projectUpdateService(container);
  registerTargetResolver('project_update', async (ids, viewerId) => {
    const reader = { userId: viewerId, roles: [], emailVerified: true, status: 'active' } as const;
    const entries = await Promise.all(
      ids.map(async (id) => {
        try {
          const update = await updates.get(reader, id);
          return [id, { href: `/projects/${update.projectId}` }] as const;
        } catch (error) {
          if (error instanceof NotFoundError) return [id, null] as const;
          throw error;
        }
      }),
    );
    return new Map(entries);
  });
  // A mention in a comment opens what the comment is on, while the reader may see both.
  const comments = commentService(container);
  registerTargetResolver('comment', async (ids, viewerId) => {
    const reader = { userId: viewerId, roles: [], emailVerified: true, status: 'active' } as const;
    const entries = await Promise.all(
      ids.map(async (id) => {
        try {
          const href = await comments.linkFor(reader, id);
          return [id, href ? { href } : null] as const;
        } catch (error) {
          if (error instanceof NotFoundError) return [id, null] as const;
          throw error;
        }
      }),
    );
    return new Map(entries);
  });
  if (mappersRegistered) return;
  mappersRegistered = true;
  registerNotificationHandler('MentionCreated', ({ payload: p }) => [
    {
      kind: 'notify',
      type: 'mention.created',
      recipientId: p.mentionedUserId,
      actorId: p.authorId,
      target: { type: p.sourceType, id: p.sourceId },
    },
  ]);
  registerNotificationHandler('CommentCreated', ({ payload: p }) =>
    p.recipientIds.map((recipientId) => ({
      kind: 'notify',
      type: 'comment.created',
      recipientId,
      actorId: p.authorId,
      target: { type: p.targetType, id: p.targetId },
    })),
  );
  registerNotificationHandler('LikeCreated', ({ payload: p }) => [
    {
      kind: 'notify',
      type: 'like.created',
      recipientId: p.authorId,
      actorId: p.likerId,
      target: { type: p.targetType, id: p.targetId },
    },
  ]);
  registerNotificationHandler('LikeRemoved', ({ payload: p }) => [
    {
      kind: 'retract',
      type: 'like.created',
      recipientId: p.authorId,
      actorId: p.likerId,
      target: { type: p.targetType, id: p.targetId },
    },
  ]);
  registerNotificationHandler('CommentRemoved', ({ payload: p }) => [
    {
      kind: 'notify',
      type: 'content.comment_removed',
      recipientId: p.authorId,
      actorId: p.removerId,
      target: { type: p.targetType, id: p.targetId },
    },
  ]);
  // Not from a named admin: the text says "The AyoungVest team" (PP1.8-S12).
  registerNotificationHandler('ProjectFeatured', ({ payload: p }) => [
    {
      kind: 'notify',
      type: 'project.featured',
      recipientId: p.ownerId,
      actorId: null,
      target: { type: 'project', id: p.projectId },
    },
  ]);
  registerNotificationHandler('ProjectUpdateRemoved', ({ payload: p }) => [
    {
      kind: 'notify',
      type: 'content.removed_by_owner',
      recipientId: p.authorId,
      actorId: p.removerId,
      target: { type: 'project', id: p.projectId },
    },
  ]);
}
