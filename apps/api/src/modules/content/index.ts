import type { Router } from 'express';

import type { Container } from '../../container.js';
import { newId } from '../../shared/domain/ids.js';
import { auditService } from '../audit/index.js';
import { blockQuery } from '../network/index.js';
import {
  imageProcessor,
  projectMembershipQuery,
  projectService,
  projectVisibilityQuery,
} from '../projects/index.js';

import { CommentService } from './application/comment.service.js';
import { FeedService } from './application/feed.service.js';
import { LikeService } from './application/like.service.js';
import { PostService } from './application/post.service.js';
import { ProjectUpdateService } from './application/project-update.service.js';
import { RevisionService } from './application/revisions.service.js';
import { commentRoutes, toCommentDto } from './http/comments.routes.js';
import { feedRoutes } from './http/feed.routes.js';
import { likeRoutes } from './http/likes.routes.js';
import { postRoutes, toPostDto, toUpdateDto } from './http/posts.routes.js';
import { projectUpdateRoutes } from './http/project-updates.routes.js';
import { revisionRoutes } from './http/revisions.routes.js';
import { PrismaCommentRepository } from './infrastructure/prisma-comment.repository.js';
import { PrismaContentRepository } from './infrastructure/prisma-content.repository.js';
import { PrismaLikeRepository } from './infrastructure/prisma-like.repository.js';
import { PrismaProjectUpdateRepository } from './infrastructure/prisma-project-update.repository.js';

// Content module (PP1.8): posts (S03), earlier versions and cleanup (S04), project updates (S05,
// S06), comments (S07), likes (S08) and the home feed (S09). The rules are in
// domain/content.policy.ts. Other modules use only what is exported here.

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

/** Project updates (PP1.8-S05): the team posts, readers with the full project read. */
export function projectUpdateService(container: Container): ProjectUpdateService {
  const repository = new PrismaContentRepository(container.prisma);
  const blocks = blockQuery(container);
  const projects = projectService(container);
  const members = projectMembershipQuery(container);
  return new ProjectUpdateService({
    updates: new PrismaProjectUpdateRepository(container.prisma),
    media: repository,
    revisions: repository,
    projects: {
      view: async (actor, id) => {
        const { view, project } = await projects.get(actor, id);
        return { view, status: project.status };
      },
      permission: (userId, id) => members.membership(userId, id),
    },
    mentions: { mentions: repository, blockedIdsFor: (id) => blocks.blockedIdsFor(id) },
    limits: {
      mentionsPerItem: container.config.MENTIONS_PER_ITEM,
      mentionsPerDay: container.config.MENTIONS_PER_DAY,
    },
    audit: auditService(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    newId,
  });
}

/** Comments (PP1.8-S07) on posts and updates the reader may see. */
export function commentService(container: Container): CommentService {
  const repository = new PrismaContentRepository(container.prisma);
  const blocks = blockQuery(container);
  const posts = postService(container);
  const updates = projectUpdateService(container);
  return new CommentService({
    comments: new PrismaCommentRepository(container.prisma),
    targets: {
      resolve: async (reader, type, id) => {
        if (type === 'post') {
          const { post } = await posts.get(reader, id);
          return { authorId: post.authorId, projectId: null, team: new Map() };
        }
        const update = await updates.get(reader, id);
        return {
          authorId: update.authorId,
          projectId: update.projectId,
          team: await repository.teamOf(update.projectId),
        };
      },
    },
    revisions: repository,
    mentions: { mentions: repository, blockedIdsFor: (userId) => blocks.blockedIdsFor(userId) },
    limits: {
      mentionsPerItem: container.config.MENTIONS_PER_ITEM,
      mentionsPerDay: container.config.MENTIONS_PER_DAY,
    },
    audit: auditService(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
    newId,
  });
}

/** Likes (PP1.8-S08) on posts, updates and comments the reader may see. */
export function likeService(container: Container): LikeService {
  const blocks = blockQuery(container);
  const posts = postService(container);
  const updates = projectUpdateService(container);
  const comments = commentService(container);
  return new LikeService({
    likes: new PrismaLikeRepository(container.prisma),
    visible: async (reader, type, id) => {
      if (type === 'post') return (await posts.get(reader, id)).post;
      if (type === 'project_update') return updates.get(reader, id);
      return comments.visible(reader, id);
    },
    blockedIdsFor: (userId) => blocks.blockedIdsFor(userId),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
  });
}

/** The home feed (PP1.8-S09), built fresh on each request (D-356). */
export function feedService(container: Container): FeedService {
  const repository = new PrismaContentRepository(container.prisma);
  const updates = new PrismaProjectUpdateRepository(container.prisma);
  const visibility = projectVisibilityQuery(container);
  const blocks = blockQuery(container);
  return new FeedService({
    source: {
      followedUserIds: (userId) => repository.followedUserIds(userId),
      projectIds: (userId) => repository.projectIds(userId),
      posts: (ids, page) => repository.posts(ids, page),
      updates: (ids, page) => updates.updates(ids, page),
    },
    visibleProjectIds: (reader, ids) => visibility.visibleProjectIds(reader, ids),
    blockedIdsFor: (userId) => blocks.blockedIdsFor(userId),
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
  router.use(
    feedRoutes({
      feed: feedService(container),
      present: async (viewerId, items) => {
        const ids = (kind: 'post' | 'update') =>
          items.filter((i) => i.kind === kind).map((i) => i.id);
        const [authors, likedPosts, likedUpdates] = await Promise.all([
          repository.authors([
            ...new Set(items.map((i) => (i.kind === 'post' ? i.post : i.update).authorId)),
          ]),
          repository.likedBy(viewerId, ids('post'), 'post'),
          repository.likedBy(viewerId, ids('update'), 'project_update'),
        ]);
        const extras = (authorId: string, liked: boolean) => ({
          author: authors.get(authorId),
          likedByMe: liked,
          publicUrl: (key: string) => container.storage.publicUrl(key),
          signedUrl: (key: string, ttl: number) => container.storage.getSignedUrl(key, ttl),
        });
        return Promise.all(
          items.map(async (i) =>
            i.kind === 'post'
              ? {
                  kind: 'post' as const,
                  post: await toPostDto(i.post, extras(i.post.authorId, likedPosts.has(i.id))),
                }
              : {
                  kind: 'update' as const,
                  update: await toUpdateDto(
                    i.update,
                    extras(i.update.authorId, likedUpdates.has(i.id)),
                  ),
                },
          ),
        );
      },
    }),
  );
  router.use(
    likeRoutes({
      likes: likeService(container),
      likersLimit: container.rateLimit('likersList'),
      publicUrl: (key) => container.storage.publicUrl(key),
    }),
  );
  router.use(
    commentRoutes({
      comments: commentService(container),
      commentLimit: container.rateLimit('comment'),
      present: async (viewerId, rows) => {
        const all = rows.flatMap((c) => [c, ...(c.replies ?? [])]);
        const [authors, liked] = await Promise.all([
          repository.authors([...new Set(all.map((c) => c.authorId))]),
          repository.likedBy(
            viewerId,
            all.map((c) => c.id),
            'comment',
          ),
        ]);
        const publicUrl = (key: string) => container.storage.publicUrl(key);
        return rows.map((c) => toCommentDto(c, { authors, liked, publicUrl }));
      },
    }),
  );
  router.use(
    projectUpdateRoutes({
      updates: projectUpdateService(container),
      postLimit: container.rateLimit('post'),
      present: async (viewerId, updates) => {
        const authors = await repository.authors([...new Set(updates.map((u) => u.authorId))]);
        const liked = viewerId
          ? await repository.likedBy(
              viewerId,
              updates.map((u) => u.id),
              'project_update',
            )
          : new Set<string>();
        return Promise.all(
          updates.map((u) =>
            toUpdateDto(u, {
              author: authors.get(u.authorId),
              likedByMe: liked.has(u.id),
              publicUrl: (key) => container.storage.publicUrl(key),
              signedUrl: (key, ttl) => container.storage.getSignedUrl(key, ttl),
            }),
          ),
        );
      },
    }),
  );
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
