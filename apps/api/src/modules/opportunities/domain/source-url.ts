// Source URLs (PP1.10-S01b, D-422). `normalizeSourceUrl` is for duplicate warnings among open and
// draft listings only, never for display or links. `domainMatches` checks a listing's source URL
// against its source's registered domains (C-6, LEG-05, A-3).

const TRACKING = new Set(['fbclid', 'gclid']);

function parseHttp(url: string): URL | null {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed : null;
  } catch {
    return null;
  }
}

const stripWww = (host: string) => (host.startsWith('www.') ? host.slice(4) : host);

/** The lowercase host without `www.` and the port, or null for anything but http(s). */
export function hostOf(url: string): string | null {
  const parsed = parseHttp(url);
  return parsed ? stripWww(parsed.hostname.toLowerCase()) : null;
}

/**
 * The form two links to the same page share: https, lowercase host without `www.`, no default
 * port, fragment or trailing slash, and without `utm_*`, `fbclid` and `gclid`. Other query
 * parameters stay, in their order. The path keeps its case (servers may treat it as meaningful).
 */
export function normalizeSourceUrl(url: string): string {
  const parsed = parseHttp(url);
  if (!parsed) throw new Error('normalizeSourceUrl: not an http(s) URL');
  const port =
    parsed.port && !(parsed.protocol === 'https:' && parsed.port === '443')
      ? `:${parsed.port}`
      : '';
  const kept = [...parsed.searchParams].filter(([name]) => {
    const lower = name.toLowerCase();
    return !lower.startsWith('utm_') && !TRACKING.has(lower);
  });
  const query = kept.length > 0 ? `?${new URLSearchParams(kept).toString()}` : '';
  const path = parsed.pathname.replace(/\/+$/, '');
  return `https://${stripWww(parsed.hostname.toLowerCase())}${port}${path}${query}`;
}

/** True when the URL's host is one of `domains` or a subdomain of one. */
export function domainMatches(url: string, domains: readonly string[]): boolean {
  const host = hostOf(url);
  if (!host) return false;
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}
