import {
  emailInvitationSchema,
  invitationSchema,
  inviteLookupSchema,
  memberUpdateSchema,
  teamInvitationsQuerySchema,
} from '@ayoungvest/shared';
import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { socialAction } from '../../../shared/http/middleware/social-action.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created, noContent, ok } from '../../../shared/http/respond.js';
import type { TeamService } from '../application/team.service.js';

// Team routes (PP1.7-S05, PRJ-11, PRJ-12, D-321): invitations, the members list and member
// changes. Writes need a confirmed email; ids that aren't UUIDs are "not found".

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (raw: unknown, code: string) => {
  const id = String(raw);
  if (!UUID.test(id)) throw new NotFoundError(code);
  return id.toLowerCase();
};
const project = (raw: unknown) => uuid(raw, 'PROJECT_NOT_FOUND');
const invitation = (raw: unknown) => uuid(raw, 'INVITATION_NOT_FOUND');
const member = (raw: unknown) => uuid(raw, 'MEMBER_NOT_FOUND');

export function teamRoutes(deps: {
  team: TeamService;
  publicUrl: (key: string) => string;
  lookupLimit: RequestHandler[];
  emailInviteLimit: RequestHandler[];
}): Router {
  const router = Router();
  const { team, publicUrl } = deps;

  router.get(
    '/projects/:id/invite-lookup',
    requireAuth,
    ...deps.lookupLimit,
    validate({ query: inviteLookupSchema }),
    async (req, res) => {
      const query = req.valid.query as z.output<typeof inviteLookupSchema>;
      ok(res, await team.lookup(req.actor, project(req.params.id), query, publicUrl));
    },
  );
  router.post(
    '/projects/:id/invitations',
    socialAction,
    validate({ body: invitationSchema }),
    async (req, res) => {
      const body = req.valid.body as z.output<typeof invitationSchema>;
      created(res, await team.invite(req.actor, project(req.params.id), body));
    },
  );
  // Invite by exact email (PP1.9-S05, D-d): always 202 with the same answer.
  router.post(
    '/projects/:id/invitations/by-email',
    socialAction,
    ...deps.emailInviteLimit,
    validate({ body: emailInvitationSchema }),
    async (req, res) => {
      const body = req.valid.body as z.output<typeof emailInvitationSchema>;
      res.status(202).json({
        data: await team.inviteByEmail(req.actor, project(req.params.id), {
          email: body.email,
          permission: body.permission,
          roleTitle: body.roleTitle ?? null,
        }),
      });
    },
  );
  router.get(
    '/projects/:id/invitations',
    requireAuth,
    validate({ query: teamInvitationsQuerySchema }),
    async (req, res) => {
      const { status } = req.valid.query as z.output<typeof teamInvitationsQuerySchema>;
      ok(res, await team.projectInvitations(req.actor, project(req.params.id), status, publicUrl));
    },
  );
  router.delete('/projects/:id/invitations/:iid', socialAction, async (req, res) => {
    await team.revoke(req.actor, project(req.params.id), invitation(req.params.iid));
    noContent(res);
  });
  router.get('/me/invitations', requireAuth, async (req, res) => {
    ok(res, await team.myInvitations(req.actor));
  });
  router.post('/invitations/:iid/accept', socialAction, async (req, res) => {
    ok(res, await team.accept(req.actor, invitation(req.params.iid)));
  });
  router.post('/invitations/:iid/decline', socialAction, async (req, res) => {
    await team.decline(req.actor, invitation(req.params.iid));
    noContent(res);
  });
  router.get('/projects/:id/members', async (req, res) => {
    ok(res, await team.list(req.actor, project(req.params.id), publicUrl));
  });
  router.patch(
    '/projects/:id/members/:userId',
    socialAction,
    validate({ body: memberUpdateSchema }),
    async (req, res) => {
      const body = req.valid.body as z.output<typeof memberUpdateSchema>;
      await team.update(req.actor, project(req.params.id), member(req.params.userId), body);
      noContent(res);
    },
  );
  router.delete('/projects/:id/members/:userId', socialAction, async (req, res) => {
    await team.remove(req.actor, project(req.params.id), member(req.params.userId));
    noContent(res);
  });
  return router;
}
