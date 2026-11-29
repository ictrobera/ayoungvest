import {
  type ModerationNoticeDto,
  checkLink,
  createPostSchema,
  editPostSchema,
  type CreatePostData,
  type PostDto,
  type ProjectUpdateDto,
} from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created, noContent, ok } from '../../../shared/http/respond.js';
import { upload } from '../../../shared/http/upload.js';
import type { AuthorRecord, PostRecord, UpdateRecord } from '../application/ports.js';
import type { PostService } from '../application/post.service.js';

// Post routes (PP1.8-S03, NET-05, NET-07; D-339 A-1, D-345). Posts are never indexed; a visitor
// gets the same "not found" for every post link, as for a missing one.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LINK_TTL_SEC = 600;

export function postRoutes(deps: {
  posts: PostService;
  postLimit: RequestHandler[];
  uploadLimit: RequestHandler[];
  /** Author names and photos, links to images and whether the reader liked the post. */
  present: (viewerId: string | null, post: PostRecord) => Promise<PostDto>;
}): Router {
  const router = Router();
  const postId = (raw: unknown) => {
    const id = String(raw);
    if (!UUID.test(id)) throw new NotFoundError('POST_NOT_FOUND');
    return id.toLowerCase();
  };

  router.post(
    '/posts/media',
    socialAction,
    ...deps.uploadLimit,
    upload({
      field: 'file',
      maxBytes: limits.content.imageBytesMax,
      allowed: ['jpeg', 'png', 'webp'],
    }),
    async (req, res) => {
      created(res, await deps.posts.uploadImage(req.actor, req.file!.buffer));
    },
  );
  router.post(
    '/posts',
    socialAction,
    ...deps.postLimit,
    validate({ body: createPostSchema }),
    async (req, res) => {
      const input = req.valid.body as CreatePostData;
      const { post, mentionsDowngraded } = await deps.posts.create(req.actor, input);
      created(res, { ...(await deps.present(req.actor.userId, post)), mentionsDowngraded });
    },
  );
  router.get('/posts/:id', async (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex');
    const { post } = await deps.posts.get(req.actor, postId(req.params.id));
    ok(res, await deps.present(req.actor.userId, post));
  });
  router.patch('/posts/:id', socialAction, validate({ body: editPostSchema }), async (req, res) => {
    const changes = req.valid.body as z.infer<typeof editPostSchema>;
    const { post, mentionsDowngraded } = await deps.posts.edit(
      req.actor,
      postId(req.params.id),
      changes,
    );
    ok(res, { ...(await deps.present(req.actor.userId, post)), mentionsDowngraded });
  });
  router.delete('/posts/:id', socialAction, async (req, res) => {
    await deps.posts.remove(req.actor, postId(req.params.id));
    noContent(res);
  });
  return router;
}

type Extras = {
  author: AuthorRecord | undefined;
  likedByMe: boolean;
  publicUrl: (key: string) => string;
  signedUrl: (key: string, ttl: number) => Promise<string>;
};
type Item = Pick<
  PostRecord,
  | 'id'
  | 'authorId'
  | 'body'
  | 'media'
  | 'likeCount'
  | 'commentCount'
  | 'createdAt'
  | 'editedAt'
  | 'moderation'
  | 'notice'
>;

const removed = (item: Pick<Item, 'moderation'>) => item.moderation === 'removed';

/**
 * The owner's notice on their hidden or removed item (S02b, D-456); the services pass such items
 * only to readers who may see them. A removed one keeps no body, media or links.
 */
export function moderationNotice(
  item: Pick<Item, 'moderation' | 'notice'>,
): ModerationNoticeDto | null {
  if (item.moderation === 'visible') return null;
  return {
    state: item.moderation,
    reasonCode: item.notice?.reasonCode ?? null,
    actionId: item.notice?.actionId ?? null,
  };
}

/** What posts and updates share: author, text, images as 10-minute links, counts, dates. */
async function contentBase(item: Item, extras: Extras) {
  return {
    id: item.id,
    author: {
      id: item.authorId,
      displayName: extras.author?.displayName ?? '',
      avatarUrl: extras.author?.avatarKey ? extras.publicUrl(extras.author.avatarKey) : null,
      former: !extras.author, // the profile is gone with a deleted account (PP1.12-S02c2)
    },
    body: removed(item) ? '' : item.body,
    media: await Promise.all(
      (removed(item) ? [] : item.media).map(async (m) => ({
        id: m.id,
        url: await extras.signedUrl(m.storageKey, LINK_TTL_SEC),
        width: m.width,
        height: m.height,
      })),
    ),
    likeCount: item.likeCount,
    commentCount: item.commentCount,
    likedByMe: extras.likedByMe,
    createdAt: item.createdAt.toISOString(),
    editedAt: item.editedAt?.toISOString() ?? null,
    moderation: moderationNotice(item),
  };
}

/** A post for a reader: its category and links shown by host. */
export async function toPostDto(post: PostRecord, extras: Extras): Promise<PostDto> {
  return {
    ...(await contentBase(post, extras)),
    category: post.category,
    links: removed(post)
      ? []
      : post.links.map((url) => ({ url, host: checkLink(url)?.host ?? '' })),
  };
}

/** A project update for a reader (PP1.8-S05): its project and the author's current role. */
export async function toUpdateDto(update: UpdateRecord, extras: Extras): Promise<ProjectUpdateDto> {
  return {
    ...(await contentBase(update, extras)),
    project: { id: update.projectId, title: update.projectTitle },
    authorRole: update.authorRole,
    collapsed: 'collapsed' in update ? Boolean(update.collapsed) : false,
  };
}
