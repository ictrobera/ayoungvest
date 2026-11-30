import type { Router } from 'express';

import type { Container } from '../../container.js';
import { NotFoundError } from '../../shared/domain/errors.js';
import { newId } from '../../shared/domain/ids.js';
import { auditService } from '../audit/index.js';
import { moderationNotices } from '../moderation/index.js';
import { blockQuery } from '../network/index.js';
import { savedService } from '../opportunities/index.js';
import { profileGuard } from '../profiles/index.js';
import {
  imageProcessor,
  projectMembershipQuery,
  projectService,
  projectVisibilityQuery,
} from '../projects/index.js';

import { ActivityService } from './application/activity.service.js';
import { CommentService } from './application/comment.service.js';
import { FeaturedService } from './application/featured.service.js';
import { FeedService } from './application/feed.service.js';
import { LikeService } from './application/like.service.js';
import { PicksService } from './application/picks.service.js';
import { PostService } from './application/post.service.js';
import { ProjectUpdateService } from './application/project-update.service.js';
import { RevisionService } from './application/revisions.service.js';
import { activityRoutes } from './http/activity.routes.js';
import { commentRoutes, toCommentDto } from './http/comments.routes.js';
import { featuredRoutes } from './http/featured.routes.js';
import { feedRoutes } from './http/feed.routes.js';
import { likeRoutes } from './http/likes.routes.js';
import { postRoutes, toPostDto, toUpdateDto } from './http/posts.routes.js';
import { projectUpdateRoutes } from './http/project-updates.routes.js';
import { revisionRoutes } from './http/revisions.routes.js';
import { PrismaCommentRepository } from './infrastructure/prisma-comment.repository.js';
import { PrismaContentRepository } from './infrastructure/prisma-content.repository.js';
import { PrismaFeaturedRepository } from './infrastructure/prisma-featured.repository.js';
import { PrismaLikeRepository } from './infrastructure/prisma-like.repository.js';
import { PrismaProjectUpdateRepository } from './infrastructure/prisma-project-update.repository.js';

// Content module (PP1.8): posts (S03), earlier versions and cleanup (S04), project updates (S05,
// S06), comments (S07), likes (S08), the home feed (S09), activity (S10), picks (S11) and
// featured projects (S12). The rules are in
// domain/content.policy.ts. Other modules use only what is exported here.

export * from './domain/content.policy.js';
export { removeProjectUpdates, removeUpdates } from './infrastructure/update-remover.js';
export { purgeDeletedContent } from './infrastructure/retention.js';

export function postService(container: Container): PostService {
  const repository = new PrismaContentRepository(container.prisma);
  const blocks = blockQuery(container);
  return new PostService({
    notices: moderationNotices(container),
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
    notices: moderationNotices(container),
    updates: new PrismaProjectUpdateRepository(container.prisma),
    media: repository,
    revisions: repository,
    projects: {
      view: async (actor, id) => {
        const { view, project } = await projects.get(actor, id);
        // A removed project's placeholder gives the team no access to its updates (D-465).
        return { view: view === 'removed' ? 'none' : view, status: project.status };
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
    notices: moderationNotices(container),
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

/** Profile activity and mention suggestions (PP1.8-S10). */
export function activityService(container: Container): ActivityService {
  const repository = new PrismaContentRepository(container.prisma);
  const updates = new PrismaProjectUpdateRepository(container.prisma);
  const comments = new PrismaCommentRepository(container.prisma);
  const visibility = projectVisibilityQuery(container);
  const blocks = blockQuery(container);
  const commentReads = commentService(container);
  return new ActivityService({
    notices: moderationNotices(container),
    source: {
      posts: (ids, page, withModerated) => repository.posts(ids, page, withModerated),
      updatesBy: (id, page, withModerated) => updates.updatesBy(id, page, withModerated),
      commentsBy: (id, page, withModerated) => comments.commentsBy(id, page, withModerated),
      connectionIds: (id) => repository.connectionIds(id),
      namesStartingWith: (prefix, first, exclude, limit) =>
        repository.namesStartingWith(prefix, first, exclude, limit),
    },
    profileGuard: profileGuard(container),
    visibleProjectIds: (reader, ids) => visibility.visibleProjectIds(reader, ids),
    commentLink: (reader, comment) =>
      commentReads.linkFor(reader, comment.id).catch((error: unknown) => {
        if (error instanceof NotFoundError) return null;
        throw error;
      }),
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

/** Featured projects (PP1.8-S12): admins pin, owners opt out. */
export function featuredService(container: Container): FeaturedService {
  const members = projectMembershipQuery(container);
  return new FeaturedService({
    featured: new PrismaFeaturedRepository(container.prisma),
    permission: (userId, id) => members.membership(userId, id),
    audit: auditService(container),
    tx: container.tx,
    events: container.events,
    clock: container.clock,
  });
}

/** The content tables, for the cleanup jobs. */
export function contentRepository(container: Container): PrismaContentRepository {
  return new PrismaContentRepository(container.prisma);
}

export function register(container: Container, router: Router): void {
  router.use(revisionRoutes(revisionService(container)));
  router.use(featuredRoutes(featuredService(container)));
  router.use(
    activityRoutes({
      activity: activityService(container),
      searchLimit: container.rateLimit('mentionSearch'),
      publicUrl: (key) => container.storage.publicUrl(key),
      present: async (viewerId, items) => {
        const of = (kind: string) => items.filter((i) => i.kind === kind).map((i) => i.id);
        const authorOf = (i: (typeof items)[number]) =>
          i.kind === 'post'
            ? i.post.authorId
            : i.kind === 'update'
              ? i.update.authorId
              : i.comment.authorId;
        const [authors, likedPosts, likedUpdates, likedComments] = await Promise.all([
          repository.authors([...new Set(items.map(authorOf))]),
          repository.likedBy(viewerId, of('post'), 'post'),
          repository.likedBy(viewerId, of('update'), 'project_update'),
          repository.likedBy(viewerId, of('comment'), 'comment'),
        ]);
        const publicUrl = (key: string) => container.storage.publicUrl(key);
        const extras = (authorId: string, liked: boolean) => ({
          author: authors.get(authorId),
          likedByMe: liked,
          publicUrl,
          signedUrl: (key: string, ttl: number) => container.storage.getSignedUrl(key, ttl),
        });
        return Promise.all(
          items.map(async (i) => {
            if (i.kind === 'post') {
              return {
                kind: 'post' as const,
                post: await toPostDto(i.post, extras(i.post.authorId, likedPosts.has(i.id))),
              };
            }
            if (i.kind === 'update') {
              return {
                kind: 'update' as const,
                update: await toUpdateDto(
                  i.update,
                  extras(i.update.authorId, likedUpdates.has(i.id)),
                ),
              };
            }
            return {
              kind: 'comment' as const,
              comment: toCommentDto(
                { ...i.comment, collapsed: false },
                { authors, liked: likedComments, publicUrl },
              ),
              href: i.href,
            };
          }),
        );
      },
    }),
  );
  router.use(
    feedRoutes({
      feed: feedService(container),
      picks: new PicksService({
        source: Object.assign(new PrismaContentRepository(container.prisma), {
          featuredPicks: () => new PrismaFeaturedRepository(container.prisma).featuredPicks(),
        }),
        visibleProjectIds: (reader, ids) =>
          projectVisibilityQuery(container).visibleProjectIds(reader, ids),
        blockedIdsFor: (userId) => blockQuery(container).blockedIdsFor(userId),
        opportunities: savedService(container), // the Hub's picks (PP1.10-S04b)
      }),
      publicUrl: (key) => container.storage.publicUrl(key),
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
      relations: async (viewerId) => {
        const people = new PrismaContentRepository(container.prisma);
        const [followed, connected] = await Promise.all([
          people.followedIds(viewerId),
          people.connectionIds(viewerId),
        ]);
        return { following: new Set(followed.users), connected: new Set(connected) };
      },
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
