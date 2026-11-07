import {
  ENTRY_TYPES,
  entryOrderSchema,
  entryParamsSchema,
  entryPatchSchema,
  type EntryType,
} from '@ayoungvest/shared';
import { Router } from 'express';
import type { z } from 'zod';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { created, noContent, ok } from '../../../shared/http/respond.js';
import type { ProfileEntriesService } from '../application/profile-entries.service.js';

// Entry routes (PP1.3-S05, PRF-02), the same four for each type: POST /me/<type>,
// PATCH and DELETE /me/<type>/:id, PUT /me/<type>/order. Owners only (CSRF checked globally).
export function entryRoutes(entries: ProfileEntriesService): Router {
  const router = Router();
  type Params = z.infer<typeof entryParamsSchema>;

  for (const type of Object.keys(ENTRY_TYPES) as EntryType[]) {
    const base = `/me/${type}`;

    router.post(base, requireAuth, async (req, res) => {
      created(res, await entries.create(req.actor.userId!, type, req.body));
    });

    // Before /:id, so "order" isn't taken for an id.
    router.put(
      `${base}/order`,
      requireAuth,
      validate({ body: entryOrderSchema }),
      async (req, res) => {
        const { ids } = req.valid.body as z.infer<typeof entryOrderSchema>;
        await entries.reorder(req.actor.userId!, type, ids);
        noContent(res);
      },
    );

    router.patch(
      `${base}/:id`,
      requireAuth,
      validate({ params: entryParamsSchema, body: entryPatchSchema }),
      async (req, res) => {
        const { id } = req.valid.params as Params;
        const patch = req.valid.body as Record<string, unknown>;
        ok(res, await entries.update(req.actor.userId!, type, id, patch));
      },
    );

    router.delete(
      `${base}/:id`,
      requireAuth,
      validate({ params: entryParamsSchema }),
      async (req, res) => {
        const { id } = req.valid.params as Params;
        await entries.delete(req.actor.userId!, type, id);
        noContent(res);
      },
    );
  }

  return router;
}
