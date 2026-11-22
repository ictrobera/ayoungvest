import {
  curationReasonSchema,
  spotCheckSchema,
  verificationListQuerySchema,
  verifySchema,
  type VerificationRowDto,
} from '@ayoungvest/shared';
import { Router } from 'express';
import type { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { decodeCursor, encodeCursor, noContent, ok, page } from '../../../shared/http/respond.js';
import type { CurationService } from '../application/curation.service.js';
import type { VerificationService } from '../application/verification.service.js';

import { toCurationDto } from './curation.routes.js';

// Verification routes (PP1.10-S03b): curators and admins verify and unverify listings; admins
// list verifications (by curator) and spot-check them.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE = 50;
const idOf = (raw: unknown, code: string) => {
  const id = String(raw);
  if (!UUID.test(id)) throw new NotFoundError(code);
  return id.toLowerCase();
};

export function verificationRoutes(deps: {
  verification: VerificationService;
  curation: CurationService;
}): Router {
  const router = Router();
  const staff = [requireAuth, requireRole('curator', 'admin')];
  const admin = [requireAuth, requireRole('admin')];

  router.post(
    '/curation/opportunities/:id/verify',
    ...staff,
    validate({ body: verifySchema }),
    async (req, res) => {
      const id = idOf(req.params.id, 'OPPORTUNITY_NOT_FOUND');
      await deps.verification.verify(
        req.actor,
        id,
        req.valid.body as z.output<typeof verifySchema>,
      );
      ok(res, toCurationDto(await deps.curation.get(id)));
    },
  );
  router.post(
    '/curation/opportunities/:id/unverify',
    ...staff,
    validate({ body: curationReasonSchema }),
    async (req, res) => {
      const id = idOf(req.params.id, 'OPPORTUNITY_NOT_FOUND');
      const { reason } = req.valid.body as z.output<typeof curationReasonSchema>;
      await deps.verification.unverify(req.actor, id, reason);
      ok(res, toCurationDto(await deps.curation.get(id)));
    },
  );
  router.get(
    '/admin/opportunity-verifications',
    ...admin,
    validate({ query: verificationListQuerySchema }),
    async (req, res) => {
      const { curatorId, cursor } = req.valid.query as z.output<typeof verificationListQuerySchema>;
      const c = cursor ? decodeCursor(cursor) : null;
      const rows = await deps.verification.list(
        curatorId ?? null,
        c && { at: c.createdAt, id: c.id },
        PAGE + 1,
      );
      const last = rows.length > PAGE ? rows[PAGE - 1] : undefined;
      page(
        res,
        rows.slice(0, PAGE).map((r): VerificationRowDto => ({
          id: r.id,
          opportunity: { id: r.opportunityId, title: r.title },
          curator: { id: r.curatorId, displayName: r.curatorName },
          method: r.method,
          note: r.note,
          createdAt: r.createdAt.toISOString(),
          spotCheck: r.spotCheck && {
            result: r.spotCheck.result,
            at: r.spotCheck.at.toISOString(),
          },
        })),
        last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
      );
    },
  );
  router.post(
    '/admin/opportunity-verifications/:id/spot-check',
    ...admin,
    validate({ body: spotCheckSchema }),
    async (req, res) => {
      await deps.verification.spotCheck(
        req.actor,
        idOf(req.params.id, 'VERIFICATION_NOT_FOUND'),
        req.valid.body as z.output<typeof spotCheckSchema>,
      );
      noContent(res);
    },
  );
  return router;
}
