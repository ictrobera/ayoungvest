import { z } from 'zod';

import type { NotificationType } from '../notifications/types.js';

// Notifications API contracts (PP1.4-S02, NOT-01, COM-02, D-c, D-d).

export const notificationsQuerySchema = z.object({
  cursor: z.string().max(200).optional(),
  unreadOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export const notificationParamsSchema = z.object({ id: z.string().min(1).max(64) });
export const undoReadAllSchema = z.object({ undoToken: z.string().min(1).max(64) });

export type NotificationActor = { id: string; displayName: string; avatarUrl: string | null };
export type NotificationTargetView = {
  type: string;
  id: string;
  label?: string;
  excerpt?: string;
  href: string;
};

/** One row of `GET /notifications`. Removed accounts are `null` ("Someone"). */
export type NotificationItem = {
  id: string;
  type: NotificationType;
  urgent: boolean;
  /** Up to 2, newest first; blocked people are left out (A-2). */
  actors: (NotificationActor | null)[];
  actorCount: number;
  target: NotificationTargetView | null;
  /** False when the target was removed, or its feature isn't built yet (A-3). */
  targetAvailable: boolean;
  /** The target was removed (or the viewer may no longer see it): "no longer available". */
  targetRemoved: boolean;
  data: Record<string, string | number | boolean>;
  readAt: string | null;
  /** Arrived before the list was last opened (the badge no longer counts it). */
  seen: boolean;
  createdAt: string;
  lastActivityAt: string;
};

export type NotificationsPage = { data: NotificationItem[]; nextCursor: string | null };
export type ReadAllResult = { undoToken: string | null; count: number };
