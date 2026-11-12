import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';
import { auditService } from '../audit/index.js';
import { blockQuery } from '../network/index.js';
import { imageProcessor } from '../projects/index.js';

import { PostService } from './application/post.service.js';
import { RevisionService } from './application/revisions.service.js';
import { postRoutes, toPostDto } from './http/posts.routes.js';
import { revisionRoutes } from './http/revisions.routes.js';
import { PrismaContentRepository } from './infrastructure/prisma-content.repository.js';

// Content module (PP1.8): posts (S03), earlier versions, cleanup and mention notifications (S04); project updates, comments, likes and the feed follow. The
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

/** Earlier versions: moderators' reads (audited) and freezing as evidence (P1.11 calls it). */
export function revisionService(container: Container): RevisionService {
  return new RevisionService({
    revisions: contentRepository(container),
    audit: auditService(container),
    tx: container.tx,
  });
}

/** The content tables, for the cleanup jobs. */
export function contentRepository(container: Container): PrismaContentRepository {
  return new PrismaContentRepository(container.prisma);
}

export function register(container: Container, router: Router): void {
  router.use(revisionRoutes(revisionService(container)));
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
