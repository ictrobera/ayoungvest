import { z } from 'zod';

// Network API contracts (PP1.5): blocks (S01); connections and follows follow in S02–S03.

export const userIdParamsSchema = z.object({ userId: z.string().min(1).max(64) });
export const blocksQuerySchema = z.object({ cursor: z.string().max(200).optional() });

/** One row of `GET /me/blocks`: people I blocked. */
export type BlockedMemberDto = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  blockedAt: string;
};

// Connection requests (PP1.5-S02, NET-01).
export const CONNECTION_NOTE_MAX = 300;
export const connectionRequestSchema = z.object({
  addresseeId: z.string().min(1).max(64),
  note: z
    .string()
    .trim()
    .max(CONNECTION_NOTE_MAX, 'TOO_LONG')
    .transform((value) => value || null)
    .nullable()
    .default(null),
});
export const connectionIdParamsSchema = z.object({ id: z.string().min(1).max(64) });
export type ConnectionRequestResult = { id: string; status: 'pending' | 'accepted' };
