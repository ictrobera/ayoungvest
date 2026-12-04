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

// Admin users and roles (S02).

export const platformRoleSchema = z.enum(['member', 'curator', 'moderator', 'admin']);
export type PlatformRole = z.infer<typeof platformRoleSchema>;

export const userStatusSchema = z.enum([
  'active',
  'suspended',
  'banned',
  'pending_deletion',
  'deleted',
]);

export const adminUsersQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  role: platformRoleSchema.optional(),
  status: userStatusSchema.optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(limits.pagination.maxLimit)
    .default(limits.pagination.defaultLimit),
});
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;

/** `email` is null for moderators (D-252) and for accounts without an address. */
export const adminUserSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  displayName: z.string().nullable(),
  roles: z.array(platformRoleSchema),
  status: userStatusSchema,
  emailVerified: z.boolean(),
  createdAt: z.string(),
});
export type AdminUser = z.infer<typeof adminUserSchema>;

export const adminUserDetailSchema = adminUserSchema.extend({
  lastActiveAt: z.string().nullable(),
  counts: z.object({
    auditActionsOnUser: z.number().int().nonnegative(),
    auditActionsByUser: z.number().int().nonnegative(),
  }),
});
export type AdminUserDetail = z.infer<typeof adminUserDetailSchema>;

export const adminUserParamsSchema = z.object({ id });

export const setRolesRequestSchema = z.object({
  roles: z.array(platformRoleSchema).max(4),
  reason: z.string().trim().min(5).max(500),
});
export type SetRolesRequest = z.infer<typeof setRolesRequestSchema>;

export const setRolesResponseSchema = z.object({
  id: z.string(),
  roles: z.array(platformRoleSchema),
});
export type SetRolesResponse = z.infer<typeof setRolesResponseSchema>;

// System status for admins (S04, D-253, D-254).

export const systemStatusSchema = z.object({
  /** Outbox events that failed 10 times and are no longer retried (D-180). */
  deadLetteredEvents: z.number().int().nonnegative(),
  /** Data-subject requests still open past their due date (PP1.13-S02c): the admin home warning. */
  overdueDataRequests: z.number().int().nonnegative(),
});
export type SystemStatus = z.infer<typeof systemStatusSchema>;

/** POST /admin/system/test-error (PP1.14-S00b, D-172, D-592): false when error tracking is off. */
export const systemTestErrorResponseSchema = z.object({ reported: z.boolean() });
export type SystemTestErrorResponse = z.infer<typeof systemTestErrorResponseSchema>;
