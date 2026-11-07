import {
  auditEventsQuerySchema,
  type AuditEvent,
  type AuditEventsQuery,
  type AuditVerifyResponse,
} from '@ayoungvest/shared';
import { Router } from 'express';

import { ValidationError } from '../../../shared/application/errors.js';
import { requireAuth } from '../../../shared/http/middleware/require-auth.js';
import { requireRole } from '../../../shared/http/middleware/require-role.js';
import { validate } from '../../../shared/http/middleware/validate.js';
import { ok, page } from '../../../shared/http/respond.js';
import type { AuditService } from '../application/audit.service.js';

// Audit log API (PP1.2-S01, TRS-06): visible to platform admins only. Newest first, keyset on seq.
const encodeCursor = (seq: bigint) => Buffer.from(`s:${seq}`).toString('base64url');

function decodeCursor(cursor: string): bigint {
  const match = /^s:(\d{1,19})$/.exec(Buffer.from(cursor, 'base64url').toString('utf8'));
  if (!match) throw new ValidationError({ 'query.cursor': ['Invalid cursor'] });
  return BigInt(match[1]!);
}

export function auditRoutes(audit: AuditService): Router {
  const router = Router();
  const adminOnly = [requireAuth, requireRole('admin')];

  router.get(
    '/admin/audit-events',
    ...adminOnly,
    validate({ query: auditEventsQuerySchema }),
    async (req, res) => {
      const { cursor, limit, ...filters } = req.valid.query as AuditEventsQuery;
      const result = await audit.list(filters, cursor ? decodeCursor(cursor) : undefined, limit);
      const items: AuditEvent[] = result.items;
      page(res, items, result.nextBeforeSeq === null ? null : encodeCursor(result.nextBeforeSeq));
    },
  );

  router.get('/admin/audit-events/verify', ...adminOnly, async (_req, res) => {
    const check: AuditVerifyResponse = await audit.verifyChain();
    ok(res, check);
  });

  return router;
}
