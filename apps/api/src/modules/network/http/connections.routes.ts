import { connectionIdParamsSchema, connectionRequestSchema } from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';

import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created, noContent } from '../../../shared/http/respond.js';
import type { ConnectionService } from '../application/connection.service.js';

// Connection request routes (PP1.5-S02, NET-01–03): send (rate-limited, SEC-05), accept,
// decline and withdraw. Lists and notifications come in S03.

type Params = z.infer<typeof connectionIdParamsSchema>;

export function connectionRoutes(deps: {
  connections: ConnectionService;
  requestLimit: RequestHandler[];
}): Router {
  const router = Router();
  const { connections } = deps;

  router.post(
    '/connections/requests',
    socialAction,
    ...deps.requestLimit,
    validate({ body: connectionRequestSchema }),
    async (req, res) => {
      const { addresseeId, note } = req.valid.body as z.infer<typeof connectionRequestSchema>;
      created(res, await connections.request(req.actor.userId!, addresseeId, note));
    },
  );

  for (const action of ['accept', 'decline'] as const) {
    router.post(
      `/connections/requests/:id/${action}`,
      socialAction,
      validate({ params: connectionIdParamsSchema }),
      async (req, res) => {
        await connections[action](req.actor.userId!, (req.valid.params as Params).id);
        noContent(res);
      },
    );
  }

  router.delete(
    '/connections/requests/:id',
    socialAction,
    validate({ params: connectionIdParamsSchema }),
    async (req, res) => {
      await connections.withdraw(req.actor.userId!, (req.valid.params as Params).id);
      noContent(res);
    },
  );

  return router;
}
