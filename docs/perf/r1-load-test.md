# R1 load test, local (P1.14-S08)

Decision: D-601. Requirements: PERF-02 (API p95 < 500 ms), PERF-03 (search p95 < 2 s), SCAL-01.
Plan task T3. This is the **local, early** run (D-589): one machine runs Postgres, Redis, the API
and the load generator together, so the numbers point to slow requests. They don't measure the
pilot's capacity; that is the paid staging campaign with 1,000 users before Gate B.

## How to run it

```sh
npm run infra:up                       # Postgres and Redis (docker compose)
npm run build -w @ayoungvest/shared
npm run build -w @ayoungvest/api
npm run load:setup                     # ayoungvest_load: migrate, seed (several minutes), index
npm run load:run                       # the API on :3000 against it, then k6; about 7 minutes
npm run load:drop                      # when done
```

- **Data** (`apps/api/scripts/load-seed.ts`, deterministic, synthetic): 10,000 users (half with
  public profiles), 50,000 accepted connections, 3,000 published projects (70% public summary),
  200,000 posts over 90 days, 500,000 likes, and 1,000 opportunities published through the Hub's
  own services (half verified). It all lives in its own database, `ayoungvest_load`; the test and
  development databases are untouched (D-601 Q-3).
- **Accounts:** `load-0001` to `load-0200@example.com` sign in with a local-only password
  (`LOAD_PASSWORD`); `load-0001` is also an admin.
- **The API** runs from `apps/api/dist` with no job workers. Every rate limit is raised, except
  sign-in's per-email rule (D-601 Q-4).
- **k6** (`grafana/k6` 2.4.0, pinned by digest, in Docker; `load/k6/scenarios.js`):
  - 100 virtual members ramp up over 1 minute and stay 4 minutes, then ramp down. Each signs in
    once and repeats: the session, the feed, a people search, a profile from its results, a
    project search, a project, the Hub, a listing; the admin also opens the metrics. Think time is
    1–3 s.
  - A last scenario sends 11 wrong passwords for one account: the 11th must be 429.
  - Thresholds: p95 < 500 ms for API requests, < 2 s for searches (people, projects, the Hub).
    They're reported, not gating (D-601 Q-1). The full summary is in `load/results/summary.json`
    (not committed).

## Results (2026-12-04)

The development machine runs Postgres 17, Redis 7, the API (one Node 26 process, no job workers) and
k6 together, on Linux. Data as above, after `load:setup`. Each run is 5.5 minutes of load.

**At 100 virtual users** (about 62 requests a second, 22,319 requests, 0.05% failed: the 11
deliberate wrong passwords):

| Request | p95 (ms) | max (ms) |
|---|---|---|
| `GET /auth/session` | 476 | 1,020 |
| `POST /auth/sign-in` | 214 | 389 |
| `GET /feed` | 803 | 1,624 |
| `GET /profiles/:id` | 637 | 1,154 |
| `GET /projects/:id` | 757 | 1,389 |
| `GET /opportunities/:id` | 415 | 929 |
| `GET /admin/metrics` (30 days) | 1,009 | 1,246 |
| `GET /search/people` (search) | 1,637 | 2,425 |
| `GET /search/projects` (search) | 1,119 | 1,991 |
| `GET /opportunities` (search) | 886 | 1,553 |
| **All API requests** (target < 500) | **632, missed** | |
| **All searches** (target < 2,000) | **1,360, met** | |

**At 25 virtual users** (about 19 requests a second, 6,995 requests):

| Request | p95 (ms) |
|---|---|
| `GET /auth/session` | 13 |
| `GET /feed` | 25 |
| `GET /profiles/:id`, `/projects/:id`, `/opportunities/:id` | 7–9 |
| `GET /admin/metrics` | 99 |
| `GET /search/people` | 271 |
| `GET /search/projects` | 112 |
| `GET /opportunities` | 55 |
| **All API requests** | **18, met** |
| **All searches** | **243, met** |

**What this says:**

- **The queries are fast on full-size data.** At 25 users every page request is under 100 ms at
  p95. The slowness at 100 users is waiting, not work: even `GET /auth/session`, which does almost
  nothing, reaches 476 ms. At about 62 requests a second, one API process on a machine that also
  runs Postgres, Redis and k6 keeps requests waiting. How many requests one production instance serves, and so how
  many instances the pilot needs, is the staging campaign's question (before Gate B), on separate
  machines.
- **People search is the heaviest request** (271 ms at p95 with no queueing; trigram and full-text
  matching over 10,000 profiles). It's the first candidate if search needs work, in its own slice.
- **Sign-in stays protected during the run:** five wrong passwords lock the account (429
  `SIGN_IN_LOCKED`, ACC-04), and the 11th try meets the per-email limit (429 `RATE_LIMITED`).
- **Proposed (for Sabona to decide):** no fix slice from this run. PERF-02's 500 ms is met at 25
  users, and the capacity number comes from staging.

**Found while building the tooling (not app bugs):**

- The Hub searches its own index, which the worker fills from outbox events. The seed runs without
  a worker, so `load-seed.ts` now indexes the listings itself. A run before that fix measured an
  empty Hub; its numbers aren't used.
- The first complete run crossed a system clock change, which produced impossible maximums
  (about 53,000 s). It was discarded and rerun.

## People search (PP1.14-S10, 2026-12-05, D-605)

- **The 271 ms came mostly from the data.** Every seeded profile was named `Load User N` and k6
  searched for `Load User <n>`, so the typo match (trigram `<%`) matched all 10,000 profiles and
  ranked every one. Real names don't share two words. The seed now uses common Ethiopian first and
  family names (`load/names.mjs`, 1,200 distinct names, about 8 people each), and k6 searches for
  them: "Abebe Abera" matches 9 people by its words and 601 by similarity.
- **With those names, at 25 users:** people search p95 **77 ms** before the change, **72 ms**
  after.
- **A broad word still ranked every match.** "Ethiopia" (in every profile) took about 91 ms in the
  database, almost all of it the similarity computed for each of the 10,000 matches. Word matches
  now rank first by `ts_rank`, and similarity is computed only for typo matches: about 27 ms. A
  name query is unchanged (about 19–20 ms). Timings are the median of 5 `EXPLAIN ANALYZE` runs on
  the load database.

