import {
  checkLink,
  createPostSchema,
  editPostSchema,
  type CreatePostData,
  type PostDto,
} from '@ayoungvest/shared';
import { limits } from '@ayoungvest/shared/limits';
import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created, noContent, ok } from '../../../shared/http/respond.js';
import { upload } from '../../../shared/http/upload.js';
import type { AuthorRecord, PostRecord } from '../application/ports.js';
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

/** The answer for a reader: links shown by host, images as 10-minute links. */
export async function toPostDto(
  post: PostRecord,
  extras: {
    author: AuthorRecord | undefined;
    likedByMe: boolean;
    publicUrl: (key: string) => string;
    signedUrl: (key: string, ttl: number) => Promise<string>;
  },
): Promise<PostDto> {
  return {
    id: post.id,
    author: {
      id: post.authorId,
      displayName: extras.author?.displayName ?? '',
      avatarUrl: extras.author?.avatarKey ? extras.publicUrl(extras.author.avatarKey) : null,
    },
    body: post.body,
    category: post.category,
    links: post.links.map((url) => ({ url, host: checkLink(url)?.host ?? '' })),
    media: await Promise.all(
      post.media.map(async (m) => ({
        id: m.id,
        url: await extras.signedUrl(m.storageKey, LINK_TTL_SEC),
        width: m.width,
        height: m.height,
      })),
    ),
    likeCount: post.likeCount,
    commentCount: post.commentCount,
    likedByMe: extras.likedByMe,
    createdAt: post.createdAt.toISOString(),
    editedAt: post.editedAt?.toISOString() ?? null,
  };
}
