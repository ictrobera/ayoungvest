import {
  notificationParamsSchema,
  notificationsQuerySchema,
  undoReadAllSchema,
} from '@ayoungvest/shared';
import { Router } from 'express';
import type { z } from 'zod';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { noContent, ok, page } from '../../../shared/http/respond.js';
import type { NotificationQueryService } from '../application/notification-query.service.js';

// Notification routes (PP1.4-S02, NOT-01, COM-02, D-c): the signed-in member's own notifications
// only; someone else's is "not found". CSRF is checked globally on POSTs.

export function notificationRoutes(notifications: NotificationQueryService): Router {
  const router = Router();

  router.get(
    '/notifications',
    requireAuth,
    validate({ query: notificationsQuerySchema }),
    async (req, res) => {
      const query = req.valid.query as z.infer<typeof notificationsQuerySchema>;
      const result = await notifications.list(req.actor.userId!, query);
      page(res, result.data, result.nextCursor);
    },
  );

  // The bell polls this (COM-02); cached for 15 s per member.
  router.get('/notifications/unread-count', requireAuth, async (req, res) => {
    ok(res, { count: await notifications.unreadCount(req.actor.userId!) });
  });

  router.post('/notifications/seen', requireAuth, async (req, res) => {
    await notifications.markSeen(req.actor.userId!);
    noContent(res);
  });

  router.post('/notifications/read-all', requireAuth, async (req, res) => {
    ok(res, await notifications.readAll(req.actor.userId!));
  });

  router.post(
    '/notifications/read-all/undo',
    requireAuth,
    validate({ body: undoReadAllSchema }),
    async (req, res) => {
      const { undoToken } = req.valid.body as z.infer<typeof undoReadAllSchema>;
      ok(res, await notifications.undoReadAll(req.actor.userId!, undoToken));
    },
  );

  router.post(
    '/notifications/:id/read',
    requireAuth,
    validate({ params: notificationParamsSchema }),
    async (req, res) => {
      const { id } = req.valid.params as z.infer<typeof notificationParamsSchema>;
      await notifications.markRead(req.actor.userId!, id);
      noContent(res);
    },
  );

  return router;
}
