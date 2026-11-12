import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';
import { blockQuery } from '../network/index.js';
import { imageProcessor } from '../projects/index.js';

import { PostService } from './application/post.service.js';
import { postRoutes, toPostDto } from './http/posts.routes.js';
import { PrismaContentRepository } from './infrastructure/prisma-content.repository.js';

// Content module (PP1.8): posts (S03); project updates, comments, likes and the feed follow. The
// rules are in domain/content.policy.ts. Other modules use only what is exported here.

export * from './domain/content.policy.js';

export function postService(container: Container): PostService {
  const repository = new PrismaContentRepository(container.prisma);
  const blocks = blockQuery(container);
  return new PostService({
    posts: repository,
    media: repository,
    revisions: repository,
    mentions: { mentions: repository, blockedIdsFor: (id) => blocks.blockedIdsFor(id) },
    limits: {
      mentionsPerItem: container.config.MENTIONS_PER_ITEM,
      mentionsPerDay: container.config.MENTIONS_PER_DAY,
    },
    images: imageProcessor,
    storage: container.storage,
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    newId,
  });
}

export function register(container: Container, router: Router): void {
  const repository = new PrismaContentRepository(container.prisma);
  router.use(
    postRoutes({
      posts: postService(container),
      postLimit: container.rateLimit('post'),
      uploadLimit: container.rateLimit('upload'),
      present: async (viewerId, post) => {
        const [authors, liked] = await Promise.all([
          repository.authors([post.authorId]),
          viewerId ? repository.likedBy(viewerId, [post.id]) : Promise.resolve(new Set<string>()),
        ]);
        return toPostDto(post, {
          author: authors.get(post.authorId),
          likedByMe: liked.has(post.id),
          publicUrl: (key) => container.storage.publicUrl(key),
          signedUrl: (key, ttl) => container.storage.getSignedUrl(key, ttl),
        });
      },
    }),
  );
}
