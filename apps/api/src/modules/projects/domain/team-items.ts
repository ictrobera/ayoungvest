// Join requests, invitations and ownership offers over time (PP1.7-S01, D-b, D-c, D-e, A-2). Each
// is pending until answered or until it expires; "expired" is derived from the time, never stored
// for requests and invitations, so an expired item stops counting the moment it expires. Expired
// and answered items stay listed for TEAM_HISTORY_RETENTION_DAYS, then the daily job removes them.

const DAY_MS = 86_400_000;
const addDays = (at: Date, days: number) => new Date(at.getTime() + days * DAY_MS);

export type TeamItemRules = {
  joinExpiryDays: number;
  invitationExpiryDays: number;
  offerExpiryDays: number;
  declineCooldownDays: number;
  reminderDays: number;
  historyDays: number;
};

type Item = { status: string; createdAt: Date };
export type TeamItemKind = 'join' | 'invitation' | 'offer';

const expiryDays = (kind: TeamItemKind, rules: TeamItemRules) =>
  kind === 'join'
    ? rules.joinExpiryDays
    : kind === 'invitation'
      ? rules.invitationExpiryDays
      : rules.offerExpiryDays;

export const expiresAt = (kind: TeamItemKind, item: Item, rules: TeamItemRules) =>
  addDays(item.createdAt, expiryDays(kind, rules));

/** Pending and not yet expired: the only state that counts, blocks a new item or can be answered. */
export const isOpen = (kind: TeamItemKind, item: Item, now: Date, rules: TeamItemRules) =>
  item.status === 'pending' && now < expiresAt(kind, item, rules);

/** The status people see: a pending item past its time reads "expired" (D-e). */
export function shownStatus(kind: TeamItemKind, item: Item, now: Date, rules: TeamItemRules) {
  return item.status === 'pending' && !isOpen(kind, item, now, rules) ? 'expired' : item.status;
}

/** The unique key held while pending: one open request or invitation per person, one offer per project. */
export const activeKey = (projectId: string, userId?: string) =>
  userId ? `${projectId}:${userId}` : projectId;

/**
 * D-b: after a decline, the same member waits JOIN_DECLINE_COOLDOWN_DAYS before asking again; the
 * answer is when they may. Expiry and withdrawal start no wait (D-e).
 */
export function cooldownUntil(
  requests: readonly { status: string; respondedAt: Date | null }[],
  now: Date,
  rules: TeamItemRules,
): Date | null {
  let until: Date | null = null;
  for (const r of requests) {
    if (r.status !== 'declined' || !r.respondedAt) continue;
    const end = addDays(r.respondedAt, rules.declineCooldownDays);
    if (now < end && (!until || end > until)) until = end;
  }
  return until;
}

/** D-e: the owner is reminded once, JOIN_EXPIRY_REMINDER_DAYS before a request expires. */
export function reminderDue(
  request: Item & { reminderSentAt: Date | null },
  now: Date,
  rules: TeamItemRules,
) {
  const end = expiresAt('join', request, rules);
  return (
    isOpen('join', request, now, rules) &&
    !request.reminderSentAt &&
    now >= addDays(end, -rules.reminderDays)
  );
}

/** Answered or expired items leave the lists this long after they ended (D-e). */
export function historyEnded(
  kind: TeamItemKind,
  item: Item & { respondedAt: Date | null },
  now: Date,
  rules: TeamItemRules,
) {
  if (isOpen(kind, item, now, rules)) return false;
  const ended = item.status === 'pending' ? expiresAt(kind, item, rules) : item.respondedAt;
  return !!ended && now >= addDays(ended, rules.historyDays);
}
