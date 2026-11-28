import {
  createProjectSchema,
  pageQuerySchema,
  PROJECT_STATUSES,
  publishSchema,
  sectionUpdateSchema,
  type CreateProjectInput,
  type RemovedProjectDto,
} from '@ayoungvest/shared';
import { Router, type Request, type Response } from 'express';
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
} from '../../../shared/http/respond.js';
import type { ProjectLifecycleService } from '../application/project-lifecycle.service.js';
import type { ProjectPublishingService } from '../application/project-publishing.service.js';
import type { ProjectSectionsService } from '../application/project-sections.service.js';
import type { ProjectService } from '../application/project.service.js';

import { toProjectDto, toSummaryDto } from './project.mapper.js';

// Project routes (PP1.6-S03, S04; PRJ-01, PRJ-04, PRJ-06, D-b): create a draft, read one, list
// mine, save a section, and the project's followers. Only a
// published public-summary project may be indexed; everything else is `noindex`. An id that
// isn't a UUID is simply "not found", the same answer as any hidden project.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mineQuery = z.object({ status: z.enum(PROJECT_STATUSES).optional() });
const PAGE = 20;
const deleteBody = z.object({ confirmTitle: z.string().max(200) }).strict();

type Follower = {
  id: string;
  displayName: string;
  avatarKey: string | null;
  at: Date;
  cursorId: string;
};
export type ProjectFollowers = (
  viewer: { userId: string | null },
  id: string,
  page: { after: { at: Date; id: string } | null; limit: number },
) => Promise<{ rows: Follower[]; total: number }>;

export function projectRoutes(deps: {
  projects: ProjectService;
  sections: ProjectSectionsService;
  followers: ProjectFollowers;
  publishing: ProjectPublishingService;
  lifecycle: ProjectLifecycleService;
  restoreDays: number;
  isFollowing: (userId: string, projectId: string) => Promise<boolean>;
  /** The viewer's team permission, and whether it lets them edit (PP1.7-S08). */
  teamAccess: (
    userId: string,
    projectId: string,
  ) => Promise<{ permission: 'owner' | 'admin' | 'editor' | 'member' | null; editor: boolean }>;
  publicUrl: (key: string) => string;
}): Router {
  const router = Router();
  const { projects } = deps;
  const projectId = (raw: unknown) => {
    const id = String(raw);
    if (!UUID.test(id)) throw new NotFoundError('PROJECT_NOT_FOUND');
    return id.toLowerCase();
  };
  const fresh = async (req: Request, res: Response, id: string) => {
    const { project } = await projects.get(req.actor, id);
    res.setHeader('X-Robots-Tag', 'noindex');
    ok(res, toProjectDto(project, true));
  };

  // PP1.6-S05: publish with a chosen level (and the IP notice where needed), change it, unpublish.
  router.post(
    '/projects/:id/publish',
    socialAction,
    validate({ body: publishSchema }),
    async (req, res) => {
      const id = projectId(req.params.id);
      await deps.publishing.publish(req.actor, id, req.valid.body as z.infer<typeof publishSchema>);
      await fresh(req, res, id);
    },
  );
  router.put(
    '/projects/:id/visibility',
    socialAction,
    validate({ body: publishSchema }),
    async (req, res) => {
      const id = projectId(req.params.id);
      await deps.publishing.changeVisibility(
        req.actor,
        id,
        req.valid.body as z.infer<typeof publishSchema>,
      );
      await fresh(req, res, id);
    },
  );
  // PP1.6-S06: archive, delete (type the title) and restore.
  router.post('/projects/:id/archive', socialAction, async (req, res) => {
    const id = projectId(req.params.id);
    await deps.lifecycle.archive(req.actor, id);
    await fresh(req, res, id);
  });
  router.post('/projects/:id/unarchive', socialAction, async (req, res) => {
    const id = projectId(req.params.id);
    await deps.lifecycle.unarchive(req.actor, id);
    await fresh(req, res, id);
  });
  router.delete('/projects/:id', socialAction, validate({ body: deleteBody }), async (req, res) => {
    const { confirmTitle } = req.valid.body as z.infer<typeof deleteBody>;
    await deps.lifecycle.delete(req.actor, projectId(req.params.id), confirmTitle);
    noContent(res);
  });
  router.post('/projects/:id/restore', socialAction, async (req, res) => {
    const id = projectId(req.params.id);
    await deps.lifecycle.restore(req.actor, id);
    await fresh(req, res, id);
  });
  router.post('/projects/:id/unpublish', socialAction, async (req, res) => {
    const id = projectId(req.params.id);
    await deps.publishing.unpublish(req.actor, id);
    await fresh(req, res, id);
  });

  // PP1.6-S04: save one section with the version it started from (409 on a stale version).
  router.patch(
    '/projects/:id/sections/:section',
    socialAction,
    validate({ body: sectionUpdateSchema }),
    async (req, res) => {
      const id = String(req.params.id);
      if (!UUID.test(id)) throw new NotFoundError('PROJECT_NOT_FOUND');
      const body = req.valid.body as z.infer<typeof sectionUpdateSchema>;
      const project = await deps.sections.save(
        req.actor,
        id.toLowerCase(),
        String(req.params.section),
        body,
      );
      res.setHeader('X-Robots-Tag', 'noindex');
      ok(res, toProjectDto(project, true));
    },
  );

  // PP1.6-S04: the project's followers, for the owner (and project admins in P1.7).
  router.get(
    '/projects/:id/followers',
    requireAuth,
    validate({ query: pageQuerySchema }),
    async (req, res) => {
      const id = String(req.params.id);
      if (!UUID.test(id)) throw new NotFoundError('PROJECT_NOT_FOUND');
      const { cursor } = req.valid.query as z.infer<typeof pageQuerySchema>;
      const after = cursor ? decodeCursor(cursor) : null;
      const { rows, total } = await deps.followers(req.actor, id.toLowerCase(), {
        after: after && { at: after.createdAt, id: after.id },
        limit: PAGE + 1,
      });
      const items = rows.slice(0, PAGE).map((m) => ({
        id: m.id,
        displayName: m.displayName,
        avatarUrl: m.avatarKey ? deps.publicUrl(m.avatarKey) : null,
      }));
      const last = rows.length > PAGE ? rows[PAGE - 1] : undefined;
      res.status(200).json({
        data: items,
        total,
        nextCursor: last ? encodeCursor({ createdAt: last.at, id: last.cursorId }) : null,
      });
    },
  );

  router.post(
    '/projects',
    socialAction,
    validate({ body: createProjectSchema }),
    async (req, res) => {
      const project = await projects.create(
        req.actor.userId!,
        req.valid.body as CreateProjectInput,
      );
      res.setHeader('X-Robots-Tag', 'noindex');
      created(res, toProjectDto(project, true));
    },
  );

  router.get('/projects/:id', async (req, res) => {
    const id = String(req.params.id);
    if (!UUID.test(id)) throw new NotFoundError('PROJECT_NOT_FOUND');
    const { view, project, notice } = await projects.get(req.actor, id.toLowerCase());
    const moderation =
      project.moderationStatus === 'visible'
        ? null
        : {
            state: project.moderationStatus,
            reasonCode: notice?.reasonCode ?? null,
            actionId: notice?.actionId ?? null,
          };
    if (view === 'removed' && moderation) {
      // The team's placeholder: the title and the notice only (D-465, D-466).
      res.setHeader('X-Robots-Tag', 'noindex');
      const removed: RemovedProjectDto = {
        access: 'removed',
        id: project.id,
        title: project.title,
        moderation,
      };
      return ok(res, removed);
    }
    const indexable = project.status !== 'draft' && project.visibility === 'public_summary';
    if (!indexable) res.setHeader('X-Robots-Tag', 'noindex');
    if (view === 'summary') return ok(res, toSummaryDto(project));
    // Teammates who may edit get the section versions; every teammate sees their permission (P1.7).
    const { permission, editor } = req.actor.userId
      ? await deps.teamAccess(req.actor.userId, project.id)
      : { permission: null, editor: false };
    // For signed-in viewers: whether they follow it (PP1.6-S15, NET-04).
    const following = req.actor.userId
      ? await deps.isFollowing(req.actor.userId, project.id)
      : false;
    ok(res, {
      ...toProjectDto(project, editor),
      following,
      ...(permission ? { myPermission: permission } : {}),
      ...(moderation ? { moderation } : {}),
    });
  });

  router.get('/me/projects', requireAuth, validate({ query: mineQuery }), async (req, res) => {
    const { status } = req.valid.query as z.infer<typeof mineQuery>;
    const rows = await projects.listMine(req.actor.userId!, status);
    ok(
      res,
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        status: r.status,
        visibility: r.visibility,
        updatedAt: r.updatedAt.toISOString(),
        deleted: r.deletedAt !== null,
        // Until when a deleted project can be restored (PP1.6-S14).
        restoreUntil: r.deletedAt
          ? new Date(r.deletedAt.getTime() + deps.restoreDays * 86_400_000).toISOString()
          : null,
      })),
    );
  });

  return router;
}
