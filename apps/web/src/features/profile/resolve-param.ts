// Profile addresses (PP1.3-S11, D-257 A-3): `/u/:param` takes user IDs today. Handles can be added
// later by resolving other params here; ID links keep working.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The user ID a `/u/:param` points at, or null when nothing can match (shown as not found). */
export function resolveProfileParam(param: string | undefined): string | null {
  return param && UUID.test(param) ? param.toLowerCase() : null;
}

/** The address of a profile, for links and "Copy profile link". */
export const profilePath = (userId: string) => `/u/${userId}`;
