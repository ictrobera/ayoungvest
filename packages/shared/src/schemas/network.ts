import { z } from 'zod';

import type { ModerationNoticeDto } from './moderation.js';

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

// Request lists and relationship status (PP1.5-S03).
export const requestsQuerySchema = z.object({
  direction: z.enum(['incoming', 'outgoing']),
  cursor: z.string().max(200).optional(),
});
export type MemberSummaryDto = { id: string; displayName: string; avatarUrl: string | null };
/** Outgoing requests read "pending" until they expire, declined or not (silent decline). */
export type ConnectionRequestDto = {
  id: string;
  member: MemberSummaryDto;
  note: string | null;
  /**
   * On the writer's own outgoing request whose note moderators hid or removed (PP1.11-S02c,
   * D-461); a removed note comes as null. The recipient sees the request without the note.
   */
  noteModeration?: ModerationNoticeDto;
  status: 'pending' | 'expired';
  createdAt: string;
  expiresAt: string;
};
export type ConnectionStatusDto = {
  status: 'none' | 'pending_outgoing' | 'pending_incoming' | 'connected' | 'expired_outgoing';
  following: boolean;
  followsYou: boolean;
  /** Set while a request is pending either way (to withdraw, accept or decline it). */
  requestId: string | null;
};

// Connections lists, counts and follows (PP1.5-S04).
export const pageQuerySchema = z.object({ cursor: z.string().max(200).optional() });
export const followParamsSchema = z.object({
  targetType: z.enum(['user', 'project', 'organization']),
  targetId: z.string().min(1).max(64),
});
export type NetworkCountsDto = { connections: number; followers: number };
export type MutualConnectionsDto = { total: number; members: MemberSummaryDto[] };
export type FollowerDto = MemberSummaryDto & { following: boolean; connected: boolean };
