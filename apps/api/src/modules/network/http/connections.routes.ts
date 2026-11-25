import {
  connectionIdParamsSchema,
  connectionRequestSchema,
  requestsQuerySchema,
  userIdParamsSchema,
  type ConnectionRequestDto,
  type ConnectionStatusDto,
} from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';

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
import type { ConnectionService } from '../application/connection.service.js';
import type { NetworkQueryService } from '../application/network-query.service.js';

// Connection routes (PP1.5-S02, S03; NET-01–03): send (rate-limited, SEC-05), accept, decline,
// withdraw; the request lists, the relationship status, and removing a connection (silent).

type Params = z.infer<typeof connectionIdParamsSchema>;
const PAGE = 20;

export function connectionRoutes(deps: {
  connections: ConnectionService;
  queries: NetworkQueryService;
  requestLimit: RequestHandler[];
  publicUrl: (key: string) => string;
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

  // Read side and removal (PP1.5-S03).
  router.get(
    '/connections/requests',
    requireAuth,
    validate({ query: requestsQuerySchema }),
    async (req, res) => {
      const { direction, cursor } = req.valid.query as z.infer<typeof requestsQuerySchema>;
      const after = cursor ? decodeCursor(cursor) : null;
      const rows = await deps.queries.requests(req.actor.userId!, direction, {
        after: after && { at: after.createdAt, id: after.id },
        limit: PAGE + 1,
      });
      const items: ConnectionRequestDto[] = rows.slice(0, PAGE).map((r) => ({
        id: r.id,
        member: {
          id: r.other.id,
          displayName: r.other.displayName,
          avatarUrl: r.other.avatarKey ? deps.publicUrl(r.other.avatarKey) : null,
        },
        note: r.note,
        ...(r.noteModeration ? { noteModeration: r.noteModeration } : {}),
        status: r.status,
        createdAt: r.createdAt.toISOString(),
        expiresAt: r.expiresAt.toISOString(),
      }));
      const last = rows.length > PAGE ? rows[PAGE - 1] : undefined;
      page(res, items, last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null);
    },
  );

  router.get(
    '/me/connection-status/:userId',
    requireAuth,
    validate({ params: userIdParamsSchema }),
    async (req, res) => {
      const { userId } = req.valid.params as z.infer<typeof userIdParamsSchema>;
      const status: ConnectionStatusDto = await deps.queries.status(req.actor.userId!, userId);
      ok(res, status);
    },
  );

  router.delete(
    '/connections/:userId',
    socialAction,
    validate({ params: userIdParamsSchema }),
    async (req, res) => {
      const { userId } = req.valid.params as z.infer<typeof userIdParamsSchema>;
      await connections.remove(req.actor.userId!, userId);
      noContent(res);
    },
  );

  return router;
}
