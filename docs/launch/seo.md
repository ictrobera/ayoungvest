# Evidence: search engines and the designation notice (PP1.14-S04)

Decisions: D-430 (opportunities sitemap), D-593. Requirements: plan T19 (LEG-03), T21 (SEO), PRF-06.

## What search engines may index

| Page | Indexable when | In a sitemap |
|---|---|---|
| `/u/:id` (profile) | public, account active, not deleted, visible to moderation | `/sitemap-profiles.xml`, minus processing-restricted accounts |
| `/projects/:id` | public summary, not a draft, not deleted, visible to moderation | `/sitemap-projects.xml`: published only (archived ones aren't listed) |
| `/opportunities/:id` | open, verified, not under review, not hidden | `/sitemap-opportunities.xml` (P1.10) |

Everything else answers with `X-Robots-Tag: noindex`, so indexing fails closed. `/sitemap.xml` is
the index of the three. Each sitemap is built by the API on request, cached an hour, at most 5,000
URLs, newest first.

`/robots.txt` asks crawlers to skip the admin console, settings, `/api/` and signed-in or link-only
pages, and names the sitemap on the address it was requested from. It's guidance only: those pages
are protected by the API.

## The designation notice (LEG-03)

"AyoungVest doesn’t grant startup designation. Designation comes only from the official StartupET
platform." closes every public page (footer) and every signed-in page. The project editor says
"Publishing a project on AyoungVest doesn’t make it a designated startup. To apply for designation,
use the official StartupET platform." The second sentence becomes a link to StartupET once the
founder supplies its official address (plan Q-29). Copy review on 2026-12-03: no other string implies
designation.

## Checks

- Automated: `apps/api/test/integration/seo.sitemaps.test.ts`, `apps/web/edge/edge.test.ts`,
  `apps/web/src/shared/components/DesignationNotice.test.tsx`, `apps/web/e2e/layouts.spec.ts`.
- After the deploy (Claude): `/robots.txt`, `/sitemap.xml` and the three sitemaps on the live site
  return XML or text, not the app's HTML.
- After the domain (founder): `production-services.md` §1.3–1.4, then submit
  `https://<domain>/sitemap.xml` in Google Search Console (optional; needs the domain verified there).

## Open

- [ ] The StartupET address (Q-29).
- [ ] The `pages.dev` redirect (after the domain).
