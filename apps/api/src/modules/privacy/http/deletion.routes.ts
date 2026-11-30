import {
  deletionCancelSchema,
  deletionConfirmSchema,
  deletionRequestSchema,
  type DeletionRequestInput,
} from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { noContent, ok } from '../../../shared/http/respond.js';
import type { AccountDeletionService } from '../application/account-deletion.service.js';

// Account deletion (PP1.12-S03a; PRF-08): the preview and the request need a session, the request
// also the password re-entered within 10 minutes; the email link works signed out (CSRF
// allow-listed, limited per token and IP, like the password reset link); so does the cancel link.

export function deletionRoutes(deps: {
  deletion: AccountDeletionService;
  recentAuth: RequestHandler;
  linkLimit: RequestHandler[];
}): Router {
  const router = Router();
  router.get('/me/account/deletion-preview', requireAuth, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    ok(res, await deps.deletion.preview(req.actor.userId!));
  });
  router.post(
    '/me/account/delete-request',
    requireAuth,
    deps.recentAuth,
    validate({ body: deletionRequestSchema }),
    async (req, res) => {
      await deps.deletion.request(req.actor.userId!, req.valid.body as DeletionRequestInput);
      res.status(202).json({ data: { emailSent: true } });
    },
  );
  router.post(
    '/account/delete-confirm',
    validate({ body: deletionConfirmSchema }), // first: the limit keys on the valid token
    ...deps.linkLimit,
    async (req, res) => {
      ok(res, await deps.deletion.confirm((req.valid.body as { token: string }).token));
    },
  );
  // The cancel link (S03b): from the email or the sign-in answer; signed out, as the confirm link.
  router.post(
    '/account/delete-cancel',
    validate({ body: deletionCancelSchema }),
    ...deps.linkLimit,
    async (req, res) => {
      await deps.deletion.cancel((req.valid.body as { token: string }).token);
      noContent(res);
    },
  );
  return router;
}
