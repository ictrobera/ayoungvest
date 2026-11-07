// Session lifetime (PP1.1-S03, SEC-03): a session ends after 30 days without use. Each use moves
// the end forward, but the row is written at most once a day (a request a day keeps it alive).

const DAY_MS = 24 * 60 * 60 * 1000;

export const SESSION_TTL_MS = 30 * DAY_MS;
export const SESSION_SLIDE_AFTER_MS = DAY_MS;

/** The new expiry for a session used at `now`. */
export function sessionExpiresAt(now: Date): Date {
  return new Date(now.getTime() + SESSION_TTL_MS);
}

/** True when the last recorded use is more than a day old, so this use should be written. */
export function isSessionStale(lastSeenAt: Date, now: Date): boolean {
  return now.getTime() - lastSeenAt.getTime() > SESSION_SLIDE_AFTER_MS;
}

/** Accounts whose sessions end at once: banned, deleted or waiting for deletion (A-2, A-3). */
export function endsSessions(status: string): boolean {
  return status === 'banned' || status === 'deleted' || status === 'pending_deletion';
}
