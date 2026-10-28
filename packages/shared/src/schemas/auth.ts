import { z } from 'zod';

// Sessions (PP1.1-S03, ACC-04): GET /api/v1/auth/session. Sign-up and sign-in contracts follow
// in S04–S06.

export const userStatuses = [
  'active',
  'suspended',
  'banned',
  'pending_deletion',
  'deleted',
] as const;
export const userRoles = ['member', 'curator', 'moderator', 'admin'] as const;
export const calendars = ['gregorian', 'ethiopian'] as const;

/** The signed-in user as the web app sees it. `displayName` is null until a profile exists. */
export const sessionUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  displayName: z.string().nullable(),
  emailVerified: z.boolean(),
  roles: z.array(z.enum(userRoles)),
  status: z.enum(userStatuses),
  locale: z.string(),
  calendar: z.enum(calendars),
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

/** `user` and `csrfToken` are both null for visitors. */
export const sessionResponseSchema = z.object({
  user: sessionUserSchema.nullable(),
  csrfToken: z.string().nullable(),
});
export type SessionResponse = z.infer<typeof sessionResponseSchema>;
