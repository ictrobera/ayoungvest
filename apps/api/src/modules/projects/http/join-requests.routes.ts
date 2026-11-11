import {
  acceptingJoinSchema,
  declineJoinSchema,
  joinRequestSchema,
  joinRequestsQuerySchema,
} from '@ayoungvest/shared';
import { Router } from 'express';
import type { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created, noContent, ok } from '../../../shared/http/respond.js';
import type { JoinRequestService } from '../application/join-request.service.js';

// Join request routes (PP1.7-S02, PRJ-10, PRJ-11, A-9). Writes need a confirmed email
// (`socialAction`); an id that isn't a UUID is "not found", like any hidden project.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (raw: unknown, code: string) => {
  const id = String(raw);
  if (!UUID.test(id)) throw new NotFoundError(code);
  return id.toLowerCase();
};
const project = (raw: unknown) => uuid(raw, 'PROJECT_NOT_FOUND');
const request = (raw: unknown) => uuid(raw, 'JOIN_REQUEST_NOT_FOUND');

export function joinRequestRoutes(deps: {
  joins: JoinRequestService;
  publicUrl: (key: string) => string;
}): Router {
  const router = Router();
  const { joins } = deps;

  router.get('/projects/:id/my-join-status', requireAuth, async (req, res) => {
    ok(res, await joins.status(req.actor, project(req.params.id)));
  });
  router.post(
    '/projects/:id/join-requests',
    socialAction,
    validate({ body: joinRequestSchema }),
    async (req, res) => {
      const body = req.valid.body as z.output<typeof joinRequestSchema>;
      created(res, await joins.request(req.actor, project(req.params.id), body));
    },
  );
  router.get(
    '/projects/:id/join-requests',
    requireAuth,
    validate({ query: joinRequestsQuerySchema }),
    async (req, res) => {
      const { status } = req.valid.query as z.output<typeof joinRequestsQuerySchema>;
      ok(res, await joins.list(req.actor, project(req.params.id), status, deps.publicUrl));
    },
  );
  router.post('/projects/:id/join-requests/:rid/accept', socialAction, async (req, res) => {
    await joins.accept(req.actor, project(req.params.id), request(req.params.rid));
    noContent(res);
  });
  router.post(
    '/projects/:id/join-requests/:rid/decline',
    socialAction,
    validate({ body: declineJoinSchema }),
    async (req, res) => {
      const { note } = req.valid.body as z.output<typeof declineJoinSchema>;
      await joins.decline(req.actor, project(req.params.id), request(req.params.rid), note);
      noContent(res);
    },
  );
  // D-g (PP1.7-S04): the "Accepting join requests" switch; `closePending` defaults to keep.
  router.put(
    '/projects/:id/accepting-join-requests',
    socialAction,
    validate({ body: acceptingJoinSchema }),
    async (req, res) => {
      const body = req.valid.body as z.output<typeof acceptingJoinSchema>;
      ok(res, await joins.setAccepting(req.actor, project(req.params.id), body));
    },
  );
  router.delete('/projects/:id/join-requests/:rid', socialAction, async (req, res) => {
    await joins.withdraw(req.actor, project(req.params.id), request(req.params.rid));
    noContent(res);
  });
  return router;
}
