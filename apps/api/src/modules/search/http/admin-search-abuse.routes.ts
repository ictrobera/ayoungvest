import type { SearchAbuseRowDto } from '@ayoungvest/shared';
import { Router } from 'express';
import { z } from 'zod';

import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { decodeCursor, encodeCursor, page } from '../../../shared/http/respond.js';
import type { SearchAbuseLog } from '../application/search-abuse.js';

// GET /admin/search-abuse (PP1.9-S02, D-e, D-i): who hit the search limits, newest first, 50 at a
// time, for admins only (S11 shows it; P1.11 acts on it). IPs appear only as hashes.

const PAGE = 50;
const query = z.object({ cursor: z.string().max(200).optional() });

export function adminSearchAbuseRoutes(abuse: SearchAbuseLog): Router {
  const router = Router();
  router.get(
    '/admin/search-abuse',
    requireAuth,
    requireRole('admin'),
    validate({ query }),
    async (req, res) => {
      const { cursor } = req.valid.query as z.infer<typeof query>;
      const c = cursor ? decodeCursor(cursor) : null;
      const rows = await abuse.list(c && { at: c.createdAt, id: c.id }, PAGE + 1);
      const last = rows.length > PAGE ? rows[PAGE - 1] : undefined;
      page(
        res,
        rows.slice(0, PAGE).map((r): SearchAbuseRowDto => ({
          ...r,
          windowStart: r.windowStart.toISOString(),
          lastHitAt: r.lastHitAt.toISOString(),
        })),
        last ? encodeCursor({ createdAt: last.lastHitAt, id: last.id }) : null,
      );
    },
  );
  return router;
}
