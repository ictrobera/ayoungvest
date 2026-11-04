import { z } from 'zod';

import { limits } from '../constants/limits.js';

// Admin console contracts (PP1.2): the audit log (S01).

const id = z.string().min(1).max(64);

export const auditEventsQuerySchema = z.object({
  actorId: id.optional(),
  targetType: z.string().min(1).max(40).optional(),
  targetId: id.optional(),
  action: z.string().min(1).max(80).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(limits.pagination.maxLimit)
    .default(limits.pagination.defaultLimit),
});
export type AuditEventsQuery = z.infer<typeof auditEventsQuerySchema>;

/** One audit entry as shown to admins. Names are current, looked up when read (null: deleted). */
export const auditEventSchema = z.object({
  seq: z.string(),
  createdAt: z.string(),
  actor: z.object({ id: z.string(), displayName: z.string().nullable() }).nullable(),
  actorRole: z.string(),
  action: z.string(),
  target: z.object({ type: z.string(), id: z.string(), label: z.string().nullable() }),
  reason: z.string().nullable(),
  metadata: z.unknown(),
});
export type AuditEvent = z.infer<typeof auditEventSchema>;

export const auditVerifyResponseSchema = z.object({
  valid: z.boolean(),
  firstBrokenSeq: z.string().optional(),
  checkedCount: z.number().int().nonnegative(),
});
export type AuditVerifyResponse = z.infer<typeof auditVerifyResponseSchema>;
