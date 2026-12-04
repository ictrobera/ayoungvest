import type { PagesFunction } from '../apps/web/edge/pages';
import { withSecurityHeaders } from '../apps/web/edge/security-headers';

// Every Function response gets the web's security headers (PP1.14-S02, D-595 Q-1): Cloudflare
// applies `_headers` only to static files, so the link-preview pages, robots.txt and the sitemaps
// would have none. The `/api/*` relay keeps the API's own headers (its CSP is stricter).
export const onRequest: PagesFunction = async ({ request, next }) => {
  const response = await next();
  return new URL(request.url).pathname.startsWith('/api/')
    ? response
    : withSecurityHeaders(response);
};
