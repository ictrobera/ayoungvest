// The short request reference shown to users in error states (PM0.3-S08, D-202). It must stay a
// substring of the full ID the API logs (`reqId`), so support can search for it.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-([0-9a-f])[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * UUID v4 (what the API generates): the first 8 characters, which are random. UUID v7: the last 8,
 * because its first 8 are a timestamp and not unique. Other (client-supplied) IDs: whole when 12
 * characters or fewer, otherwise the first 8.
 */
export function shortReference(id: string): string {
  const uuid = UUID.exec(id);
  if (uuid) return uuid[1] === '7' ? id.slice(-8) : id.slice(0, 8);
  return id.length <= 12 ? id : id.slice(0, 8);
}
