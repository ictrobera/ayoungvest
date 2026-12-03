// What analytics may see of a URL (PP1.14-S07, SI-09, D-600 Q-2): paths only, with IDs replaced,
// never a query string or fragment (verification and deletion links carry tokens there).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The path with IDs as `:id`: UUID segments, and the profile handle or ID after `/u/`. */
export function cleanPath(pathname: string): string {
  const parts = pathname
    .split('/')
    .map((part, i, all) =>
      UUID.test(part) || (all[i - 1] === 'u' && i === 2 && part !== '') ? ':id' : part,
    );
  const path = parts.join('/');
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

/** The public pages counted as pageviews, as their clean path; null for every other page. */
export function pageviewPath(pathname: string): string | null {
  const path = cleanPath(pathname);
  const PUBLIC = [
    '/',
    '/projects',
    '/opportunities',
    '/opportunities/:id',
    '/u/:id',
    '/projects/:id',
  ];
  return PUBLIC.includes(path) ? path : null;
}

/** A clean absolute URL for an event or pageview: the origin and the clean path, nothing else. */
export function cleanUrl(href: string): string {
  const url = new URL(href);
  return `${url.origin}${cleanPath(url.pathname)}`;
}

/** Only another site's origin is kept as the referrer; our own pages are never sent. */
export function cleanReferrer(referrer: string | null | undefined, origin: string): string | null {
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    return url.origin === origin ? null : url.origin;
  } catch {
    return null;
  }
}
