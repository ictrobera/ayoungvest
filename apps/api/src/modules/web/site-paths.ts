// The site's paths the API answers on Yegara (PP1.14-Y5, D-666), in the form LiteSpeed's
// `RewriteRule` takes them (relative to the site's root). The web build writes the same rules into
// public_html/.htaccess (apps/web/edge/htaccess.ts); `tools/ci/check-htaccess.mjs` fails when the
// built file and this list differ. No imports, so that check can load it as it stands.
export const SITE_REWRITES: readonly (readonly [pattern: string, target: string])[] = [
  ['^robots\\.txt$', '/api/v1/web/robots.txt'],
  ['^sitemap\\.xml$', '/api/v1/sitemaps/index.xml'],
  ['^sitemap-(profiles|projects|opportunities)\\.xml$', '/api/v1/sitemaps/$1.xml'],
  ['^(u|projects|opportunities)/([0-9a-fA-F-]{36})/?$', '/api/v1/web/pages/$1/$2'],
];
