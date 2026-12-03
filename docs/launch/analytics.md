# Evidence: analytics (P1.14-S07)

Decision: D-600 (and D-590 Q-4: Plausible Cloud in the EU, once the domain exists). Requirements:
SI-09 (monitoring and analytics), USE-01 (timing the usability funnel).

## State (2026-12-03): built, switched off

The code is in the web app, but **nothing loads or is sent** until the build sets
`VITE_PLAUSIBLE_DOMAIN`. Neither the domain nor the Plausible account exists yet, so the
usability moderator times sessions by hand for now (D-590 Q-4).

## What is counted when it's on

- **Pageviews** on public pages only: `/`, the Marketplace (`/projects`), the Hub
  (`/opportunities`), a listing (`/opportunities/:id`), a public profile (`/u/:id`) and a project
  page (`/projects/:id`). Visitors and members alike.
- **Three funnel events** for USE-01's "sign-up to published project" timing: `signup_completed`
  (the email is verified), `onboarding_completed` (the wizard is finished) and `project_published`
  (a publish, not a visibility change).
- **Never:** admin or settings pages, or any other page; anything about a member whose processing
  is restricted (P1.12). The web asks `GET /me/privacy` once, checks again after five minutes,
  and sends nothing if that check fails.
- **What a request contains:** Plausible's event name, our domain, the page's origin and path with
  every ID replaced by `:id` (`/projects/:id/edit`), and another site's origin as the referrer.
  Never a query string or fragment (verification and deletion links carry tokens there), our own
  pages as referrers, custom properties or user IDs. Plausible sets no cookies.

## How it's built

- `@plausible-analytics/tracker` 0.4.7 from npm (2026-10-28, no dependencies), in its own lazy
  chunk (2.6 kB gzip) that loads only when on. No third-party script, so the CSP's `script-src`
  stays `'self'`. The first load grows by about 1 kB (204.7 of 250 kB).
- `src/features/analytics/`:
  - `paths.ts`: which pages count, and the cleaning;
  - `analytics.ts`: the switch, the lazy tracker, `transformRequest` cleaning every request, and
    the restriction check;
  - `AnalyticsPageviews.tsx`: mounted on the router's root, it counts a pageview when the path
    changes to a public page.
- The events are sent from the verify-email, onboarding and publish success handlers, never
  awaited.
- Tests: the path rules, the switch (off: the tracker is never loaded), the cleaning, the
  restriction check (visitor, member, restricted member, a failed check).

## Switching it on (after the domain and the Plausible account)

1. The founder creates the site in Plausible Cloud (EU), for the domain, after approving the price
   on Plausible's site (D-590 Q-4).
2. Claude opens one PR that adds the endpoint (`https://plausible.io`, or the endpoint's origin
   if `VITE_PLAUSIBLE_ENDPOINT` points elsewhere) to the CSP's `connect-src` in
   `apps/web/edge/security-headers.ts` (D-600 Q-3). Until then, the enforced CSP would block every
   event.
3. The founder sets `VITE_PLAUSIBLE_DOMAIN` (the domain) in Cloudflare Pages → Settings → Variables
   (Production), and redeploys. It's a build-time value, so a redeploy is needed.
4. Check: a visit to `/` shows in Plausible's real-time view, with the path `/`. A visit to
   `/settings` shows nothing.

**Before launch (R6):** the Privacy Notice v1 states the analytics (cookieless, no IDs, EU hosting).
The counsel item on analytics hosting stays open (S07 of the original plan).
