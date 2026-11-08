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
