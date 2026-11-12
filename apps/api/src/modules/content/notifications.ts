import type { Container } from '../../container.js';
import { NotFoundError } from '../../shared/domain/errors.js';
import { registerNotificationHandler, registerTargetResolver } from '../notifications/index.js';

import { postService } from './index.js';

// Content notifications (PP1.8-S04, NET-07, D-345). A kept mention tells the person mentioned
// (the notification engine drops it across a block). A notification about a post links to it
// while the reader may still see it; otherwise it shows as "no longer available".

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
  if (mappersRegistered) return;
  mappersRegistered = true;
  registerNotificationHandler(
    'MentionCreated',
    ({ payload: p }) =>
      p.sourceType === 'post'
        ? [
            {
              kind: 'notify',
              type: 'mention.created',
              recipientId: p.mentionedUserId,
              actorId: p.authorId,
              target: { type: 'post', id: p.sourceId },
            },
          ]
        : [], // mentions in comments come with comments (PP1.8 comments slice)
  );
}
