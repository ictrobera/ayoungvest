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

S05b fixes them one at a time and records each step's effect here (D-598 Q-3).

## Public objects (PERF-04)

Objects in the public bucket (profile photos) are stored with
`Cache-Control: public, max-age=31536000, immutable`. Every upload gets a new key, so nothing is
ever replaced under the same name. Private files keep their 10-minute signed links and no shared
caching (`cacheControlFor` in `storage.s3.ts`; checked against RustFS in `storage.s3.test.ts`).
Objects uploaded before this change keep no header until they're replaced by a new upload.

The initial JavaScript budget (≤ 250 KB gzip) has been checked by `size-limit` on every PR since
PM0.3-S02.
