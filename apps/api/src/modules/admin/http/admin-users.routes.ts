import {
  adminUserParamsSchema,
  adminUsersQuerySchema,
  setRolesRequestSchema,
  type AdminUser,
  type AdminUserDetail,
  type AdminUsersQuery,
  type SetRolesRequest,
  type SetRolesResponse,
} from '@ayoungvest/shared';
import { Router } from 'express';
import type { z } from 'zod';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRecentAuth } from '../../../shared/http/middleware/require-recent-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { decodeCursor, encodeCursor, ok, page } from '../../../shared/http/respond.js';
import type { AdminUsersService } from '../application/admin-users.service.js';

// Admin users API (PP1.2-S02, ADM-01): admins and moderators search and view users; only admins
// change roles, after re-entering their password (SEC-03). CSRF is checked for every mutation.
export function adminUsersRoutes(deps: {
  users: AdminUsersService;
  clock: { now(): Date };
}): Router {
  const router = Router();
  const staff = [requireAuth, requireRole('admin', 'moderator')];
  type Params = z.infer<typeof adminUserParamsSchema>;

  router.get(
    '/admin/users',
    ...staff,
    validate({ query: adminUsersQuerySchema }),
    async (req, res) => {
      const { q, role, status, cursor, limit } = req.valid.query as AdminUsersQuery;
      const result = await deps.users.search(
        req.actor,
        { q, role, status },
        cursor ? decodeCursor(cursor) : undefined,
        limit,
      );
      const items: AdminUser[] = result.items;
      page(res, items, result.next ? encodeCursor(result.next) : null);
    },
  );

  router.get(
    '/admin/users/:id',
    ...staff,
    validate({ params: adminUserParamsSchema }),
    async (req, res) => {
      const { id } = req.valid.params as Params;
      const detail: AdminUserDetail = await deps.users.detail(req.actor, id);
      ok(res, detail);
    },
  );

  router.put(
    '/admin/users/:id/roles',
    requireAuth,
    requireRole('admin'),
    requireRecentAuth(deps.clock),
    validate({ params: adminUserParamsSchema, body: setRolesRequestSchema }),
    async (req, res) => {
      const { id } = req.valid.params as Params;
      const { roles, reason } = req.valid.body as SetRolesRequest;
      const result = await deps.users.setRoles(req.actor, id, roles, reason);
      const body: SetRolesResponse = { id: result.id, roles: result.roles };
      ok(res, body);
    },
  );

  return router;
}
