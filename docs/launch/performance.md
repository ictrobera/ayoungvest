# Evidence: performance (P1.14-S05)

Decision: D-598. Requirements: PERF-01 (LCP ≤ 3 s on mobile with slow 3G), PERF-04 (initial JS ≤
250 KB gzip, compressed and lazy images, immutable caching of public objects).

## How it's measured (PERF-01)

`.github/workflows/lighthouse.yml` runs on Mondays at 09:00 UTC and by hand, never on pull requests
(D-519). It starts the browser tests' stack on the runner (the seeded test database, the API and
worker, and the production web build on `vite preview`, with the S02 headers). Then
`@lhci/cli` 0.16.1 (Lighthouse 13.6.0) runs three times on each page:

- `/` as a visitor;
- `/home` and `/opportunities` with a member's session cookie.

**Profile:** Lighthouse's default mobile emulation, 150 ms round trip, 1.6 Mbps and the CPU slowed
4×. Lighthouse called this "slow 3G" before renaming it "slow 4G", and it is PERF-01's "slow 3G"
(D-598 Q-1). Chrome DevTools' "Slow 3G" (400 ms, 400 kbps) is much slower.

**Thresholds** (`apps/web/lighthouserc.cjs`), on the median of the three runs: LCP ≤ 3,000 ms and
CLS ≤ 0.1. A miss fails the run and opens or comments on one issue labelled `performance`. The
reports are kept 90 days as an artifact.

## Baseline (2026-12-03, before any fix)

Lighthouse 13.6.0, Chrome 156 headless, the local stack as above, median of 3:

| Page | Default mobile profile | DevTools "Slow 3G" |
|---|---|---|
| `/` (visitor) | LCP 0.75 s, CLS 0 | LCP 2.0 s, CLS 0 |
| `/home` (member) | **LCP 5.15 s**, CLS 0–0.378 | **LCP 16.3 s**, CLS 0–0.323 |
| `/opportunities` | member: **LCP 4.66 s**, CLS 0.052 | visitor: LCP 2.0 s, CLS 0.069 |

The signed-in pages miss PERF-01. On `/home`:

- the request chain is the page, then about 90 JavaScript chunks, then `GET /auth/session`, then the
  feed and the picks;
- the largest paint is a small paragraph far down the feed;
- the page loads 455 KB in all (about 9 s at DevTools' 400 kbps);
- the layout shifts when the banner and picks arrive.

## The fixes, one at a time (S05b, D-598 Q-3)

Same method, median of 3, default mobile profile (the `/` collection is the same in every row:
0.75 s, CLS 0):

| Step | `/home` | `/opportunities` (member) |
|---|---|---|
| Before (remeasured) | LCP 5.14 s, CLS 0 | LCP 4.20 s, CLS 0.052 (max 0.093) |
| A: the session request starts at app start (`main.tsx`), not when the guard renders | LCP 5.17 s | LCP 4.40 s |
| B: a `/home` route loader starts the feed and picks requests during navigation | **LCP 0.75 s**, CLS 0 | 4.70 s |
| C: an `/opportunities` loader starts the list and a member's preference the same way | 0.76 s, CLS 0 | **LCP 0.75 s, CLS 0** |

Step A alone changed nothing: the feed still waited for the page's chunk and the session before it
was even asked for. Once its requests start with the navigation (B, C), the largest paint no longer
waits on a chain of requests. Both pages now meet PERF-01. So the planned fourth step, grouping
vendor code into fewer chunks, isn't needed, and the build is left as it was. The prefetches add
1.8 kB gzip to the first load (201.8 → 203.6 kB of the 250 kB budget). Lighthouse simulates the
network from the requests it sees, so these are its estimates, not field measurements.

## By hand for Gate A (A9, 2026-12-10, D-631)

Actions is blocked by billing, so `lighthouse.yml`'s steps ran by hand on the development machine:
the same seeded test database (Postgres 17.11, Mailpit, RustFS, as in the workflow), the API with
`APP_ENV=test`, the production web build of `slice/pp1.14-mnt01` on `vite preview`, `@lhci/cli`
0.16.1 (Lighthouse 13.6.0), Chrome 156, `lighthouserc.cjs` unchanged. Medians of 3:

| Page | LCP (median; the three runs) | CLS (median) | PERF-01 |
|---|---|---|---|
| `/` (visitor) | 0.76 s (0.76, 0.76, 3.65) | 0 | met |
| `/home` (member) | 0.76 s (0.76, 0.76, 5.31) | 0 | met |
| `/opportunities` (member) | 0.76 s (0.76, 0.76, 4.81) | 0 | met |

`lhci assert` passed. The slow run of each page is Lighthouse's simulated estimate only: its
observed LCP was the same as the fast runs' (about 0.64 s, the same element), which is why the
thresholds use the median.

**Found: the workflow never checked `/`.** `lhci collect` clears earlier results unless given
`--additive`, so the members' collect erased the visitor's, and `lhci assert` saw 2 pages, not 3.
Fixed in `lighthouse.yml` (D-631); the run above is with the fix (3 pages, 9 runs).

**What differs from the workflow:** the machine (not GitHub's runner), Node 26 (CI uses 24), and
the database URLs from `apps/api/.env` instead of the workflow's. These are local numbers like the
baseline above, not field data. The first `lighthouse.yml` run after billing is fixed confirms
them.

## From Actions on `main` (2026-12-23, Y11, D-684)

`lighthouse.yml` by hand from Actions on `main` (`72e35f3`, run 51323717092), after the free
minutes reset (D-644): the assertions pass. Median of 3 runs: LCP 0.76 s and CLS 0 on `/`,
`/home` and `/opportunities`. This confirms A9's hand run.

## The prerendered landing (S05b, D-599)

`npm run build -w @ayoungvest/web` runs
`scripts/prerender-landing.ts` after `vite build`. It renders the public layout with the landing
page (`src/prerender/landing.tsx`) in English, light theme, as a visitor, into the shell's
`<div id="root">` as `dist/landing.html` (the landing about 13 KB). The site's `.htaccess` serves
it for `/` to visitors (Y5, D-666; Cloudflare Pages' `functions/index.ts` did until Y11); members
(a session cookie) get the plain shell, because the app sends them to `/home`. Every other path, and the service worker, keep the
plain shell. The app renders over the prerendered HTML only once its router, the session and the
English strings are ready (three seconds at most), so the page doesn't flash a loading state.
Crawlers and link previews now see the landing's text at `/`.

## Public objects (PERF-04)

Public files (profile photos) are served with `Cache-Control: public, max-age=31536000, immutable`.
Every upload gets a new key, so nothing is ever replaced under the same name. Private files keep
their 10-minute signed links and no shared caching (`cacheControlFor` in `storage.common.ts`, used
by the disk adapter and its /files route; checked in `storage.contract.test.ts`).

The initial JavaScript budget (≤ 250 KB gzip) has been checked by `size-limit` on every PR since
PM0.3-S02.
