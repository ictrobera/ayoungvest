import {
  COMMENT_TARGETS,
  createCommentSchema,
  editCommentSchema,
  type CommentDto,
} from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import {
  created,
  decodeCursor,
  encodeCursor,
  noContent,
  ok,
  page,
} from '../../../shared/http/respond.js';
import { CommentService, type ShownComment } from '../application/comment.service.js';
import type { AuthorRecord } from '../application/ports.js';

import { moderationNotice } from './posts.routes.js';

// Comment routes (PP1.8-S07, NET-07; D-352). Members only; never indexed.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE = CommentService.PAGE;
const listQuery = z.object({
  targetType: z.enum(COMMENT_TARGETS),
  targetId: z.string().uuid(),
  cursor: z.string().max(200).optional(),
});
const repliesQuery = z.object({ cursor: z.string().max(200).optional() });

const pageOf = (cursor: string | undefined) => {
  const c = cursor ? decodeCursor(cursor) : null;
  return { after: c && { at: c.createdAt, id: c.id }, limit: PAGE + 1 };
};
const next = (rows: ShownComment[]) => {
  const last = rows.length > PAGE ? rows[PAGE - 1] : undefined;
  return last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null;
};

/** A comment for a reader; deleted and removed ones keep their place without their text. */
export function toCommentDto(
  c: ShownComment,
  extras: {
    authors: ReadonlyMap<string, AuthorRecord>;
    liked: ReadonlySet<string>;
    publicUrl: (key: string) => string;
  },
): CommentDto {
  const author = extras.authors.get(c.authorId);
  const state = c.moderatorPlaceholder
    ? 'removed_by_moderators'
    : c.deletedAt
      ? 'deleted'
      : c.removedBy === 'post_author'
        ? 'removed_by_post_author'
        : c.removedBy === 'project_team'
          ? 'removed_by_project_team'
          : 'visible';
  return {
    id: c.id,
    author: {
      id: c.authorId,
      displayName: author?.displayName ?? '',
      avatarUrl: author?.avatarKey ? extras.publicUrl(author.avatarKey) : null,
      former: !author, // the profile is gone with a deleted account (PP1.12-S02c2)
    },
    body: state === 'visible' && c.moderationStatus !== 'removed' ? c.body : '',
    parentId: c.parentId,
    replyCount: c.replyCount,
    likeCount: c.likeCount,
    likedByMe: extras.liked.has(c.id),
    createdAt: c.createdAt.toISOString(),
    editedAt: c.editedAt?.toISOString() ?? null,
    collapsed: c.collapsed,
    state,
    moderation:
      state === 'visible'
        ? moderationNotice({ moderation: c.moderationStatus, notice: c.notice ?? null })
        : null,
    ...(c.replies ? { replies: c.replies.map((r) => toCommentDto(r, extras)) } : {}),
  };
}

export function commentRoutes(deps: {
  comments: CommentService;
  commentLimit: RequestHandler[];
  present: (viewerId: string, rows: ShownComment[]) => Promise<CommentDto[]>;
}): Router {
  const router = Router();
  const commentId = (raw: unknown) => {
    const id = String(raw);
    if (!UUID.test(id)) throw new NotFoundError('COMMENT_NOT_FOUND');
    return id.toLowerCase();
  };

  router.get('/comments', requireAuth, validate({ query: listQuery }), async (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex');
    const q = req.valid.query as z.infer<typeof listQuery>;
    const rows = await deps.comments.list(
      req.actor,
      q.targetType,
      q.targetId.toLowerCase(),
      pageOf(q.cursor),
    );
    page(res, await deps.present(req.actor.userId!, rows.slice(0, PAGE)), next(rows));
  });
  router.get(
    '/comments/:id/replies',
    requireAuth,
    validate({ query: repliesQuery }),
    async (req, res) => {
      res.setHeader('X-Robots-Tag', 'noindex');
      const q = req.valid.query as z.infer<typeof repliesQuery>;
      const rows = await deps.comments.replies(
        req.actor,
        commentId(req.params.id),
        pageOf(q.cursor),
      );
      page(res, await deps.present(req.actor.userId!, rows.slice(0, PAGE)), next(rows));
    },
  );
  router.post(
    '/comments',
    socialAction,
    ...deps.commentLimit,
    validate({ body: createCommentSchema }),
    async (req, res) => {
      const input = req.valid.body as z.output<typeof createCommentSchema>;
      const { comment, mentionsDowngraded } = await deps.comments.create(req.actor, {
        ...input,
        targetId: input.targetId.toLowerCase(),
      });
      const [dto] = await deps.present(req.actor.userId!, [{ ...comment, collapsed: false }]);
      created(res, { ...dto, mentionsDowngraded });
    },
  );
  router.patch(
    '/comments/:id',
    socialAction,
    validate({ body: editCommentSchema }),
    async (req, res) => {
      const { body } = req.valid.body as z.output<typeof editCommentSchema>;
      const { comment, mentionsDowngraded } = await deps.comments.edit(
        req.actor,
        commentId(req.params.id),
        body,
      );
      const [dto] = await deps.present(req.actor.userId!, [{ ...comment, collapsed: false }]);
      ok(res, { ...dto, mentionsDowngraded });
    },
  );
  router.delete('/comments/:id', socialAction, async (req, res) => {
    await deps.comments.delete(req.actor, commentId(req.params.id));
    noContent(res);
  });
  router.post('/comments/:id/remove', socialAction, async (req, res) => {
    await deps.comments.remove(req.actor, commentId(req.params.id));
    noContent(res);
  });
  return router;
}
