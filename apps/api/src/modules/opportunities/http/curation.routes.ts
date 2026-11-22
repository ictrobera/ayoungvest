import {
  curationListQuerySchema,
  curationSaveSchema,
  type CurationOpportunityDto,
  type OpportunityFields,
} from '@ayoungvest/shared';
import { Router } from 'express';
import type { z } from 'zod';

import { NotFoundError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import {
  created,
  decodeCursor,
  encodeCursor,
  noContent,
  ok,
  page,
} from '../../../shared/http/respond.js';
import { fieldsOf, type CurationService } from '../application/curation.service.js';
import type { ListingRecord } from '../application/ports.js';

// Curation routes (PP1.10-S02a; OPP-01, OPP-02, OPP-04): curators and admins list, read, create
// and edit listings and mark them checked. Visitors get 401, members 403 (SEC-01).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE = 50;
const listingId = (raw: unknown) => {
  const id = String(raw);
  if (!UUID.test(id)) throw new NotFoundError('OPPORTUNITY_NOT_FOUND');
  return id.toLowerCase();
};

export function toCurationDto(record: ListingRecord): CurationOpportunityDto {
  return {
    ...fieldsOf(record),
    id: record.id,
    status: record.status,
    verificationStatus: record.verificationStatus,
    verifiedAt: record.verifiedAt?.toISOString() ?? null,
    reviewState: record.reviewState,
    hidden: record.hidden,
    deadlineAt: record.deadlineAt?.toISOString() ?? null,
    lastCheckedAt: record.lastCheckedAt.toISOString(),
    closedAt: record.closedAt?.toISOString() ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

type SaveBody = z.output<typeof curationSaveSchema> & { fields: OpportunityFields };

export function curationRoutes(curation: CurationService): Router {
  const router = Router();
  const staff = [requireAuth, requireRole('curator', 'admin')];

  router.get(
    '/curation/opportunities',
    ...staff,
    validate({ query: curationListQuerySchema }),
    async (req, res) => {
      const { cursor, hidden, stale, ...filter } = req.valid.query as z.output<
        typeof curationListQuerySchema
      >;
      const c = cursor ? decodeCursor(cursor) : null;
      const rows = await curation.list(
        {
          ...filter,
          ...(hidden ? { hidden: hidden === 'true' } : {}),
          stale: stale === 'true',
        },
        c && { at: c.createdAt, id: c.id },
        PAGE + 1,
      );
      const last = rows.length > PAGE ? rows[PAGE - 1] : undefined;
      page(
        res,
        rows.slice(0, PAGE).map(toCurationDto),
        last ? encodeCursor({ createdAt: last.updatedAt, id: last.id }) : null,
      );
    },
  );
  router.get('/curation/opportunities/:id', ...staff, async (req, res) => {
    ok(res, toCurationDto(await curation.get(listingId(req.params.id))));
  });
  router.post(
    '/curation/opportunities',
    ...staff,
    validate({ body: curationSaveSchema }),
    async (req, res) => {
      const id = await curation.save(req.actor, null, req.valid.body as SaveBody);
      created(res, toCurationDto(await curation.get(id)));
    },
  );
  router.patch(
    '/curation/opportunities/:id',
    ...staff,
    validate({ body: curationSaveSchema }),
    async (req, res) => {
      const id = await curation.save(
        req.actor,
        listingId(req.params.id),
        req.valid.body as SaveBody,
      );
      ok(res, toCurationDto(await curation.get(id)));
    },
  );
  router.post('/curation/opportunities/:id/mark-checked', ...staff, async (req, res) => {
    await curation.markChecked(req.actor, listingId(req.params.id));
    noContent(res);
  });
  return router;
}
