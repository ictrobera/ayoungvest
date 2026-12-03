// Finding a project for Admin → Settings → Team caps (PP1.13-S05b, D-584 answer 9): a pasted
// project link (`…/projects/<id>`, also its team or edit page, from any host) or a bare ID.

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const BARE = new RegExp(`^${UUID}$`, 'i');
const IN_PATH = new RegExp(`/projects/(${UUID})(?:[/?#]|$)`, 'i');

/** The project ID in the input, lower-cased, or null when there is none. */
export function projectIdFrom(input: string): string | null {
  const text = input.trim();
  if (BARE.test(text)) return text.toLowerCase();
  return IN_PATH.exec(text)?.[1]?.toLowerCase() ?? null;
}
