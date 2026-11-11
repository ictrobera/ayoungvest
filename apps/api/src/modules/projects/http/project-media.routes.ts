import { limits } from '@ayoungvest/shared/limits';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created, noContent, ok } from '../../../shared/http/respond.js';
import { upload } from '../../../shared/http/upload.js';
import type { ProjectMediaService } from '../application/project-media.service.js';

import { toMediaDto } from './project.mapper.js';

// Project file routes (PP1.6-S07, PRJ-04): upload (one file per request, 10 MB, 60 an hour per
// user), delete, order and cover for the team; a 10-minute link for viewers. An id that isn't a
// UUID is "not found", like any hidden project.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const orderBody = z.object({ mediaIds: z.array(z.string().max(64)).max(20) }).strict();
const coverBody = z.object({ mediaId: z.string().max(64).nullable() }).strict();

export function projectMediaRoutes(deps: {
  media: ProjectMediaService;
  uploadLimit: RequestHandler[];
}): Router {
  const router = Router();
  const uuid = (raw: unknown, code: 'PROJECT_NOT_FOUND' | 'MEDIA_NOT_FOUND') => {
    const id = String(raw);
    if (!UUID.test(id)) throw new NotFoundError(code);
    return id.toLowerCase();
  };
  const ids = (params: Record<string, unknown>) => ({
    id: uuid(params.id, 'PROJECT_NOT_FOUND'),
    mediaId: uuid(params.mediaId, 'MEDIA_NOT_FOUND'),
  });

  router.post(
    '/projects/:id/media',
    socialAction,
    ...deps.uploadLimit,
    upload({
      field: 'file',
      maxBytes: limits.project.fileBytesMax,
      allowed: ['jpeg', 'png', 'webp', 'pdf', 'zip'],
    }),
    async (req, res) => {
      const id = uuid(req.params.id, 'PROJECT_NOT_FOUND');
      created(res, toMediaDto(await deps.media.upload(req.actor, id, req.file!)));
    },
  );
  router.delete('/projects/:id/media/:mediaId', socialAction, async (req, res) => {
    const { id, mediaId } = ids(req.params);
    await deps.media.remove(req.actor, id, mediaId);
    noContent(res);
  });
  router.put(
    '/projects/:id/media/order',
    socialAction,
    validate({ body: orderBody }),
    async (req, res) => {
      const { mediaIds } = req.valid.body as z.infer<typeof orderBody>;
      await deps.media.order(req.actor, uuid(req.params.id, 'PROJECT_NOT_FOUND'), mediaIds);
      noContent(res);
    },
  );
  router.put(
    '/projects/:id/cover',
    socialAction,
    validate({ body: coverBody }),
    async (req, res) => {
      const { mediaId } = req.valid.body as z.infer<typeof coverBody>;
      await deps.media.setCover(req.actor, uuid(req.params.id, 'PROJECT_NOT_FOUND'), mediaId);
      noContent(res);
    },
  );
  // Visitors too: the cover of a public summary.
  router.get('/projects/:id/media/:mediaId/url', async (req, res) => {
    // A bad id answers like a hidden project.
    const id = uuid(req.params.id, 'PROJECT_NOT_FOUND');
    const mediaId = uuid(req.params.mediaId, 'PROJECT_NOT_FOUND');
    res.setHeader('Cache-Control', 'private, no-store');
    ok(res, await deps.media.url(req.actor, id, mediaId));
  });
  return router;
}
