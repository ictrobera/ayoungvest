import { createAppealSchema, type CreateAppealInput } from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';

import { validate } from '../../../shared/http/middleware/validate.js';
import { created, ok } from '../../../shared/http/respond.js';
import type { AppealService } from '../application/appeal.service.js';

// Appeals (PP1.11-S06a; TRS-05; D-491): signed in by the action's id, or signed out with the link
// token (suspended or banned people can't sign in). The context is never cached. Both are limited
// by IP, since the token path has no account.

const contextQuery = z
  .object({
    actionId: z.string().min(1).max(64).optional(),
    token: z.string().min(20).max(200).optional(),
  })
  .refine((v) => (v.actionId === undefined) !== (v.token === undefined), {
    path: ['actionId'],
    message: 'REQUIRED',
  });

export function appealRoutes(deps: { appeals: AppealService; limit: RequestHandler[] }): Router {
  const router = Router();
  router.get(
    '/appeals/context',
    ...deps.limit,
    validate({ query: contextQuery }),
    async (req, res) => {
      const query = req.valid.query as z.infer<typeof contextQuery>;
      res.set('Cache-Control', 'no-store');
      ok(res, await deps.appeals.context({ userId: req.actor.userId, ...query }));
    },
  );
  router.post(
    '/appeals',
    ...deps.limit,
    validate({ body: createAppealSchema }),
    async (req, res) => {
      const input = req.valid.body as CreateAppealInput;
      // The token path stands alone: a session (if any) never adds to it.
      const userId = input.token ? null : req.actor.userId;
      created(res, await deps.appeals.create({ userId }, input));
    },
  );
  return router;
}
