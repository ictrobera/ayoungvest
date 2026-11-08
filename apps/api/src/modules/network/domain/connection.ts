// Connection request rules (PP1.5-S02, NET-01–03, your P1.5 decisions, A-3, A-8). One row per
// pair. A decline is silent: until the request expires (30 days after sending), the requester sees
// "pending" whether the other person declined or never answered. A request re-sent within 90 days
// of a decline is held: kept, but never shown to or notified to the other person.

export type ConnectionStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'removed';

export type ConnectionRow = {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: ConnectionStatus;
  held: boolean;
  createdAt: Date;
  declinedAt: Date | null;
  requesterFollowOptOut: boolean;
  addresseeFollowOptOut: boolean;
};

export type ConnectionRules = {
  expiryDays: number;
  cooldownDays: number;
  pendingLimit: number;
  dailyLimit: number;
  dailyWindowHours: number;
};

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export const expiresAt = (row: Pick<ConnectionRow, 'createdAt'>, rules: ConnectionRules) =>
  new Date(row.createdAt.getTime() + rules.expiryDays * DAY_MS);

/** What the requester sees as "pending": unanswered, declined or held, until it expires. */
export const isLiveForRequester = (row: ConnectionRow, now: Date, rules: ConnectionRules) =>
  (row.status === 'pending' || row.status === 'declined') && now < expiresAt(row, rules);

/** What the other person sees and can answer: not held, not declined, not expired (A-8). */
export const isVisibleToAddressee = (row: ConnectionRow, now: Date, rules: ConnectionRules) =>
  row.status === 'pending' && !row.held && now < expiresAt(row, rules);

/** A re-send by the same requester within the cooldown after a decline is held. */
export const isCoolingDown = (
  row: ConnectionRow,
  requesterId: string,
  now: Date,
  rules: ConnectionRules,
) =>
  row.requesterId === requesterId &&
  row.declinedAt !== null &&
  now.getTime() < row.declinedAt.getTime() + rules.cooldownDays * DAY_MS;

export type LimitCounts = {
  /** Live outgoing requests, declined and held included (A-3). */
  pending: number;
  /** Requests sent in the window, withdrawn included; the oldest one's time. */
  sentInWindow: number;
  oldestInWindow: Date | null;
};

export type LimitResult =
  | { ok: true }
  | { ok: false; code: 'CONNECTION_PENDING_LIMIT' }
  | { ok: false; code: 'CONNECTION_DAILY_LIMIT'; retryAt: Date };

/** NET-03: 50 live outgoing requests; 20 new requests in a rolling 24 hours. */
export function evaluateLimits(counts: LimitCounts, rules: ConnectionRules): LimitResult {
  if (counts.pending >= rules.pendingLimit) return { ok: false, code: 'CONNECTION_PENDING_LIMIT' };
  if (counts.sentInWindow >= rules.dailyLimit) {
    const oldest = counts.oldestInWindow ?? new Date();
    const retryAt = new Date(oldest.getTime() + rules.dailyWindowHours * HOUR_MS);
    return { ok: false, code: 'CONNECTION_DAILY_LIMIT', retryAt };
  }
  return { ok: true };
}

export const windowStart = (now: Date, rules: ConnectionRules) =>
  new Date(now.getTime() - rules.dailyWindowHours * HOUR_MS);
export const expiryStart = (now: Date, rules: ConnectionRules) =>
  new Date(now.getTime() - rules.expiryDays * DAY_MS);
