# Phase P1.14 — R1 quality, security and launch gate: implementation and readiness slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.14 — R1 quality, security and launch gate" (tasks T1–T23), with §2.6, §2.7, §11, §13.2 (D-1, D-2), §13.3 (Q-17).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.13/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP1.14-Sxx`.
**Format (your decision):** mixed. **Code slices** (S01–S05) use the normal template with production LOC budgets (300–500 target). **Readiness slices** (S06–S12) use the M0.4 adapted template (deliverables, effort, verification) and each states its **owner role**, **pass/fail criteria** and **evidence location** (`docs/launch/<slice>.md`). The launch-gate slice (S12) depends on every other slice and lists each evidence link as a checkbox.
**Status:** revised 2026-12-03 (§0, D-589); planning only. No P1.14 code has been written.

---

## 0. Revision 2026-12-03 (D-589): the plan against what is built

Written at the start of P1.14, after P1.13 (D-588). **This section replaces the slice overview (§3),
order (§6) and budget (§9) below**; the 2026-10-18 specs (§4–§5) stay as the baseline for each
slice's scope, and each slice gets its notes in §12 when it starts (as in P1.13). Owner of the work:
Sabona; Robera for accounts, costs, people and the founder sign-offs.

### 0.1 What changed since 2026-10-18

| Plan assumed | Now |
|---|---|
| Web on Vercel (CSP in Vercel middleware, previews) | Cloudflare Pages Free (D-414, D-416): `functions/` for the `/api` relay, link previews and the opportunities sitemap; no web previews |
| Render Postgres with managed backups | Supabase, Frankfurt (D-386); nightly encrypted `db-backup` workflow with a restore check (D-518, D-567) |
| Persistent small-plan staging | None; API on Render's free plan with the keep-alive Worker (D-421) |
| R2, Resend and Sentry before P1.1 (D-189) | `render.yaml` still runs `APP_ENV=preview` with placeholder storage and email; no Sentry. Unless the dashboard has real values, uploads and verification emails fail in production |
| Legal documents v1 before launch | Production serves version `0` of all four documents |
| Dependabot keeps dependencies current | Two security updates can't succeed (glob D-565, minimatch D-588) and made Render skip two deploys; react-router (high, web runtime, PRs #89/#90) and cross-spawn (critical, dev only, PR #96) open since 2026-12-01 |
| CI minutes not a constraint | ~62–68% of the free 2,000 minutes used each month after D-519/D-521; new workflows must be weekly or manual |

**Already in place:** size-limit budget in CI (PERF-04 JS), gitleaks on every push and weekly, the
weekly dependency audit (SEC-07), `[SEC-01]` blocks in 28 integration files, `rate-limit-policies.ts`,
helmet HSTS (1 year, `includeSubDomains`), `TRUST_PROXY=1` (D-190), the `en-XA` pseudo-locale, the
Ethiopian calendar helpers, axe in the browser tests, the opportunities sitemap, the nightly backup.

**Missing:** Lighthouse CI; a route-wide authz inventory (199 routes); the rate-limit attachment test;
any web CSP or security headers on Cloudflare Pages; `robots.txt` (the live `/robots.txt` returns the
app's HTML); profile and project sitemaps; the LEG-03 disclaimer; Plausible; the MySQL portability
check; Firefox and WebKit runs; ZAP; an OOXML (DOCX/XLSX/PPTX) uncompressed-size guard; all of
`docs/launch/`, `docs/security/`, `docs/privacy/`, `docs/a11y/`, `docs/perf/`, `load/`.

### 0.2 Sabona's start answers (D-589)

1. **A new first slice S00, launch prerequisites:** production services (R2, Resend with SPF/DKIM/DMARC,
   Sentry, the domain, `APP_ENV=production`) set up by Robera from checklists written here, verified
   here; plus the Dependabot fixes. Gate A can't pass without it.
2. **Load tests run locally now** (Docker, reduced scale, for early numbers and fixes, no cost); paid
   staging (cost approved by Robera) only before Gate B. ZAP baseline runs against the local stack.
3. **Dependabot:** merge the fixable security updates (react-router, cross-spawn); ignore rules in
   `.github/dependabot.yml` for the majors the parents can't take yet (glob 14, minimatch 11), each
   with a revisit note; if a security run still fails after that, ask before changing anything else.
4. **Code first, checklists ready:** the code slices are built first; for each readiness slice the
   briefs, scripts and evidence templates are written early so Robera can recruit and brief the lawyer
   in parallel. Gate A items stay open until done.

### 0.3 Revised slices

Estimates are production lines (tests, specs, k6 scripts and seed generators excluded, as before),
raised from the 2026-10-18 numbers: P1.13 came to ~5,100 lines against ~2,140 estimated, so a slice
over ~500 is split when it starts (D-562 pattern).

| Slice | Type | What | Est. lines | Tests | Owner |
|---|---|---|---|---|---|
| **S00a** | Code | Dependency fixes: react-router 8.5.1 (web), cross-spawn ≥ 7.1 (override if transitive), Dependabot ignore rules for glob 14 and minimatch 11 with revisit notes; close the PRs this supersedes (ask) | ~30 + lockfile | full suite; browser tests (router) | Sabona |
| **S00b** | Mixed | Production services: `docs/runbooks/production-services.md` (domain and DNS; R2 buckets, CORS, public domain; Resend with SPF/DKIM/DMARC; Sentry API and web with the D-172 test event; `APP_ENV=production`); `render.yaml` placeholders → `sync: false`; a read-only smoke check (upload, email to a test inbox, Sentry event) | ~150 | config tests; smoke run on production | Robera (accounts, secrets, cost); Sabona (config, checks) |
| **S01** | Code | Authz inventory (SEC-01): list every route from the Express stack, `test/authz-matrix.ts` with the expected status for visitor, unverified, other member and each role; fails on a route without an entry. Rate-limit attachment test (SEC-05). Likely split by module group | ~80 (+ ~1,200 test) | the inventory itself; a planted route fails it | Sabona |
| **S02** | Code | Web headers (SEC-04, A-12): Cloudflare Pages `_headers` (CSP with the theme-script hash, `frame-ancestors 'none'`, referrer, permissions and content-type policies), report-only first, then enforced; CSP report endpoint on the API (rate limited, logged); CI checks for the script hash and a build-secret canary (SEC-02) | ~350 | header tests on the built site; hash check fails on a changed script; canary fails on a planted secret | Sabona |
| **S03** | Code | Uploads, transport, ZAP: OOXML uncompressed-size and entry-count guard (50 MB, zip bombs); production config requires a verified TLS database connection; `TRUST_PROXY` re-verified for Cloudflare → Render; ZAP baseline against the local stack (weekly + manual; an issue on new high/medium; reviewed ignore file) | ~300 | zip bomb rejected; config validation; ZAP report | Sabona |
| **S04** | Code | SEO and LEG-03: `robots.txt` (disallow `/admin`, `/settings`, `/me`, `/api`; sitemap link); sitemap index plus profiles (public, active, not restricted) and projects (published `public_summary`); the "AyoungVest does not grant startup designation" footer line and help text with the StartupET link (texts need approval) | ~450 | only eligible entities listed; robots rules; footer on every layout | Sabona |
| **S05** | Code | Performance (PERF-01, PERF-04): Lighthouse CI on the built web with the local API (mobile, slow 3G, median of 3) for `/`, `/home`, `/opportunities`; fixes found by it; `Cache-Control: immutable` on public objects; prerendered landing. Split S05a (measure, cache headers) / S05b (fixes, prerender) | ~550 | Lighthouse assertions; prerendered `/` has the hero text | Sabona |
| **S06** | Code | Quality CI: MySQL schema check (PORT-01) and the raw-SQL rule; full-site `en-XA` run with overflow checks and Ethiopian dates (L10N-01, UI-06); Firefox and WebKit projects for the critical specs (weekly); data-inventory generator (PRIV-01) | ~300 | portability fails on a planted `@db.Uuid`; l10n fails on a planted overflow | Sabona |
| **S07** | Code | Analytics (SI-09, USE-01 timing): cookieless Plausible on public pages and the three funnel events, none on admin/settings or for restricted members; needs the domain and an account (S00b) | ~250 | not loaded on admin or for restricted members; events carry no IDs | Sabona; Robera (account) |
| **S08** | Tooling | Local load test (PERF-02/03 early): synthetic seed generator (10k users, 200k posts…), k6 scenarios (feed, search, profile, project, opportunities, auth, admin metrics), results in `docs/perf/r1-load-test.md`; fixes in their own slices | ~0 (+ ~600 tooling) | thresholds reported, not gating | Sabona |
| **S09** | Code | Web error reporting (D-592 Q-6; SI-09, MNT-02): Sentry in the browser in a lazy chunk, scrubbed like the API's (D-172), off until a build variable gives a DSN; its ingest origin in `connect-src` before it's switched on; the admin test-error button also tests the browser | 414 (added with the slice; no earlier estimate) | scrubbed events; off loads nothing; the build refuses a DSN the CSP would block | Sabona |

**Readiness (briefs and templates written early; done in parallel):**

| Slice | What | Gate | Owner |
|---|---|---|---|
| **R1** Internal security review | `/security-review` over the R1 code + checklist (access control and IDOR, uploads, sessions and CSRF, admin and moderation, open redirects); `docs/security/r1-review.md`, `sec-03.md`; fixes in their own slices | A | Sabona; Robera accepts mediums |
| **R2** Privacy and incidents | Data inventory purposes, `docs/security/encryption.md` (Cloudflare, Render, Supabase, R2, Sentry), `docs/runbooks/breach-response.md` and one drill; Privacy Notice checked against behavior | A | Robera + lawyer; Sabona (docs) |
| **R3** Availability | Uptime monitor and alerts, `docs/runbooks/restore.md` and a timed restore drill from a nightly backup (RPO < 24 h, RTO < 8 h), Sentry alert rules | A | Sabona; Robera (accounts) |
| **R4** Accessibility | NVDA and TalkBack runs of UC-01 and UC-04, keyboard only, 200% zoom, one Android and one iPhone; `docs/a11y/r1.md` | A | Sabona + a tester |
| **R5** Usability (USE-01) | 5 moderated sessions (script, consent, timer); ≥ 4 of 5 publish a project in < 10 min without help | A | Robera (recruiting); Sabona |
| **R6** Legal and copy | Legal documents v1 published; LEG-03 copy review; StartupET URL; SEC-07 patch SLA; MNT-01 check | A | Robera + lawyer |
| **R7** Gate A | `docs/launch/r1-gate.md`, each item linked to its evidence; Robera signs | A | Robera |
| **Gate B** (later) | Paid staging and the full load campaign, external pen test, authenticated ZAP scan, D-1 counsel confirmation | B | Robera |

**Order:** S00a → S00b (Robera's part runs alongside) → S04 → S01 → S02 → S03 → S06 → S05 → S07
(after the domain) → S08; R1 after S01–S03; R2–R6 briefs written alongside S00b; R7 last.
Total: about 2,500 production lines in code slices plus ~1,800 test and tooling lines.

### 0.4 Questions answered (D-590; Sabona chose the recommended option each time)

- **Q-1 HSTS:** keep the API's 1 year with `includeSubDomains`; the plan's T9 now says 1 year (replaces A-1's 180 days).
- **Q-2 CSP rollout without staging:** report-only in production for one week during the invite-only period (violations logged by the report endpoint), then enforced once the last 3 days have no unexplained violations.
- **Q-3 New CI workflows:** Lighthouse, ZAP and Firefox/WebKit run weekly and by hand before a release, never on every PR (CI minutes, D-519).
- **Q-4 Analytics:** Plausible Cloud (EU) once the domain exists, the price checked on its site and approved by Robera; until then the usability moderator times sessions by hand. S07 waits for the domain.
- **Q-5 Usability environment:** production before Gate A, on participants' own phones, with consent; their accounts deleted afterwards unless they ask to keep them. Needs legal v1 (R6) and working email (S00b) first.
- **Q-6 Dependabot group PR #91 (29 minor and patch updates):** its own PR after S00a, with the full suite.

**Next:** S00a (branch `slice/pp1.14-s00a`), its notes in §12 when it starts.

---

## 1. Phase P1.14 scope summary

**Objective (from the plan, refined by your decisions):** prove the R1 non-functional requirements, harden security, verify privacy, availability, accessibility and usability, and pass two launch gates: **Gate A — invite-only pilot** and **Gate B — public launch**.

**Items deferred to P1.14 by earlier phases (all covered):**

| From | Item | Slice |
|---|---|---|
| M0.2 | Confirm `TRUST_PROXY`; TLS review; Sentry alerts (MNT-02 G-1) | S03, S08 |
| M0.2 / M0.3 | Rate-limit attachment test (SEC-05); Lighthouse thresholds (PERF-01); PERF-04 images | S01, S03 |
| M0.3 | Web CSP with the theme-script hash (A-12); cross-browser gap (G-6); landing SEO (R-5); full `en-XA` run and Ethiopian calendar checks (T17) | S01, S03, S05 |
| P1.3 / P1.10 | Sitemap index (profiles, projects, opportunities) and SEO checks | S04 |
| M0.4 / P1.4 / P1.12 | Privacy Notice checks (retention, notifications 90 days, export, deletion grace, backups 30 days, analytics) | S07 |
| P1.1 | Launch requires non-v0 legal documents | S11, S12 |
| P1.8 / P1.9 | Load tests (feed 10k users / 200k posts; search PERF-03) | S02 |
| P1.11 / P1.13 | Security review of admin and moderation functions; metrics endpoint in load tests | S02, S06 |
| PM0.4-S05/S11 | Backups 30 days; uptime monitors | S08 |

**Requirements in scope:** PERF-01, PERF-02, PERF-03, PERF-04, SCAL-01, SEC-01–SEC-08, PRIV-01, PRIV-03, AVL-01, AVL-02, ACC-A-01, USE-01, L10N-01 (R1), UI-06, MNT-01, MNT-02, SI-09 (analytics), LEG-03, LEG-04, LEG-05, PORT-01 (plan check), COM-01, plus the R1 acceptance gate (SRS §7.4).

**Your decisions for this phase (2026-10-18):**

- **Format:** mixed code/readiness slices; every readiness slice lists owner, pass/fail and evidence location; S12 links all evidence.
- **Security review:** internal structured review (Claude Code `/security-review` + checklist) first, then a short **external penetration test** scoped to authentication, access control, uploads and admin/moderation. Launch rule: no open critical or high findings; mediums fixed or founder-accepted with a reason. If budget delays the external test, the invite-only pilot may start after the internal review; public launch waits.
- **Staging (hybrid):** a persistent staging environment on small Render plans (separate DB/Redis/bucket, synthetic data only, never real user data); for each load-test campaign, a script scales staging to production plans and back, with dates and cost recorded in `docs/launch/load-test.md`; ZAP, restore drill and usability sessions run on small-plan staging; seed data from a repeatable synthetic generator.
- **Browsers and SEO:** Firefox and WebKit E2E projects (critical specs, nightly), a prerendered landing page, and a one-time manual check on real Android (Chrome) and iPhone (Safari) devices.
- **Analytics:** cookieless Plausible pageviews on public pages (landing, Marketplace, opportunities, public profiles/projects) and funnel events `signup_completed`, `onboarding_completed`, `project_published` (no user IDs, no PII, ID-stripped paths); none on admin or settings pages; no funnel events for processing-restricted users (P1.12); Plausible host is a config value (cloud or self-hosted CE); stated in the Privacy Notice; **counsel review item** on analytics hosting location.
- **Web CSP:** strict policy (script-src self + theme-script hash + Plausible; no unsafe-inline/eval; frame-ancestors none; img-src and connect-src for the storage bucket, API and Sentry), report-only on staging for one week with violations to Sentry, then enforced in production before launch; a CI check recomputes the theme-script hash from the built file and fails on mismatch; gate: zero unexplained violations in the last 3 days of report-only.
- **Usability (USE-01):** moderated sessions (in person or remote, own phone where possible, consent form, task script, timer from sign-up to project published, observer notes, recordings only with explicit consent and deleted after analysis); participants include at least one student, one founder, one non-technical person and one low-end Android user, recruited from market-validation survey volunteers who agreed to be contacted; run on staging with synthetic data; issues logged with severity (blocker/major/minor); pass if ≥ 4 of 5 succeed in < 10 minutes without help; on failure, fix blockers and retest with 3 new participants before launch.
- **ZAP:** weekly baseline (passive) scan in CI against staging plus before launch; new high/medium alerts open an issue; **plus one authenticated active (full) scan** against staging before launch with test accounts and synthetic data only; known false positives in a reviewed ignore file with a comment each; gate: no open high alerts, mediums fixed or founder-accepted.
- **Sensitive data (Q-17):** none collected in R1; **R2 backlog item:** optional gender field for aggregate inclusion reporting (skippable, "prefer not to say", never shown on profiles, aggregate only with "<5" suppression), requiring an SRS inclusion-reporting requirement, a Privacy Notice update and a counsel check first.
- **Two gates, founder signs** in `docs/launch/r1-gate.md`:
  - **Gate A — invite-only pilot:** all P0 acceptance tests green; internal security review done; legal documents published (non-v0); USE-01 met; backups configured and restore drill passed; CSP enforced; ZAP baseline with no open high alerts; data export and account deletion working.
  - **Gate B — public launch:** Gate A + external pen test (no open critical/high) + authenticated active ZAP scan + D-1 counsel confirmation + load test passed.
  - Exceptions can't waive security, privacy or legal items; only usability or performance items may be accepted with a reason and a fix date.

**Out of scope:** new features; R2 work (the gender field is an R2 backlog item).

---

## 2. Decomposition principles and methodology

**Code slices (S01–S05):** one cohesive capability each; LOC methodology unchanged (production TS/TSX, CI YAML, config, scripts that run in CI or deploy count; tests, k6 scripts, seed generators and fixtures excluded and listed as "tooling, not production"); estimates labelled. Slices below 300 LOC are justified in §9 (verification work is mostly tests and tooling).

**Readiness slices (S06–S12):** adapted template — deliverables with exact locations, effort estimates in person-days (pd), owner role, pass/fail criteria, evidence file. Evidence lives in `docs/launch/`; reference documents (runbooks, security docs) live where the plan puts them and are linked from the evidence files.

**Owner roles:** Founder; Technical lead; Developer; Counsel; External security tester; Designer/UX lead (usability moderator); Curators (copy review where relevant).

---

## 3. Slice overview

| Slice ID | Type | Feature / deliverable | Dependencies | Estimate | Evidence / main deliverable |
|---|---|---|---|---|---|
| PP1.14-S01 | Code | Performance thresholds, fixes and prerendered landing | R1 phases | ~350 LOC | Lighthouse CI asserts (LCP ≤ 3 s, slow 3G) on `/`, `/home`, `/opportunities`; prerender; cache headers. `docs/launch/performance.md` |
| PP1.14-S02 | Mixed | Load testing toolkit and capacity campaign | Staging (S08), R1 phases | ~90 LOC + tooling; ~5 pd | Synthetic seed, k6 scenarios, staging scale script, campaign results. `docs/launch/load-test.md` |
| PP1.14-S03 | Code | Security automation and hardening | R1 phases | ~360 LOC | Authz inventory, rate-limit attachment test, build secret canary, ZAP workflows, upload zip-bomb guard, CSP (report-only → enforce) with hash check, HSTS/TLS/`TRUST_PROXY` config. `docs/launch/security-automation.md` |
| PP1.14-S04 | Code | SEO, sitemaps, analytics and LEG-03 copy | P1.3, P1.6, P1.10, P1.12 | ~330 LOC | Sitemap index + entity sitemaps, robots.txt, Plausible pageviews/events (config host, restricted users excluded), StartupET footer text. `docs/launch/seo-analytics.md` |
| PP1.14-S05 | Code | Quality, portability and cross-browser CI | R1 phases | ~220 LOC | MySQL schema check, raw-SQL lint, `en-XA` full run, Ethiopian calendar checks, Firefox/WebKit nightly E2E, data-inventory generator. `docs/launch/quality-ci.md` |
| PP1.14-S06 | Readiness | Security review and external penetration test | S03 | ~6–10 pd + external | `docs/security/r1-review.md`, `docs/security/sec-03.md`; evidence `docs/launch/security-review.md` |
| PP1.14-S07 | Readiness | Privacy, encryption and incident readiness | S05 (inventory), P1.12 | ~4–6 pd | Data inventory, encryption doc, breach runbook + drill, Privacy Notice checks. `docs/launch/privacy.md` |
| PP1.14-S08 | Readiness | Availability, staging, backups and restore drill | PM0.4-S04/S05/S11 | ~3–4 pd | Staging (small plans), uptime monitors, backups 30 days, restore drill (RPO/RTO), Sentry alerts. `docs/launch/availability.md` |
| PP1.14-S09 | Readiness | Accessibility and real-device audit | R1 UI | ~3–4 pd | NVDA + TalkBack, keyboard, 200% zoom, real Android/iPhone check. `docs/a11y/r1.md`; evidence `docs/launch/accessibility.md` |
| PP1.14-S10 | Readiness | Usability test (USE-01) | S04 (events), S08 (staging) | ~5–7 pd | Moderated sessions, results, retest if needed. `docs/research/r1-usability.md`; evidence `docs/launch/usability.md` |
| PP1.14-S11 | Readiness | Legal, copy and maintenance readiness | PM0.4-S01/S02, S04 | ~2–3 pd | Legal docs (non-v0) published, curation guidance, LEG-03 copy review, SEC-07 patch SLA, MNT-01 component docs check. `docs/launch/legal-copy.md` |
| PP1.14-S12 | Readiness | R1 launch gates A and B | S01–S11 | ~1–2 pd | `docs/launch/r1-gate.md` with evidence checkboxes and founder sign-offs. |

---

## 4. Code slices

### PP1.14-S01 — Performance thresholds, fixes and prerendered landing

**1. Identity**
- **Feature:** CI proves PERF-01 (LCP ≤ 3 s on mobile emulation with slow 3G) for the landing, the signed-in home feed and the opportunities list, and PERF-04 (initial JS ≤ 250 KB gzip, images compressed and lazy, immutable caching for public objects); the planned fixes are applied; the landing is prerendered so crawlers and previews see content without JavaScript.
- **Value:** PERF-01, PERF-04; your prerender decision; M0.3 deferrals.

**2. Traceability**
- **SRS:** PERF-01, PERF-04, UI-03.
- **Plan tasks:** T1, T2. M0.3: Lighthouse thresholds, landing SEO (R-5).
- **Inherited acceptance:** "Assert LCP ≤ 3 s"; "size-limit ≤ 250 KB gzip … WebP served with `Cache-Control: public, max-age=31536000, immutable`".

**3. Scope**
- **Included:** `lighthouserc.json` assertions (LCP ≤ 3,000 ms; CLS ≤ 0.1; total byte weight budget) on the preview for `/`, `/home` (signed-in via a Lighthouse puppeteer script with a seeded staging account) and `/opportunities`, mobile + slow 3G; fixes: preload critical font subsets (Latin + Ethiopic, `font-display: swap`), skeleton-first render, feed request started in the route loader (no waterfall), `GET /auth/session` cached in the client and with short server cache headers, route splitting checks; public bucket objects uploaded with `Cache-Control: public, max-age=31536000, immutable`; image components enforce `loading="lazy"` with width/height (lint rule); landing prerender at build time (Vite prerender of `/` into static HTML with the same i18n strings; hydration on load); `docs/launch/performance.md` records results.
- **Excluded:** load tests (S02).
- **Behavior after:** CI fails on regressions beyond the thresholds; landing HTML contains content.
- **Edge cases:** Lighthouse variance → median of 3 runs; prerendered HTML must not include user-specific data.

**4–5. Files and LOC (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `apps/web/lighthouserc.json`, `.github/workflows/lighthouse.yml` (assertions, puppeteer login) | Modified | 70 |
| Font preload, skeleton/loader changes (`index.html`, `HomeFeedPage`, router loaders) | Modified | 90 |
| Session caching (web client + API headers) | Modified | 40 |
| Storage upload cache headers (`storage.s3.ts`) | Modified | 15 |
| Image lint rule (ESLint config) | Modified | 20 |
| Landing prerender (Vite config + prerender entry) | New/modified | 115 |
| **Total** | | **~350** |

**6. Steps:** baseline Lighthouse runs → apply fixes one by one with measurements → prerender → enable assertions in CI → record results.

**7. Testing plan:** Lighthouse CI assertions on preview; size-limit job; a test that prerendered `/` contains the hero text; header check on a public object; E2E still green.

**8. Acceptance criteria:** LCP ≤ 3 s (median of 3) on all three pages under slow-3G mobile emulation; initial JS ≤ 250 KB gzip; public objects immutable-cached; landing prerendered.

**9. Dependencies:** all R1 UI phases; staging account (S08). **Unresolved:** none.

**10. DoD:** global DoD + acceptance criteria; results in `docs/launch/performance.md`. Actual LOC: _to record_.

---

### PP1.14-S02 — Load testing toolkit and capacity campaign (mixed)

**1. Identity**
- **Feature/deliverable:** a repeatable synthetic data generator (10,000 users, 3,000 projects, 200,000 posts, 500,000 likes, 1,000 opportunities, 50,000 connections), k6 scenarios (feed, search, profile, project, opportunities, auth, admin metrics) at 1,000 virtual concurrent users with think time, a staging scale-up/scale-down script, and a recorded campaign with fixes.
- **Value:** PERF-02, PERF-03, SCAL-01; P1.8/P1.9/P1.13 deferrals.

**2. Traceability:** SRS PERF-02, PERF-03, SCAL-01; plan T3; your hybrid staging decision.

**3. Scope:** `load/seed.ts` (deterministic, synthetic, never real data); `load/{feed,search,profile,project,opportunities,auth,metrics}.js` with thresholds p95 API < 500 ms overall, p95 search < 2 s, error rate < 1%; `scripts/staging-scale.ts` (Render API: scale to production plans / back to small plans; records timestamps); campaign: scale up → seed → run → fix (indexes, caching, query changes) → rerun → scale down; results, dates and cost in `docs/launch/load-test.md` (and `docs/perf/r1-load-test.md` per plan).

**4–5. Files, LOC and effort (estimate)**

| Item | Type | Estimate |
|---|---|---|
| `scripts/staging-scale.ts` | Production/deploy script | ~60 LOC |
| CI/manual workflow `load-test.yml` | YAML | ~30 LOC |
| `load/seed.ts`, k6 scenarios | Tooling (not production) | ~450 LOC tooling |
| Campaign execution + fixes analysis | Technical lead + developer | ~5 pd (fix LOC recorded in the fixing PRs) |

**6. Steps:** generator → scenarios → scale script → dry run on small staging → scale up → campaign → fixes → rerun → scale down → write results.

**7. Verification:** k6 thresholds met at 1,000 VUs; search p95 < 2 s; no errors beyond 1%; scale-down confirmed; cost recorded.

**8. Pass/fail:** **pass** = all thresholds met (or a performance exception accepted by the founder with a reason and fix date, Gate B only); **fail** = any threshold missed without an accepted exception.

**9. Owner:** Technical lead (campaign), Developer (fixes), Founder (cost approval). **Evidence:** `docs/launch/load-test.md`. **Dependencies:** S08 (staging), R1 phases.

**10. DoD:** results recorded; staging back on small plans. Actual effort/LOC: _to record_.

---

### PP1.14-S03 — Security automation and hardening

**1. Identity**
- **Feature:** automated security checks and hardening: an authorization inventory that fails if any route lacks an expected-status entry; a test that every rate-limit policy is attached to its intended routes and returns 429; a production-build secret canary check; weekly ZAP baseline and a pre-launch authenticated active scan with a reviewed ignore file; a DOCX/XLSX/PPTX uncompressed-size guard (50 MB); the web CSP (report-only → enforced) with a CI hash check and Sentry reporting; HSTS 180 days, DB/Redis TLS (`sslmode=require`) and confirmed `TRUST_PROXY`.
- **Value:** SEC-01, SEC-02, SEC-04, SEC-05, SEC-06, COM-01; M0.2/M0.3 deferrals.

**2. Traceability:** SRS SEC-01, SEC-02, SEC-04, SEC-05, SEC-06, COM-01; plan T4, T5, T7 (automation part), T8, T9; your CSP and ZAP decisions.

**3. Scope:**
- `apps/api/test/authz-inventory.test.ts` + `test/authz-matrix.ts` (test code) — all R1 routes with expected statuses for anonymous, unverified, other member and each role; fails on missing entries.
- `rate-limit-attachment.test.ts` (test) — route metadata check + 429 per policy.
- **Build secret canary:** CI injects a canary secret into server env during build and fails if it (or any non-`VITE_` env value) appears in `apps/web/dist` (`tools/ci/check-build-secrets.mjs`).
- **ZAP:** `.github/workflows/zap-baseline.yml` (weekly + manual; issues on new high/medium), `zap-full.yml` (manual, authenticated with staging test accounts via a context file; synthetic data only), `.zap/rules.tsv` ignore file with a comment per entry.
- **Upload guard:** OOXML validator (P1.6) checks total uncompressed size ≤ 50 MB and entry count limits before accepting (zip-bomb defence).
- **Web CSP:** headers set by the Vercel middleware/config: strict policy with the theme-script hash, Plausible host, API, storage bucket and Sentry; `CSP_MODE=report-only|enforce` (staging report-only one week, production enforce before launch); report URI → a small API endpoint forwarding to Sentry; `tools/ci/check-csp-hash.mjs` recomputes the inline script hash from the built `index.html` and fails on mismatch.
- **Transport:** helmet HSTS `maxAge` 180 days with `includeSubDomains` (plan T9; M0.2 had 1 year — aligned to the plan, A-1); `DATABASE_URL`/`REDIS_URL` require TLS in production (config validation); `TRUST_PROXY` set to the verified hop count for Vercel → Render (documented).
- `docs/launch/security-automation.md` summarises runs.

**4–5. Files and LOC (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `tools/ci/check-build-secrets.mjs` + CI step | New | 45 |
| ZAP workflows + context + ignore file | New | 90 |
| OOXML size guard | Modified | 35 |
| CSP config/middleware + report endpoint + mode flag | New/modified | 110 |
| `tools/ci/check-csp-hash.mjs` + CI step | New | 40 |
| HSTS/TLS/`TRUST_PROXY` config + env validation | Modified | 40 |
| Authz inventory/matrix, rate-limit tests | Tests | 0 (tooling) |
| **Total** | | **~360** |

**6. Steps:** inventory + matrix (fill all routes) → rate-limit test → canary → upload guard → CSP report-only on staging (one week, Sentry) → fix violations → enforce in production → ZAP baseline weekly → authenticated full scan before launch → transport config.

**7. Testing plan:** inventory fails when a route is added without a matrix entry; rate-limit test per policy; canary check fails on a planted secret (throwaway branch); zip bomb rejected; CSP hash check fails when the script changes without updating the policy; ZAP runs produce reports.

**8. Acceptance criteria:** every route has an authorization expectation that passes; every policy is attached; no secret in the web build; CSP enforced in production with zero unexplained violations in the last 3 report-only days; ZAP baseline with no open high alerts (Gate A) and authenticated full scan clean of highs (Gate B); TLS and HSTS settings verified.

**9. Dependencies:** R1 phases; S08 (staging, Sentry). **Unresolved:** A-1.

**10. DoD:** global DoD + acceptance criteria; evidence `docs/launch/security-automation.md`. Actual LOC: _to record_.

---

### PP1.14-S04 — SEO, sitemaps, analytics and LEG-03 copy

**1. Identity**
- **Feature:** search engines get a sitemap index (public profiles, published public-summary projects, open verified opportunities from P1.10's sitemap) and `robots.txt` disallowing admin and settings areas; cookieless Plausible pageviews on public pages and the three funnel events, configurable host, never for processing-restricted users or on admin/settings pages; footer and help text stating that AyoungVest does not grant startup designation, with the StartupET link.
- **Value:** plan T21 (SEO), T16 instrumentation, SI-09 analytics, LEG-03.

**2. Traceability:** SRS SI-09, LEG-03, PRF-06 (only public profiles listed), USE-01 (measurement); plan T16 (events), T19, T21; P1.3/P1.10 sitemap commitments.

**3. Scope:**
- `GET /sitemap.xml` (index, proxied via the web) → `sitemap-profiles.xml` (public, active, not restricted, not deleted), `sitemap-projects.xml` (published `public_summary`, not archived/hidden), `sitemap-opportunities.xml` (P1.10, open + verified + not under review); generated daily into the public bucket; `robots.txt` (allow public pages; disallow `/admin`, `/settings`, `/me`, `/api`; sitemap link).
- **Plausible:** `PLAUSIBLE_HOST` and `PLAUSIBLE_DOMAIN` config (`VITE_` safe values); script loaded only on public routes; path normalization replaces IDs (`/projects/:id`); funnel events from the web after successful API responses (`signup_completed` on verify success, `onboarding_completed`, `project_published`), suppressed when `session.user.processingRestricted` (flag added to `SessionUser` from P1.12, A-2) is true; no admin/settings tracking; CSP updated (S03).
- **LEG-03 copy:** footer line and a help/FAQ snippet "AyoungVest does not grant startup designation — apply through the official StartupET platform" with the link (URL from config `STARTUPET_URL`, confirmed by the founder, S11).
- Evidence `docs/launch/seo-analytics.md`.

**4–5. Files and LOC (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Sitemap jobs (profiles, projects) + index route + robots | New | 140 |
| Plausible loader, path normalizer, event helper, restricted check | New | 110 |
| `SessionUser.processingRestricted` | Modified | 15 |
| Footer/help copy + config | Modified | 30 |
| Strings, config | Modified | 35 |
| **Total** | | **~330** |

**6. Steps:** sitemap tests → jobs and routes → robots → Plausible integration with tests → copy → evidence.

**7. Testing plan:** sitemaps include only eligible entities (members-only profiles, private projects, unverified/under-review opportunities excluded); robots disallows admin/settings; Plausible not loaded on admin/settings or for restricted users; events fire once after success and carry no IDs; footer text present on all layouts.

**8. Acceptance criteria:** search engines can discover exactly the public, indexable pages; analytics respects the privacy rules; the designation disclaimer is visible site-wide.

**9. Dependencies:** P1.3, P1.6, P1.10 (sitemap), P1.12 (restriction flag), S03 (CSP). **Unresolved:** A-2.

**10. DoD:** global DoD + acceptance criteria. Actual LOC: _to record_.

---

### PP1.14-S05 — Quality, portability and cross-browser CI

**1. Identity**
- **Feature:** CI checks that the schema stays portable to MySQL and raw SQL stays in `*.pg.ts`; a full-site `en-XA` pseudo-locale run with overflow assertions and Ethiopian calendar checks on profile, project and opportunity dates; Firefox and WebKit Playwright projects running the critical specs nightly; a generator that produces the data inventory from the Prisma schema.
- **Value:** PORT-01 (plan check), L10N-01 (R1), UI-06, SRS 2.3 browsers, PRIV-01 inventory input.

**2. Traceability:** SRS L10N-01, UI-06, PRIV-01, SRS 2.3; plan T12 (generator), T17, T22; M0.3 G-6.

**3. Scope:** `scripts/check-mysql-schema.ts` (copies `schema.prisma` with `provider = "mysql"`, runs `prisma validate`, fails on PostgreSQL-only constructs) + CI job `portability`; raw-SQL lint already in `depcruise` (PM0.1-S04) re-verified; `e2e/l10n.spec.ts` (all R1 pages under `?lng=en-XA`, `scrollWidth <= clientWidth` on key containers; Ethiopian calendar rendering checks) (test code); Playwright projects `firefox`, `webkit` for UC-01, UC-04, auth specs, nightly workflow; `scripts/generate-data-inventory.ts` → `docs/privacy/data-inventory.md` skeleton (field list; purposes filled by humans in S07).

**4–5. Files and LOC (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `scripts/check-mysql-schema.ts` + CI job | New | 80 |
| Playwright config (projects) + nightly workflow | Modified/new | 50 |
| `scripts/generate-data-inventory.ts` | New | 90 |
| L10N specs | Tests | 0 (tooling) |
| **Total** | | **~220** |

**6. Steps:** portability script → CI job → l10n specs → browser projects + nightly → inventory generator.

**7. Testing plan:** portability job fails on a planted `@db.Uuid`; l10n spec fails on a planted overflow; nightly browser runs green; inventory lists every model/field.

**8. Acceptance criteria:** portability, `en-XA` and Ethiopian calendar checks pass; critical E2E green on Chromium, Firefox and WebKit; inventory skeleton generated.

**9. Dependencies:** R1 phases. **Unresolved:** none.

**10. DoD:** global DoD + acceptance criteria; evidence `docs/launch/quality-ci.md`. Actual LOC: _to record_.

---

## 5. Readiness slices

### PP1.14-S06 — Security review and external penetration test

- **Deliverable:** (1) internal structured review — Claude Code `/security-review` over the R1 code plus a checklist (access control incl. IDOR and admin/moderation hierarchy, uploads, authentication/session/CSRF, SEC-03 configuration in `docs/security/sec-03.md`, manual checks for open redirects and SSRF (none in R1)); (2) external penetration test scoped to authentication, access control, uploads and admin/moderation functions on staging; findings tracked in `docs/security/r1-review.md` with severity, status (fixed / founder-accepted with reason) and retest result.
- **Traceability:** SEC-01, SEC-03, SEC-04, SEC-08; plan T6, T7 (manual part), T11; P1.2/P1.11 review commitments.
- **Owner:** Technical lead (internal review, fixes), External security tester, Founder (acceptances).
- **Effort (estimate):** internal 4–6 pd; fixes 2–4 pd; external test per quote.
- **Steps:** run internal review → fix → engage tester with scope and test accounts → test on staging → fix → retest → record.
- **Pass/fail:** **Gate A** — internal review complete with no open critical/high and mediums fixed or accepted. **Gate B** — external test complete with no open critical/high; mediums fixed or founder-accepted with a reason.
- **Evidence:** `docs/launch/security-review.md` (links to `docs/security/r1-review.md`, `sec-03.md`, tester report).
- **Dependencies:** S03 (automation green first), S08 (staging).

### PP1.14-S07 — Privacy, encryption and incident readiness

- **Deliverable:** `docs/privacy/data-inventory.md` (generated by S05, purposes per field added; confirms no gender/sensitive fields in R1; IPs hashed); `docs/security/encryption.md` (TLS ≥ 1.2 and encryption at rest per provider: Vercel, Render Postgres/Key Value, Cloudflare R2, Sentry, Plausible); `docs/runbooks/breach-response.md` (24-hour assessment, notification steps per Proclamation 1321/2024, contact list) and one **breach drill** with notes; Privacy Notice consistency check against implemented behavior (retention table, 90-day notifications, export, 7-day deletion grace, 30-day backups, analytics, data-hosting consent); counsel items listed.
- **Traceability:** PRIV-01, PRIV-03, SEC-06, LEG-01; plan T9 (docs), T12, T13; P1.12/P1.4 commitments.
- **Owner:** Founder (with Counsel), Technical lead (inventory, encryption doc), Developer (drill support).
- **Effort (estimate):** 4–6 pd.
- **Pass/fail:** **pass** = inventory complete with a purpose for every personal field; encryption doc complete; drill held and lessons recorded; Privacy Notice matches behavior (no mismatch open). Required for **Gate A**.
- **Counsel items (open until answered):** D-1 hosting basis (Gate B); analytics hosting location (Plausible); anonymized shared-project updates vs PRF-08 (P1.12); final moderation/audit retention (P1.12).
- **R2 backlog item recorded:** optional gender field for aggregate inclusion reporting (design as decided; needs SRS requirement, Privacy Notice update, counsel check).
- **Evidence:** `docs/launch/privacy.md`.

### PP1.14-S08 — Availability, staging, backups and restore drill

- **Deliverable:** persistent small-plan staging (separate DB/Redis/bucket, synthetic data only); uptime monitors on `/api/v1/health` and the web (PM0.4-S11) with alerts; daily managed backups with 30-day retention (PM0.4-S05 plans); `docs/runbooks/restore.md`; a **restore drill** into a scratch database measuring RPO (< 24 h) and RTO (< 8 h); a quarterly restore reminder (calendar/issue); Sentry alert rules for error spikes verified with a test event (MNT-02).
- **Traceability:** AVL-01, AVL-02, MNT-02; plan T14, T18 (alerts); D-2.
- **Owner:** Technical lead; Founder (plan/cost approval).
- **Effort (estimate):** 3–4 pd.
- **Pass/fail:** **pass** = monitors alerting, backups confirmed at 30 days, restore drill within RPO/RTO with timings recorded, Sentry alert received. Required for **Gate A**.
- **Evidence:** `docs/launch/availability.md`.
- **Update (2026-10-27, D-220, PM0.4-S05):** Render's managed backups give point-in-time recovery for 3 days (Hobby) or 7 days (Pro) and logical backups kept 7 days, **not 30 days**. To meet AVL-02, this slice adds a **nightly encrypted database export to private EU storage (Cloudflare R2), kept 30 days**, run by the worker, with the restore drill using one of those exports. Production runs on option B (~$40/month) before any real users (`docs/decisions/hosting-plans.md`).

### PP1.14-S09 — Accessibility and real-device audit

- **Deliverable:** manual screen-reader tests (NVDA on Windows, TalkBack on Android) of UC-01 and UC-04; a keyboard-only run of the main flows; a 200% text zoom check; a one-time real-device check on an Android phone (Chrome) and an iPhone (Safari) of sign-up, onboarding, project publish, opportunity save and feed; issues fixed or logged with severity; results in `docs/a11y/r1.md`.
- **Traceability:** ACC-A-01, SRS 2.3; plan T15; your real-device decision.
- **Owner:** Designer/UX lead (with Developer for fixes).
- **Effort (estimate):** 3–4 pd.
- **Pass/fail:** **pass** = no blocker issues open (blockers = a task can't be completed with a screen reader, keyboard or 200% zoom, or on either device); majors fixed or scheduled with a fix date (usability exception allowed). Required for **Gate A** (as part of "all P0 tests green" and quality).
- **Evidence:** `docs/launch/accessibility.md`.

### PP1.14-S10 — Usability test (USE-01)

- **Deliverable:** recruitment of ≥ 5 participants from market-validation survey volunteers who agreed to be contacted, including at least one student, one founder, one non-technical person and one low-end Android user; consent forms; task script ("create your profile and publish a project"); moderated sessions on staging with synthetic data; timing from sign-up to project published (observer timer, cross-checked with Plausible events on staging); issues logged with severity; recordings only with explicit consent, deleted after analysis; results in `docs/research/r1-usability.md`.
- **Traceability:** USE-01; plan T16.
- **Owner:** Designer/UX lead (moderator), Founder (recruitment), Developer (fixes).
- **Effort (estimate):** 5–7 pd incl. recruitment and analysis.
- **Pass/fail:** **pass** = ≥ 4 of 5 participants complete in < 10 minutes without help; **fail** → fix blockers and retest with 3 new participants before launch. Required for **Gate A** (a performance/usability exception may be accepted only with a reason and a fix date).
- **Evidence:** `docs/launch/usability.md`.

### PP1.14-S11 — Legal, copy and maintenance readiness

- **Deliverable:** legal documents published in production at non-v0 versions (PM0.4-S01/S02 delivered; P1.1 seed updated); curation guidance visible in the curator form (P1.10); LEG-03 copy review of all UI text (no implied designation) and StartupET URL confirmed for `STARTUPET_URL`; SEC-07 patch SLA documented (critical within 7 days) with the security workflow active; MNT-01 check (CI checks, preview deployments, documented components via TSDoc + dev gallery per M0.3, `docs/frontend/components.md` index linking to the gallery).
- **Traceability:** LEG-03, LEG-04, LEG-05, SEC-07, MNT-01; plan T10, T18, T19, T20.
- **Owner:** Founder (legal, copy), Counsel (documents), Technical lead (SLA, MNT-01).
- **Effort (estimate):** 2–3 pd (excluding counsel drafting, done in M0.4).
- **Pass/fail:** **pass** = all four legal documents non-v0 and live; copy review signed; StartupET URL confirmed; SLA documented; MNT-01 checklist complete. Required for **Gate A**.
- **Evidence:** `docs/launch/legal-copy.md`.

### PP1.14-S12 — R1 launch gates A and B

- **Deliverable:** `docs/launch/r1-gate.md` with two checklists, each item linking its evidence, signed and dated by the founder.
- **Gate A — invite-only pilot (all required):**
  - [ ] All P0 acceptance tests green; traceability matrix (§11) R1 rows marked done
  - [ ] Internal security review complete, no open critical/high (S06)
  - [ ] Legal documents published, non-v0 (S11)
  - [ ] USE-01 met (S10)
  - [ ] Backups configured and restore drill passed (S08)
  - [ ] CSP enforced; zero unexplained violations in the last 3 report-only days (S03)
  - [ ] ZAP baseline with no open high alerts (S03)
  - [ ] Data export and account deletion working end to end (P1.12 E2E)
  - [ ] Performance thresholds (S01) and accessibility audit (S09) passed or excepted per the rule below
  - [ ] Privacy readiness complete (S07)
- **Gate B — public launch (Gate A plus):**
  - [ ] External penetration test complete, no open critical/high (S06)
  - [ ] Authenticated active ZAP scan, no open high; mediums fixed or accepted (S03)
  - [ ] D-1 counsel confirmation (LEG-01) recorded
  - [ ] Load test passed (S02)
- **Exception rule:** exceptions can never waive security, privacy or legal items; only usability or performance items may be accepted, each with a written reason and a fix date.
- **Owner:** Founder (sign-off), Technical lead (assembling evidence).
- **Effort (estimate):** 1–2 pd.
- **Pass/fail:** each gate passes only when every item is checked (or a permitted exception is recorded) and the founder has signed.
- **Dependencies:** S01–S11.

---

## 6. Dependency graph and order

```
R1 phases ──▶ S01 (performance) ─────────────┐
          ──▶ S03 (security automation) ──▶ S06 (security review, pen test) ──┐
          ──▶ S04 (SEO, analytics, copy) ──▶ S10 (usability, needs events) ────┤
          ──▶ S05 (quality CI) ──▶ S07 (privacy, inventory) ───────────────────┤
PM0.4 ──▶ S08 (staging, backups, restore) ──▶ S02 (load campaign) ─────────────┼──▶ S12 (gates A, B)
                                  └──▶ S06, S10 (staging)                     │
          S09 (accessibility, devices) ───────────────────────────────────────┤
          S11 (legal, copy, maintenance) ─────────────────────────────────────┘
```

**Recommended order:** S08 → S01, S03, S04, S05 (parallel) → S07, S09, S11 (parallel) → S06 (internal) → S10 → S12 Gate A → S02 and S06 (external) → S12 Gate B.

**Critical path to Gate A:** S08 → S03 → S06 (internal) → S12. **To Gate B:** + S02, S06 (external), D-1.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) |
|---|---|
| PERF-01 | S01 |
| PERF-02, PERF-03, SCAL-01 | S02 |
| PERF-04 | S01 |
| SEC-01 | S03 (authz inventory), S06 |
| SEC-02 | S03 (canary), PM0.1 gitleaks |
| SEC-03 | S06 (`sec-03.md`) |
| SEC-04 | S03 (ZAP, upload guard), S06 |
| SEC-05 | S03 (attachment test) |
| SEC-06, COM-01 | S03 (TLS/HSTS), S07 (encryption doc) |
| SEC-07 | S11 (SLA), PM0.1 workflow |
| SEC-08 | S06 |
| PRIV-01 | S05 (generator), S07 |
| PRIV-03 | S07 (runbook + drill) |
| AVL-01, AVL-02 | S08 |
| ACC-A-01 | S09 (+ axe in E2E) |
| USE-01 | S04 (events), S10 |
| L10N-01 (R1), UI-06 | S05 |
| MNT-01 | S11 |
| MNT-02 | S08 (Sentry alerts), P1.1 redaction test |
| SI-09 (analytics) | S04 |
| LEG-03 | S04 (copy), S11 (review, URL) |
| LEG-04, LEG-05 | S11 |
| LEG-01 / D-1 | S07, S12 (Gate B) |
| PORT-01 (plan) | S05 |
| SRS 2.3 browsers | S05, S09 |
| R1 acceptance gate (SRS §7.4) | S12 |

| Plan task | Slice(s) |
|---|---|
| T1, T2 | S01 |
| T3 | S02 |
| T4, T5, T8, T9 | S03 |
| T6, T11 | S06 |
| T7 | S03 (automated), S06 (manual) |
| T10 | S11 |
| T12 | S05 (generator), S07 |
| T13 | S07 |
| T14 | S08 |
| T15 | S09 |
| T16 | S04 (events), S10 |
| T17 | S05 |
| T18 | S08 (alerts), S11 (MNT-01) |
| T19 | S04, S11 |
| T20 | S11 |
| T21 | S04 |
| T22 | S05 |
| T23 | S12 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Authz matrix (`test/authz-matrix.ts`) | S03 | Every later phase must add entries for new routes |
| Lighthouse and size budgets in CI | S01 | Every later UI phase |
| CSP policy + hash check | S03 | Later phases adding scripts/hosts update the policy |
| Sitemap index | S04 | Later public entities (organizations P2.8, challenges P3.3) add sitemaps |
| Analytics event helper (privacy-preserving) | S04 | Later funnels |
| Portability and l10n CI checks | S05 | All later phases |
| Staging scale script and load scenarios | S02 | R2/R3 gates |
| Launch-gate template (`docs/launch/`) | S12 | P2.12 (R2 gate), P3.16 (R3 gate) |

**Boundary with R2 (P2.1+):** the R2 backlog item (optional gender field) is recorded in S07; R2 gates reuse the gate template and evidence structure.

---

## 9. Budget summary

| Slice | Type | Estimate | Note |
|---|---|---|---|
| S01 | Code | ~350 LOC | In range |
| S02 | Mixed | ~90 LOC + ~450 tooling LOC + ~5 pd | Mostly tooling and campaign work; fixes counted in fix PRs |
| S03 | Code | ~360 LOC | In range (tests excluded) |
| S04 | Code | ~330 LOC | In range |
| S05 | Code | ~220 LOC | Below range: verification checks are mostly test code; merging with S04 would mix unrelated features |
| S06 | Readiness | 6–10 pd + external | — |
| S07 | Readiness | 4–6 pd | — |
| S08 | Readiness | 3–4 pd | — |
| S09 | Readiness | 3–4 pd | — |
| S10 | Readiness | 5–7 pd | — |
| S11 | Readiness | 2–3 pd | — |
| S12 | Readiness | 1–2 pd | — |
| **Totals** | | **~1,350 production LOC; ~29–41 pd** + external pen test | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-18):**
- D-a: target phase P1.14 ("14"); mixed format with owners, pass/fail and evidence; S12 links all evidence.
- D-b: internal review then scoped external pen test; launch rules; pilot may start before the external test.
- D-c: hybrid staging (small plans persistent; scale for load campaigns with dates and cost recorded; synthetic data only).
- D-d: Firefox + WebKit nightly E2E, prerendered landing, one-time real-device check.
- D-e: Plausible on public pages + three funnel events, no restricted users, configurable host, Privacy Notice mention, counsel item on hosting.
- D-f: strict CSP report-only one week then enforced, hosts listed, CI hash check, 3-day zero-violation gate.
- D-g: moderated usability test with participant mix, survey volunteers, staging, severity log, pass rule and retest rule.
- D-h: weekly ZAP baseline + one authenticated active scan before launch, reviewed ignore file, gate rules.
- D-i: no sensitive fields in R1; R2 backlog item for optional gender field with prerequisites.
- D-j: two gates (A pilot, B public) with the listed items, founder sign-off, and exceptions only for usability/performance.

**Founder / counsel actions:** confirm the StartupET URL; D-1 hosting confirmation (Gate B); analytics hosting location; earlier counsel items from P1.12; approve load-test and staging costs; engage the external tester.

**Assumptions (please confirm or correct):**
- **A-1:** HSTS max-age follows the plan's 180 days (M0.2 used 1 year); both satisfy COM-01 — the plan value is used unless you prefer 1 year.
- **A-2:** `SessionUser` gains a `processingRestricted` boolean so the web app can suppress analytics events client-side (the server also never records them for restricted users).
- **A-3:** evidence files live in `docs/launch/`; the plan's reference documents (`docs/perf/`, `docs/security/`, `docs/privacy/`, `docs/runbooks/`, `docs/a11y/`, `docs/research/`) remain the detailed records linked from them.
- **A-4:** "all P0 acceptance tests green" is checked from the traceability matrix (§11 of the plan) R1 rows, updated in each phase's PRs.

**Risks:**
- **R-1:** external tester availability and cost could delay Gate B; Gate A allows the invite-only pilot meanwhile.
- **R-2:** load-test campaign costs (scaled staging); mitigated by scheduled scale-up/down and recorded costs.
- **R-3:** CSP may break third-party scripts; report-only week and hash check mitigate.
- **R-4:** recruiting a diverse usability group may take time; start recruitment early (S10 is on the Gate A path).
- **R-5:** counsel timelines (D-1, analytics, retention) block Gate B, not Gate A.

**Gaps:** none within R1 scope; R2 backlog item (gender field) recorded.

**Unresolved questions:** none block S01–S12. A-1 to A-4 are open for your confirmation.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every plan task T1–T23 mapped | Yes (§7) |
| Every listed NFR mapped | Yes (§7) |
| Every deferred item from earlier phases covered | Yes (§1 table) |
| Your decisions D-a to D-j reflected | Yes |
| Code slices sized and justified | Yes (§9; S05 below range justified) |
| Readiness slices have owner, pass/fail and evidence | Yes (S06–S12) |
| Gate slice depends on all others with evidence checkboxes | Yes (S12) |
| Exception rule enforced | Yes (S12) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; no new features; R2 item only recorded |

---

**Release-checklist item added 2026-10-21 (D-170):** Verify log retention is set to 30 days (or the counsel-approved value) wherever logs are stored, and record where.

**Release-checklist item added 2026-10-21 (D-172):** Send a real Sentry test event from production/staging and confirm it carries `environment` = APP_ENV, the release/version and the user ID only, with no cookies, headers, body, query string, email or IP address.

---

## 12. Slice notes

Each P1.14 slice gets a note here when it starts (as in P1.13 §12): scope, files, estimate, tests,
open questions with a recommended option, then the answers (as D-numbers) and what was built.

### PP1.14-S00a — Dependency fixes

**Branch:** `slice/pp1.14-s00a`, from `slice/pp1.14-plan` (PR #114 → #113 → `main`). Built by
Sabona with Claude. Status: **built 2026-12-03 (D-591).**

**What was found (2026-12-03, `npm ls`, `npm view`, the GitHub alert list):**

| Alert | Package | Severity, scope | Where it comes from | Fix |
|---|---|---|---|---|
| #15–#18 | `react-router` 8.5.0 | high, runtime (web) | `apps/web` (pinned `8.5.0`) | 8.5.1 (2026-10-27); latest 8.5.3 (2026-11-24); PRs #89, #90 (8.5.1), #112 (8.5.3) |
| #21 | `cross-spawn` 7.0.6 | critical, dev (Windows batch files) | eslint 10.13 (`^7.0.6`) | 7.1.0+; lockfile only, no override needed; PR #96 (7.1.2). 7.1.0–7.1.2 are 5 days old (2026-11-28/29); the 7-day cooldown doesn't apply to security updates |
| #23 | `terser` 5.51.2 | medium, dev | vite, vitest | 5.51.3+; lockfile only; PR #111 (5.51.4) |
| #9–#13 | `hono` 4.13.13 | medium/low, dev | shadcn CLI → `@modelcontextprotocol/sdk` (`^4.11.4`) | 4.13.16; lockfile only; no PR |
| #7, #8 | `@hono/node-server` 2.1.5 | medium, dev | same | 2.1.6; lockfile only; no PR |
| #6 | `minimatch` 10.2.6 | medium, **runtime** | API: `@sentry/node` 11.9 → `@sentry/bundler-plugins` → glob 13 → minimatch 10; also eslint, typescript-eslint, glob 11 (workbox-build), ts-morph (shadcn) | 11.0.1+; can't be done today (parents need `^10`) |

`npm audit`: 21 (1 critical, 1 high, 19 moderate). Both react-router advisories concern server
rendering and the turbo-stream deserializer; the web is a client-only SPA on Cloudflare Pages, so
neither reaches our use, but the runtime alert is high and the update is a patch.

**The parents have moved since D-565/D-588.** eslint 10.15+, `@eslint/config-array` 0.23.6+,
typescript-eslint 8.74, `@ts-morph/common` 0.29 (shadcn 4.24) and glob 14 now take minimatch `^11`;
`@sentry/bundler-plugins` 11.12+ (so `@sentry/node` ≥ 11.12) takes glob `^14`. Group PR #112 brings
eslint 10.15, typescript-eslint 8.74 and `@sentry/node` 11.18, which would move the API's runtime
chain to glob 14 / minimatch 11. The one parent still holding both back is **workbox-build 7.4.1**
(latest; glob `^11`; dev, the PWA build). So the ignore rules are still needed, and their revisit
note points at workbox-build.

**Scope (as D-589 says, plus the questions below):**

1. `apps/web/package.json`: `react-router` 8.5.0 → 8.5.3 (Q-1), lockfile.
2. Lockfile: `cross-spawn` → 7.1.2 (Q-2).
3. `.github/dependabot.yml`: ignore rules for `glob` (`versions: ['>=14']`) and `minimatch`
   (`versions: ['>=11']`), each with a comment and a revisit note (Q-3). GitHub's docs: `versions`
   rules also filter security updates; `update-types` rules don't, so they wouldn't stop the failing
   runs.
4. The plan's `docs/IMPLEMENTATION_PLAN.md` decision log, handoff, these notes.

**Files:** `apps/web/package.json`, `package-lock.json`, `.github/dependabot.yml`; docs.
**Estimated lines:** ~15 production (1 in `package.json`, ~14 in `dependabot.yml`) + lockfile.
**Tests:** lint, typecheck, depcruise, format:check, `npm test`, `npm run test:int -w
@ayoungvest/api`, the web build and `size-limit`, and the **full Playwright suite** (router upgrade),
run after the integration tests, not alongside (D-586). `npm audit` before and after. Node 26.12.0
here (CI uses 24).

**Open questions (recommended option first):**

- **Q-1 react-router version.** (a) **8.5.3**, the latest patch (out 9 days, past the cooldown):
  #112 would take it there anyway, so the full browser suite runs once on the version we keep;
  (b) 8.5.1 as written in D-589, the smallest fix; #112 moves it to 8.5.3 later and the browser
  suite runs again then. *Recommended: (a).*
- **Q-2 cross-spawn.** (a) **Lockfile only, 7.1.2** (eslint asks `^7.0.6`, so no override; as PR
  #96); (b) an `overrides` entry `cross-spawn: ^7.1.0`, which keeps it fixed if the lockfile is ever
  rebuilt but has to be removed later. *Recommended: (a).*
- **Q-3 Ignore rules.** (a) **`versions` rules** (`glob >=14`, `minimatch >=11`), the comment
  naming D-565/D-588/D-589 and "remove when workbox-build allows glob ≥ 14 and minimatch ≥ 11
  (checked 2026-12-03: 7.4.1, glob `^11`)"; (b) `update-types: semver-major` rules, which match the
  existing style but don't apply to security updates. *Recommended: (a).*
- **Q-4 Alert #6 (minimatch, runtime, open).** With the rule from Q-3 Dependabot should stop trying
  11. (a) **Leave it open until #112 lands** (the API's chain moves to minimatch 11), then check
  what remains (dev only: workbox-build, maybe shadcn) and dismiss it with that reason; (b) dismiss
  now as not used, like #22. *Recommended: (a).* If a Dependabot run on `main` still fails after
  S00a merges, I ask before changing anything else (D-589).
- **Q-5 The other open alerts** (terser #23, hono #9–#13, `@hono/node-server` #7/#8; all dev,
  all lockfile-only within the existing ranges). (a) **Include them in S00a** (`npm update` of
  those three; the same kind of change, the same test run), so `npm audit` drops to the minimatch
  and glob items only; PR #111 then superseded; (b) leave terser to #111 and hono for later
  (#112 doesn't include hono). *Recommended: (a).*
- **Q-6 Superseded Dependabot PRs** (#89, #90, #96, and #111 with Q-5 (a)). (a) **Leave them until
  S00a reaches `main`**: Dependabot closes its own PRs once the update is on the default branch;
  any still open then, I ask you before closing; (b) close them now with a comment pointing at the
  S00a PR. *Recommended: (a).*

**Answers (D-591, the recommended options):** (Q-1) react-router 8.5.3; (Q-2) cross-spawn 7.1.2,
lockfile only; (Q-3) `versions` ignore rules with the workbox-build revisit note; (Q-4) alert #6
open until #112, then checked and dismissed with the reason; (Q-5) terser, hono and
`@hono/node-server` fixed here; (Q-6) the superseded PRs (#89, #90, #96, #111) left for Dependabot
to close once S00a is on `main`, any left open then asked about.

**Built:**

| Path | Change |
|---|---|
| `apps/web/package.json` | `react-router` `8.5.0` → `8.5.3` (exact, as before) |
| `package-lock.json` | react-router 8.5.3, cross-spawn 7.1.2, terser 5.51.4, hono 4.13.23, `@hono/node-server` 2.1.11; nothing else moved |
| `.github/dependabot.yml` | ignore rules `glob >=14`, `minimatch >=11` with the reason and the revisit note |

hono 4.13.23 is 6 days old (2026-11-26), inside the 7-day cooldown; it's what `npm update` takes
within `^4.11.4`, and security fixes don't wait for the cooldown. The others are 7 days or older.

`npm audit` after: 16 moderate, 0 high, 0 critical (was 21: 1 critical, 1 high, 19 moderate). What
remains is the minimatch and glob chain only (eslint, typescript-eslint, ts-morph via shadcn,
workbox-build via vite-plugin-pwa).

**Size:** production lines: 1 changed in `package.json`, 10 added in `dependabot.yml`; plus the
lockfile (5 versions). Estimate ~15.

**Checks (Node 26.12.0, 2026-12-03; CI uses 24):** lint (0 errors; the 10 existing web warnings),
typecheck, depcruise (558 modules, no violations; raw SQL ok), format:check, unit tests (shared
121, api 565, web 573), web build and size-limit (197.85 kB of 250 kB), API integration tests
(728), and the full Playwright suite after them (195 passed, 41 skipped, the same skips as P1.13)
all green.

### PP1.14-S00b — Production services

**Branch:** `slice/pp1.14-s00b`, from `slice/pp1.14-s00a` (#115). Built by Sabona with Claude; the
accounts, secrets, costs and dashboard steps are the founder's (D-589). Status: **built 2026-12-03
(D-592); the founder's steps follow the merge.**

**What production runs today (read 2026-12-03):**

- `render.yaml`: `APP_ENV=preview`; every `S3_*` and `MAIL_*` value is a `preview-placeholder`
  (uploads fail with "storage not configured", email with "email not configured"); no `SENTRY_DSN`
  (the API's Sentry reporter exists, PM0.2-S03, and stays off without it); `PSEUDONYM_SECRET` was
  added by hand in the dashboard (D-567) and isn't listed in the Blueprint.
- `docs/runbooks/email-and-storage-setup.md` (2026-11-20) already covers the domain, Resend and R2
  for the founder; it has no DMARC, Sentry, `APP_ENV` switch or smoke check. `deploy.md` §4 still
  lists the old Render database.
- **A bug the switch would hit:** in `staging`/`production` the config refuses any value containing
  `preview-placeholder`, and `MAIL_SMTP_HOST`/`MAIL_SMTP_PORT` are required even when
  `MAIL_PROVIDER=resend`. The runbook says to leave them as placeholders, so the API would refuse to
  start in production.
- **Order trap:** while `render.yaml` holds the placeholder values, a Blueprint sync (on a push to
  `main`) writes them back over anything the founder sets in the dashboard. The placeholders must
  become `sync: false` and reach `main` **before** the founder enters real values.
- Uploads go through the API (`PutObject` server-side); private files are signed `GET` links the
  browser opens directly. So the R2 buckets need no CORS rule; the smoke check confirms it.
- The web has no Sentry (the plan's §1 table says web + API).
- Production serves version `0` of the four legal documents; v1 is R6's (lawyer), a Gate A item.
- D-239's open before-launch item: review the Sentry and AWS SDK defaults before turning them on.

**Scope (proposed):**

1. `docs/runbooks/production-services.md`, one ordered checklist for the founder, replacing
   `email-and-storage-setup.md` (its content moves in, checked again against the providers' pages
   on the day): (0) the domain, bought in the same Cloudflare account (price from Cloudflare's page,
   the founder approves), Pages custom domain, `pages.dev` redirect; (1) Resend: sending subdomain,
   SPF and DKIM records as Resend shows them, a DMARC record (Q-4); (2) R2: two EU buckets, the
   public bucket's custom domain, a token limited to the two buckets; (3) Sentry: organization and
   API project (Q-5), the DSN; (4) Render: the values, in the order that avoids the sync trap; the
   web origin, the relay and the keep-alive URL moved to the domain; (5) the smoke check; (6) the
   `APP_ENV=production` switch (Q-2). Each step says what to send back (no secrets, ever).
2. `render.yaml`: `S3_*`, `MAIL_*` → `sync: false`; `RESEND_API_KEY`, `SENTRY_DSN`,
   `PSEUDONYM_SECRET` listed as `sync: false`; comments updated. `deploy.md` §4 corrected.
3. `apps/api/src/config/env.ts`: `MAIL_SMTP_HOST`/`MAIL_SMTP_PORT` required only for
   `MAIL_PROVIDER=smtp`; plus Q-3.
4. Smoke check (Q-1): a read-only script `scripts/smoke-production.mjs` run here (health and
   version, `db`/`redis` ok, the public bucket's domain over HTTPS, SPF/DKIM/DMARC records over DNS),
   plus the founder's browser steps (an avatar upload, a private file download, a password reset to
   their inbox with SPF/DKIM/DMARC "pass" in the headers, the Sentry test event checked against
   D-172).
5. D-239: Sentry 11 and AWS SDK defaults read and recorded in the runbook; anything that needs a
   setting changed is done here (for example the SDK's newer checksum defaults against R2).

**Files:** `docs/runbooks/production-services.md` (new), `email-and-storage-setup.md` (removed),
`deploy.md`, `render.yaml`, `apps/api/src/config/env.ts` (+ test), `scripts/smoke-production.mjs`,
Q-1's endpoint and button if chosen; docs.
**Estimated lines:** ~110 production (config ~15, `render.yaml` ~20, smoke script ~60, Q-1 (a)
~25 + the button) + ~250 docs.
**Tests:** `env.test.ts` (Resend without SMTP settings passes in production; SMTP without a host
fails; Q-3's rule); Q-1 (a): integration with an `[SEC-01]` block (visitor 401, member, curator and
moderator 403, admin 200 and audited) and a web unit test; the smoke script run against today's
production in preview mode (it must report the placeholders, not pass). Full checks as usual.

**Open questions (recommended option first):**

- **Q-1 Sentry test event (D-172).** Render's free plan has no shell, so the event must come from the
  running API. (a) **An admin-only `POST /admin/system/test-error`** (audited, 1 a minute) that
  reports a test error with the admin's ID, and a "Send a test error" button on the admin home's
  system card (text for your approval in the build); (b) a one-time `SENTRY_TEST_ON_BOOT=true`
  variable that sends one event at start (no user, so the "user ID only" check can't be seen; the
  founder must remove it after); (c) wait for a real error. *Recommended: (a).*
- **Q-2 The `APP_ENV` switch.** (a) **Two steps:** this PR (placeholders → `sync: false`) merges;
  the founder enters the values; the smoke check passes in `preview`; then a one-line PR sets
  `APP_ENV: production` (a refused value stops the new deploy and Render keeps the old one serving);
  (b) switch it in this PR (the deploy fails until every value is in). *Recommended: (a).*
- **Q-3 What production must have.** (a) **Also require `SENTRY_DSN` and refuse `MAIL_PROVIDER=smtp`
  in `production`** (not `staging`), so production can't run silently without error tracking or
  with a mail server nobody set up; (b) only the SMTP fix. *Recommended: (a).*
- **Q-4 DMARC.** (a) **`p=none` first with aggregate reports to Cloudflare's DMARC Management**
  (in the same dashboard; whether it costs anything checked on the day), then `p=quarantine` after
  two weeks of clean reports (a dated step in the runbook); (b) `p=quarantine` from the start, no
  reports; (c) reports to the founder's own mailbox. *Recommended: (a).*
- **Q-5 Sentry account.** (a) **The free plan, EU data region** (Frankfurt, like Supabase and Render;
  the region can't be changed later), one project for the API now; the plan's limits checked on
  Sentry's pricing page on the day and shown to the founder; (b) the US region. *Recommended: (a).*
- **Q-6 Web error reporting.** (a) **Its own slice after S02** (a new dependency, the bundle budget,
  and the CSP's `connect-src` from S02; the same scrubbing as the API); (b) in S00b. *Recommended:
  (a).*
- **Q-7 Legal documents at version 0.** (a) **Nothing in S00b:** v1 stays with R6 (the lawyer) and is
  a Gate A item; the runbook's last step lists it as open; (b) make the API refuse to start in
  `production` with v0 documents (it would stop the switch until the lawyer is done).
  *Recommended: (a).*

**Answers (D-592, the recommended options):** (Q-1) admin test-error endpoint and button; (Q-2) two
steps, `APP_ENV` in its own PR; (Q-3) production requires `SENTRY_DSN` and Resend; (Q-4) DMARC
`p=none` with Cloudflare reports, `p=quarantine` after two weeks; (Q-5) Sentry free, EU region;
(Q-6) web error reporting in its own slice after S02; (Q-7) legal v1 stays with R6.

**Claude's choices, for review:** the button sits on **Admin → Audit log**, next to "Verify chain"
(the admin home only redirects to the first section; there is no system card); the bucket names and
`S3_REGION` are `sync: false` too, so every storage value is in one place in the dashboard; the smoke
script lives in `tools/ops/` (with its test, run by `npm run test:tools`) and reads DNS through
Cloudflare's public DNS-over-HTTPS (domain names only).

**Built:**

| Path | Change |
|---|---|
| `apps/api/src/config/env.ts` (+ test) | SMTP host and port required only for smtp; production requires `SENTRY_DSN` and refuses smtp |
| `apps/api/src/shared/infrastructure/mailer.factory.ts`, `mailer.smtp.ts` | the optional SMTP settings narrowed before the SMTP mailer is built |
| `apps/api/src/shared/infrastructure/storage.s3.ts` (+ test) | checksums only when required (D-239 review) |
| `apps/api/src/modules/admin/http/admin-system.routes.ts`, `admin/index.ts` | `POST /admin/system/test-error`: admin, rate limited, audited, reports with the admin ID and request ID |
| `apps/api/src/shared/http/rate-limit-policies.ts`, `admin/domain/runtime-limits.ts` | `errorTest` policy (1 a minute per admin), listed in Runtime limits |
| `packages/shared/src/schemas/admin.ts` | `SystemTestErrorResponse` |
| `apps/web/src/features/admin/api.ts`, `hooks.ts`, `audit/pages/AuditLogPage.tsx` (+ test) | the button and its three results |
| `packages/shared/locales/en/admin.json` | `audit.testError.*`, the `errorTest` limit description (texts below) |
| `render.yaml` | storage, email, Sentry and `PSEUDONYM_SECRET` as `sync: false`; SMTP placeholders no longer listed; comments |
| `tools/ops/smoke-production.mjs` (+ test) | the read-only smoke check |
| `docs/runbooks/production-services.md` (new), `deploy.md` §4; `email-and-storage-setup.md` removed | the founder's checklist |

**New texts (need Sabona's approval, voice-and-tone):**

| Key | Text |
|---|---|
| `admin:audit.testError.button` | Send a test error |
| `admin:audit.testError.sending` | Sending… |
| `admin:audit.testError.sent` | Test error sent. It should appear in Sentry within a minute. |
| `admin:audit.testError.off` | Error tracking is off here, so nothing was sent. |
| `admin:audit.testError.failed` | The test error couldn't be sent. Please wait a minute and try again. |
| `admin:limits.descriptions.rateLimit.errorTest` | Test errors an admin sends to error tracking. |

**Smoke check against today's production** (`preview`, 2026-12-03): API health and the web relay
pass (still on `17bdfac`: P1.13 isn't deployed yet); the files domain, DMARC, SPF and DKIM checks
fail, as they should before the domain exists.

**Tests added:** `env.test.ts` (SMTP settings only for smtp; production requires `SENTRY_DSN`,
refuses smtp and the leftover SMTP placeholder); `storage.s3.test.ts` (signed links carry no
checksum parameter; fails without the setting); `rate-limit.test.ts` (the `errorTest` policy);
integration `admin.system.test.ts` (`[SEC-01]` visitor 401, member, curator and moderator 403,
missing CSRF token 403, nothing reported; an admin's call reports one error with the admin ID and
request ID only, is audited, and the second within a minute gets 429); web
`AuditLogPage.test.tsx` (the three results); browser `admin/shell.spec.ts` (the button on the
real stack and the audit entry; desktop only, one a minute); `tools/ops/smoke-production.test.mjs`.

**Size:** production code about 150 lines added (config 25, mailer 10, storage 5, endpoint and
wiring 45, policy 3, schema 4, web 45, `render.yaml` net +10), plus the smoke script (~110, run by
hand; tooling) and ~200 lines of runbook. Estimate ~110.

**Checks (Node 26.12.0, 2026-12-03; CI uses 24):** lint (0 errors; the 10 existing web warnings),
typecheck, depcruise (558 modules, no violations; raw SQL ok), format:check, tool tests (93), unit
tests (shared 121, api 571, web 576), web build and size-limit (197.82 kB of 250 kB), API
integration tests (731), then the browser specs touched: `admin/shell.spec.ts` (12 passed, 3
skipped by design) and `admin/settings.spec.ts` alone in `platform-wide` (5 passed). All green.

### PP1.14-S04 — SEO, sitemaps and LEG-03

**Branch:** `slice/pp1.14-s04`, from `slice/pp1.14-s00b` (#116). Built by Sabona with Claude.
Status: **built 2026-12-03 (D-593).** Analytics moved to S07
(D-589), so S04 is sitemaps, `robots.txt` and the designation disclaimer.

**What exists (read 2026-12-03):**

- `/sitemap-opportunities.xml`: a Pages Function relays the API's `GET /sitemaps/opportunities.xml`
  (built on request from open, verified listings not under review; at most 5,000; cached an hour;
  P1.10, D-430). No sitemap index, and no sitemap for profiles or projects.
- The indexing rules already exist: a profile is indexable when a visitor could open it
  (`canViewProfile` with no viewer: active, not deleted, visible to moderation, `public`); a project
  when a visitor sees its summary (`ProjectMetaService.previewable`). Everything else gets
  `X-Robots-Tag: noindex`.
- `https://ayoungvest.pages.dev/robots.txt` returns the app's `index.html` (no `robots.txt`).
- A processing-restricted account (P1.12) leaves search, picks and suggestions, but its public
  profile still opens.
- The only footer is in `PublicLayout`, and it shows only when a footer link is enabled. The legal
  links wait for the legal review, so today there's no footer at all. The signed-in layout has none.
  There's no help or FAQ page.
- The StartupET address is open question Q-29 (the founder supplies it). A web search found no
  official address to propose.
- Copy review (LEG-03, "no UI copy implies designation"): the English strings mention "startup" only
  as a vocabulary label (`vocab:…startup`, "Startup") and "official source" only for opportunities.
  Nothing implies designation.

**Scope (proposed):**

1. API: `GET /sitemaps/profiles.xml` and `GET /sitemaps/projects.xml`, the same pattern and limits
   as opportunities. The eligibility is the existing visitor rules as queries, through ports in each
   module. Plus `GET /sitemaps/index.xml` listing the three.
2. Web edge (Pages Functions): `/sitemap.xml` (the index), `/sitemap-profiles.xml`,
   `/sitemap-projects.xml` relayed like the opportunities one; `/robots.txt` (Q-3); `_routes.json`.
3. LEG-03: the footer line and help note (Q-5, Q-6, Q-7); the footer shows even without legal links.
4. Notes, evidence in `docs/launch/seo.md` (what's indexed and why, with the checks below).

**Files:** `apps/api/src/modules/{profiles,projects}/…` (port, Prisma query, service, route),
an index route; `functions/sitemap.xml.ts`, `functions/sitemap-profiles.xml.ts`,
`functions/sitemap-projects.xml.ts`, `functions/robots.txt.ts`, `apps/web/edge/edge.ts`,
`apps/web/public/_routes.json`; `PublicLayout.tsx`, `AppLayout.tsx`, the project editor; a link
constant; `packages/shared/locales/en/*.json`.
**Estimated lines:** ~350 production (API ~170, edge ~70, web ~70, texts ~40).
**Tests:** integration: each sitemap lists exactly the eligible items (members-only, hidden, deleted,
suspended, draft, private, archived and Q-2's restricted accounts left out), with `lastmod`, the 5,000
cap and the cache header; edge unit tests (relay paths, `robots.txt` built from the request's origin,
the content types); web unit: the footer line on the public and signed-in layouts, the link once a
URL is set; browser: `layouts.spec.ts` checks the line on a public and a signed-in page (with axe).

**Open questions (recommended option first):**

- **Q-1 How the sitemaps are served.** (a) **Built by the API on request and relayed by Pages
  Functions, cached an hour**, like the opportunities sitemap (no job, nothing stored, and R2 isn't
  set up yet); (b) a daily job writing them to the public R2 bucket (the 2026-10-18 plan), after
  S00b's R2 exists. *Recommended: (a).*
- **Q-2 Processing-restricted accounts.** (a) **Left out of the profiles sitemap**, as they're left
  out of search and suggestions; their projects stay listed (the restriction concerns the person's
  data); (b) listed while their profile is public. *Recommended: (a).*
- **Q-3 `robots.txt`.** (a) **A Pages Function** that writes the sitemap line from the request's own
  origin (right on `pages.dev` now and on the domain later). It disallows `/admin`, `/settings`,
  `/api`, plus the signed-in and link-only pages (`/onboarding`, `/notifications`, `/invitations`,
  `/profile/edit`, `/projects/new`, `/account/`, `/reset-password`, `/verify-email`, `/appeal`,
  `/appeals/`). (b) A static file with today's address, changed when the domain comes. *Recommended:
  (a).* `robots.txt` is guidance for crawlers, not protection; the pages stay protected by the API.
- **Q-4 `pages.dev` once the domain exists.** (a) **A Cloudflare Bulk Redirect** from `pages.dev` to
  the domain, done by the founder in the dashboard and added to `production-services.md` §1 (no
  code, and no Function call per page view on the free plan); (b) a Pages middleware redirecting every
  request (it would run a Function on every page view). *Recommended: (a).*
- **Q-5 Where the disclaimer shows.** (a) **The public footer** (always, now even without legal
  links), **a line at the bottom of the signed-in layout**, and **a note in the project editor**
  (where founders describe their startup); (b) the public footer only. *Recommended: (a).*
- **Q-6 The StartupET link.** (a) **Ship the text now without a link**; the founder supplies the
  official address (Q-29) and a one-line change adds it (a constant, with a test that it's
  `https://`); (b) wait for the address before building. *Recommended: (a).*
- **Q-7 The texts** (voice-and-tone; for your approval or changes):
  - Footer and signed-in line: "AyoungVest doesn't grant startup designation. Designation comes only
    from the official StartupET platform." (once there's a link, "StartupET platform" is the link).
  - Project editor note: "Publishing a project on AyoungVest doesn't make it a designated startup.
    To apply for designation, use the official StartupET platform."

**Answers (D-593, the recommended options; the texts in Q-7 approved as written):** (Q-1) API on
request, relayed by Pages Functions; (Q-2) restricted accounts left out; (Q-3) `robots.txt` as a Pages
Function; (Q-4) Bulk Redirect for `pages.dev` (runbook §1.4); (Q-5) public footer, signed-in layout
and project editor; (Q-6) no link until the founder supplies the address; (Q-7) the two texts.

**Claude's choices, for review:** the sitemaps live in a new `seo` module (it reads profiles, projects
and privacy through their indexes; nothing imports it, so no cycle); archived projects aren't listed
(the 2026-10-18 spec) though their pages stay indexable when linked; each text's second sentence is
the link once the address exists (inline tags would break the pseudo-locale); the curly apostrophe
(’), as most strings use.

**Built:**

| Path | Change |
|---|---|
| `apps/api/src/modules/seo/` (new: index, `application/ports.ts`, `sitemaps.service.ts`, `http/sitemaps.routes.ts`); `modules/index.ts` | `GET /sitemaps/index.xml`, `/sitemaps/profiles.xml`, `/sitemaps/projects.xml` |
| `profiles/infrastructure/prisma-profile-sitemap.ts`, `profiles/index.ts` | public profiles of active accounts, minus the given IDs |
| `projects/infrastructure/prisma-project-sitemap.ts`, `projects/index.ts` | published public-summary projects |
| `apps/web/edge/edge.ts`; `functions/sitemap.xml.ts`, `sitemap-profiles.xml.ts`, `sitemap-projects.xml.ts`, `robots.txt.ts`; `_routes.json` | the relays and `robots.txt` |
| `apps/web/src/shared/components/DesignationNotice.tsx`, `shared/config/links.ts` | the notice and the StartupET constant |
| `PublicLayout.tsx`, `AppLayout.tsx`, `ProjectEditPage.tsx` | where it shows |
| `packages/shared/locales/en/common.json` | `designation.*` |
| `docs/runbooks/production-services.md` §1.4, `docs/launch/seo.md` | the redirect step; the evidence |

**Tests:** integration `seo.sitemaps.test.ts` (the index; profiles: members-only, suspended, banned,
hidden, deleted and restricted left out; projects: draft, archived, members, invited, private, hidden,
removed and deleted left out; `lastmod`, content type, cache header; an empty sitemap is valid);
edge (the three relays, `robots.txt` on two origins); web `DesignationNotice.test.tsx` (no link while
unknown; the link, new tab, `rel`; https only; both layouts); browser `layouts.spec.ts` (a public and a
signed-in page, both sizes, with axe).

**Size:** production code about 230 lines added (API ~120: `seo` module ~85, the two queries ~40;
edge ~65; web ~55; texts 4) and 13 changed. Estimate ~350.

**Checks (Node 26.12.0, 2026-12-03; CI uses 24):** lint (0 errors; the 10 existing web warnings),
typecheck, depcruise (564 modules, no violations; raw SQL ok), format:check, gitleaks-allow, unit
tests (shared 121, api 571, web 584), API integration tests (735), then the **full Playwright suite**
(every page has the notice now): 191 passed, 42 skipped by design, 2 failed — the old "no footer yet"
test (D-197) on both sizes, now "a footer with no legal links yet"; `layouts.spec.ts` again: 25
passed, 6 skipped. All green.

### PP1.14-S01 — Authorization inventory and rate-limit attachment

**Branch:** `slice/pp1.14-s01`, from `slice/pp1.14-s04` (#117). Built by Sabona with Claude.
Status: **built 2026-12-03 (D-594); checks below.** Baseline: the 2026-10-18
S03's first two bullets (SEC-01 inventory, SEC-05 attachment test); the rest of that S03 is now
S02/S03 (D-589).

**What exists (read 2026-12-03, by walking the Express router in a throwaway test):**

- **214 routes** under `/api/v1` (GET 89, POST 68, DELETE 24, PUT 19, PATCH 14). By area: `me` 44,
  `projects` 40, `admin` 33, `curation` 16, `auth` 10, `moderation` 8, and 63 more across 22 areas.
  (§0 said 199; S00b and S04 added five, and the count was from an older reading.)
- Guards: `requireAuth` (401), `requireVerified` / `socialAction` (403 `EMAIL_NOT_VERIFIED`),
  `requireRole(...)` (401, then 403 `FORBIDDEN`), `requireRecentAuth` (403 `REAUTH_REQUIRED`), CSRF on
  every write. Some checks also sit in services (for example the moderation queues by role).
- Express 5 reports every guard as an anonymous function, so the routes can't be read for their
  guards by name. **Rate limits** are attached with `container.rateLimit(policy)` (also anonymous).
- `[SEC-01]` blocks: 36, in 26 of 105 integration files, each for its own routes. There's no list
  of every route, so a new route without a check goes unnoticed.
- The rate-limit mechanism has unit tests (`rate-limit.test.ts`, including 429); nothing checks that
  each policy is attached to its routes.

**Scope (as proposed; built below):**

1. `apps/api/test/authz/matrix.ts`: one line per route, `'METHOD /path': access`, where access is
   `public`, `member`, `verified`, or a role list (`['admin']`, `['moderator', 'admin']`, …), with
   flags where needed (`recentAuth`, `selfOnly`, `ownerOnly`).
2. `apps/api/test/integration/authz-inventory.test.ts`: walks the router; **fails on any route
   without an entry, and on any entry whose route is gone**. For each route it sends one request
   for each of six actors: visitor, unverified member, member, curator, moderator, admin. Path IDs
   are random UUIDs and bodies are empty, with CSRF tokens. It checks that the denied ones get 401 or
   403 with a gate code (`UNAUTHENTICATED`, `EMAIL_NOT_VERIFIED`, `FORBIDDEN`), and that the allowed
   ones don't (they get the handler's answer: 400/404/422/200, or `REAUTH_REQUIRED`). Routes that
   change the session (sign-out, password change, account deletion) get a session of their own.
3. **Rate-limit attachment (Q-3):** `createRateLimit` marks each handler with its policy name (about
   10 production lines). `rate-limit-attachment.test.ts` compares every route's policies with an
   expected table, and checks that every policy is attached somewhere. `message` and `ai` are
   exempt until R2/R3. One request per policy, with that policy's limit set to 1, gets the 429.
4. `docs/launch/security-automation.md` (the first part): what the inventory covers and how to add a
   route.

**Files:** `apps/api/src/shared/http/middleware/rate-limit.ts` (the mark);
`apps/api/test/authz/matrix.ts`, `apps/api/test/authz/probe.ts`,
`apps/api/test/integration/authz-inventory.test.ts`, `rate-limit-attachment.test.ts`; docs.
**Estimated lines:** ~10 production; ~650 test (matrix ~230, probe and tests ~420). Not split: the
production part is tiny (D-562 splits by production lines).
**Tests:** the inventory itself; a planted unlisted route fails it, and a planted route whose guard
is weaker than its entry fails it (both shown in the notes, not committed); a policy taken off a
route fails the attachment test.

**Answers (Sabona, 2026-12-03; D-594):**

- **Q-1 How access is checked:** (a) by behaviour, a real request per route and actor.
- **Q-2 Another member's resources (IDOR):** (a) not in the inventory; it checks the gate only.
  Ownership stays in the feature tests, and the `selfOnly`/`ownerOnly` flags list routes for R1.
- **Q-3 Rate-limit attachment:** (a) each handler is marked with its policy name; a route-to-policy
  table is checked without requests; one 429 per policy with its limit set to 1.
- **Q-4 Where it runs:** (a) in the integration suite, on every PR.
- **Q-5 A route weaker than expected:** **(b) fixed as found, inside S01** (not the recommended
  option). Each fix is listed under "Fixes found" below and in the PR body; a fix that needs new
  user-visible text waits for that text's approval.

**Built (2026-12-03):**

- `shared/http/middleware/rate-limit-mark.ts`: `markRateLimit` / `rateLimitPoliciesOf` (a
  non-enumerable symbol on the handler). `createRateLimit` marks each rule's handler; the search tier
  middleware marks itself with its three tiers. It's a file of its own so `search/http` doesn't
  import the limiter.
- `test/authz/routes.ts` walks `app.router` → `/api/v1` → the nested routers, and gives each route
  its policies (its own handlers plus `router.use` handlers before it, as for `health` and the
  avatar `upload`). `test/authz/matrix.ts` (214 lines: 34 public, 68 member, 55 verified, 57 by
  role; 9 `recentAuth`, 1 `session`, 35 `ownerOnly`, 17 `selfOnly`). It was written from the route
  source, guard aliases resolved by hand, then checked for intent against the route comments, and
  not copied from test output. `test/authz/probe.ts` creates the six actors, fills the paths and
  compares the answers. A `recentAuth` route must answer allowed actors 403 `REAUTH_REQUIRED`
  (probe actors never re-entered their password), and any 5xx fails.
- `authz-inventory.test.ts` (1,284 requests, about 5 s; limits raised to 10,000 for that app only)
  and `rate-limit-attachment.test.ts` (30 limited routes; all policies but `message` and `ai`
  attached; one 429 per policy for 22 policies, checked against that policy's Redis counter
  because the search tiers share a handler). `buildTestApp` takes a `config` patch for the limits,
  so no `process.env` change leaks to other files, and `test/helpers/rate-limit.ts` clears the
  counters afterwards.
- `docs/launch/security-automation.md` (first part): coverage, how to add a route, findings.
- Only sign-out needs its own session. Password change and account deletion stop at
  `REAUTH_REQUIRED`, so the actors' sessions survive.

**Fixes found (D-594 Q-5 b):**

- **`POST /moderation/users/:id/actions`:** the gate let curators through (the `staff` list
  includes curators for the curation queue). The domain rule `canAct` always refused them, but only
  after the body check and the account lookup. So a curator got 422 or 404 instead of 403, and could
  tell whether an account ID exists. The gate is now `requireRole('moderator', 'admin')`. A new
  `[SEC-01]` test in `moderation.accounts.test.ts` sends a real account with a valid body, an empty
  body and an unknown ID, and checks 403 `FORBIDDEN` with the account unchanged. It and the
  inventory fail on the old gate (422 `VALIDATION_FAILED`). No web change: the account actions are
  on the admin user page, which curators can't open. No new text.
- No other route answered differently from its intended access. Two draft lines were wrong, not the
  routes: `GET /users/:userId/connections` and `/mutual-connections` are for signed-in members
  (D-286); the source reading had missed their `...list` alias.

**Negative checks (planted, run, reverted; not committed):** an unlisted `GET /authz-planted`
failed the first inventory test. `GET /admin/settings` without its admin guard failed the second
(200 for visitor, unverified, member, curator, moderator). `connectionsList` removed from the
network routes failed all three attachment tests.

**Actual lines:** production 35 added, 4 removed (`rate-limit-mark.ts` 22, `rate-limit.ts` 4,
`search-rate-limit.ts` 4, `moderation.routes.ts` 5); tests about 770 (matrix 271, probe 117, routes
56, inventory 72, attachment 202, helpers 14, unit 12, moderation 20). The matrix was estimated at
about 230 lines and the tests at 420; the attachment test's `TRIP` table with valid bodies made the
difference.

### PP1.14-S02 — Web security headers and CSP

**Branch:** `slice/pp1.14-s02`, from `slice/pp1.14-s01` (#118). Built by Sabona with Claude.
Status: **built 2026-12-03 (D-595); checks below.** Baseline: §0.3's S02 row
(SEC-04, A-12; the build-secret canary for SEC-02), D-590 Q-1 (HSTS 1 year with
`includeSubDomains`) and Q-2 (report-only for one week in production, then enforced once the last 3
days have no unexplained violations).

**What exists (read 2026-12-03):**

- The web on Cloudflare Pages sends **no security headers**: no `_headers` file. `public/` has only
  `_routes.json`.
- Pages Functions serve `/api/*` (the relay; the API's own helmet headers pass through), the link
  previews `/u/:id`, `/projects/:id`, `/opportunities/:id` (the app's HTML with tags; `edge.ts`
  builds a new `Response` with only `Content-Type`), `/robots.txt` and the sitemaps. **Cloudflare
  doesn't apply `_headers` to Function responses**, so the preview pages need the headers set in
  code as well.
- The built `index.html` has one inline script, the theme script (PM0.3-S01): today
  `sha256-Ef3Ez9dYL14bcZpcgju2M2vR1NUA2/jqyY0InUJHlS8=`. No `eval`, no `new Function`, no
  `dangerouslySetInnerHTML`, no iframes; the service worker is `/sw.js` (self).
- Three bundles add `<style>` elements at run time (Sonner toasts, Radix scroll lock), so
  `style-src` needs `'unsafe-inline'`. A static site can't use nonces. Styles can't run script.
- The web calls the API on its own origin (`/api/v1`, relayed). Uploads go through the API as
  `FormData`, so nothing connects to storage directly. Fonts are self-hosted (`@fontsource`). The
  crop dialog shows `blob:` images.
- Images: avatars and public media come from `S3_PUBLIC_BASE_URL`, and private project media from
  signed links. In production that's Cloudflare R2: signed links on
  `https://<ACCOUNT_ID>.eu.r2.cloudflarestorage.com`, and the public bucket on its custom domain
  (`files.<domain>`), which comes with the domain (`production-services.md` §2). Locally it's RustFS
  on `http://localhost:9000`.
- The browser tests serve the built app with `vite preview` (`--mode test`), which can send headers.
- CI's `build` step already builds the web; `check-web-prod-bundle.mjs` and `check-vite-env.mjs`
  check the bundle and `VITE_*` names, but nothing checks that no server value is in the build.

**Scope (proposed):**

1. `apps/web/edge/security-headers.ts`: one module builds the header set: CSP, `X-Content-Type-Options`,
   `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`, `Cross-Origin-Opener-Policy`, HSTS.
   It holds the theme script's hash and the mode (Q-2).
2. Where they're sent (Q-1): the Vite build writes `dist/_headers` from the module for the static
   files; `functions/_middleware.ts` adds the same headers to every Function response except `/api/*`;
   `vite preview` sends them **enforced** in the browser tests.
3. CSP (proposed): `default-src 'self'; script-src 'self' 'sha256-…'; style-src 'self' 'unsafe-inline';
   img-src 'self' data: blob: <storage (Q-3)>; font-src 'self'; connect-src 'self'; worker-src 'self';
   manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';
   upgrade-insecure-requests; report-uri /api/v1/csp-reports; report-to csp`.
4. The report endpoint (Q-4) in the API, with its line in the authz matrix and the rate-limit table
   (the S01 tests require both).
5. CI checks (Q-6, Q-7): the CSP hash check and the build-secret canary, as steps after the existing
   build step.
6. `docs/launch/security-automation.md`: the header set, the report-only week and how to read the
   reports; `production-services.md`: what to check after the deploy.

**Files:** `apps/web/edge/security-headers.ts` (+ test), `apps/web/vite.config.ts`,
`functions/_middleware.ts`, an API route for the reports (+ policy, matrix, table),
`tools/ci/check-csp-hash.mjs`, `tools/ci/check-build-secrets.mjs` (+ tests), `ci.yml` (two steps),
docs. **Estimated lines:** ~230 production (headers module ~90, middleware and Vite ~35, report
endpoint ~60, CI tools ~45), ~300 tests. No new user-visible text. No new workflow (D-519).
**Tests:** header unit tests; the full browser suite under the enforced policy (it shows on every
page); the hash check fails on a changed theme script; the canary fails on a planted secret
(shown in the notes, not committed); the report endpoint (types, size, limit, what's logged).

**Answers (Sabona, 2026-12-03; D-595: the recommended option for each):** Q-1 (a) one module,
three outlets; Q-2 (a) a constant, enforcing in its own PR after the week; Q-3 (a) R2's signed-link
host hard-coded, the files domain added with the domain; Q-4 (a) the report endpoint logs only;
Q-5 (a) the full header set; Q-6 (a) the canary in the CI build step; Q-7 (a) the CI hash check.
The options as asked:

- **Q-1 Where the headers are defined.** (a) **One module, three outlets:** the Vite build writes
  `dist/_headers` from it, `functions/_middleware.ts` adds the same headers to Function responses
  (not `/api/*`), and `vite preview` sends them enforced, so every browser test runs under the
  policy; (b) a hand-written `public/_headers`, with the same values copied into the preview code.
  *Recommended: (a).*
- **Q-2 The report-only → enforce switch.** (a) **A constant in the module**, starting at
  `report-only`; enforcing it is its own one-line PR after the week (D-590 Q-2), recorded as a
  D-number. The browser tests always enforce; (b) a Pages environment variable (no code change,
  but it still needs a redeploy, and git doesn't record when it changed). *Recommended: (a).*
- **Q-3 Storage hosts in `img-src`.** (a) **Hard-code `https://*.eu.r2.cloudflarestorage.com`** (the
  signed links; the account ID stays out of git) and add `https://files.<domain>` in the domain PR
  that also sets up the `pages.dev` redirect. The browser tests add `http://localhost:9000`; (b) a
  Pages variable `CSP_IMG_SOURCES` the founder sets, read at build time and by the Functions (one more
  founder step, but no code change for the domain). *Recommended: (a).*
- **Q-4 The report endpoint.** (a) **`POST /api/v1/csp-reports`, public.** It takes
  `application/csp-report` and `application/reports+json` up to 16 KB, has a per-IP limit (new
  policy `cspReport`, 30 a minute) and answers 204. It logs one warn line per violation: directive,
  blocked origin (no path or query), page path (no query), and script file and line. No IP, cookie
  or query string. Not sent to Sentry, because browser extensions cause noise, and D-590 says
  "logged"; (b) the same, and also to Sentry. *Recommended: (a).*
- **Q-5 The other headers.** (a) **`X-Content-Type-Options: nosniff`;
  `Referrer-Policy: strict-origin-when-cross-origin`; `Permissions-Policy: camera=(), microphone=(),
  geolocation=(), payment=(), usb=(), browsing-topics=()`; `X-Frame-Options: DENY` (old browsers,
  alongside `frame-ancestors`); `Cross-Origin-Opener-Policy: same-origin`;
  `Strict-Transport-Security: max-age=31536000; includeSubDomains`** (D-590 Q-1; `pages.dev` is
  already HSTS-preloaded, so it matters on the domain). The file picker isn't affected by `camera=()`;
  (b) the same without COOP. *Recommended: (a).*
- **Q-6 The build-secret canary (SEC-02).** (a) **In the existing CI build step:** set a canary
  in a non-`VITE_` variable for that step, then `tools/ci/check-build-secrets.mjs` fails if the
  canary, or any value of a secret-looking variable in the step's environment (`KEY`, `SECRET`,
  `TOKEN`, `PASSWORD`, `DSN`), appears in `apps/web/dist`. No extra build and no new workflow; (b) a
  weekly workflow with its own build. *Recommended: (a).*
- **Q-7 The CSP hash check.** (a) **`tools/ci/check-csp-hash.mjs` after the build:** it hashes every
  inline script in the built `index.html` and fails unless the hashes are exactly the module's. The
  browser tests under the enforced policy catch the same thing later; (b) compute the hash at build
  time and drop the check. The Functions are bundled from source, not from `dist`, so they couldn't
  read it. *Recommended: (a).*

**Text approved (Sabona, 2026-12-03):** the `cspReport` row on Admin → Runtime limits: "Reports
browsers send when the site’s security policy blocks something."

**Built (2026-12-03):**

- `apps/web/edge/security-headers.ts` (`CSP_MODE = 'report-only'`, `INLINE_SCRIPT_HASHES`,
  `STORAGE_IMG_SOURCES`, `securityHeaders()`, `headersFile()`, `withSecurityHeaders()`). The Vite
  plugin `av-security-headers` writes `dist/_headers`. `functions/_middleware.ts` adds the headers to
  every Function response but `/api/*`. `vite preview` sends them enforced, with
  `http://localhost:9000` for local images. The shared browser fixture records
  `securitypolicyviolation` events and fails a test that has any.
- The API module `csp-reports`: `POST /csp-reports` (public, CSRF-exempt, `cspReport` 30 a minute
  per IP, 16 KB, 204). `domain/violation.ts` keeps only the directive, blocked origin, page path and
  script position from either report format, at most 10 per request. One warn line per violation
  (`csp violation`). The route has its matrix line and rate-limit table line (S01's tests require
  both). The runtime-limits row has the approved text.
- CI: `AV_BUILD_CANARY` on the build step, then `check-build-secrets.mjs` and `check-csp-hash.mjs`
  (both with tests). No new workflow.
- `tools/ops/smoke-production.mjs` now also checks the headers on `/` and on `/robots.txt` (a
  Function), and that the files domain is in `img-src`. `production-services.md` §6.2 and §8: the
  files-domain line before enforcing, and how the founder reads the report-only week's logs.
- Evidence: `docs/launch/security-automation.md`.

**Found while building:**

- **Chrome ignores `report-uri` when `report-to` is present, and in the browser tests Chromium
  never delivered `report-to` reports.** Its Reporting API queued each report and tried to send it,
  then queued it again. Nothing arrived, with a relative or an absolute endpoint, and not even at a
  local server that accepted every request. `report-uri` reports arrived at once. The policy now
  uses **`report-uri` only** (no `report-to`, no `Reporting-Endpoints`). This changes a detail of
  the policy proposed in these notes, not an answer; the endpoint still accepts both formats.
- **Zod 4's `new Function` probe:** the first enforced browser run failed on `/opportunities` with
  `script-src blocked eval`. Zod 4 checks once whether `new Function` works, to speed up object
  parsing. The check is caught, but under the policy every page that parses data would report it.
  The web now sets `config({ jitless: true })` before anything parses
  (`src/app/zod-config.ts`, imported first in `main.tsx`). There's one Zod copy, so the setting
  reaches the shared schemas too. The API, which has no CSP, keeps the fast path.
- The policy has no `upgrade-insecure-requests`: it's ignored while report-only, every allowed
  source is https, and in the browser tests it would upgrade the local `http://localhost:9000`
  images.

**Negative checks (planted, run, reverted; not committed):** a production build with
`envPrefix: ['VITE_', 'AV_']` and `import.meta.env.AV_BUILD_CANARY` read in `main.tsx` failed
`check-build-secrets` (`assets/index-….js  AV_BUILD_CANARY`; the value isn't printed). A theme
script changed by one character fails `check-csp-hash` (unit test). An injected inline script is
blocked, and its report reaches the API (`security-headers.spec.ts`).

**Actual lines:** production about 500: web 147 (headers module 112, Vite 16, middleware 12, Zod 7),
API 197 (violation parsing 140, route and module 49, wiring 8), CI tools 126 and two CI steps (12),
smoke check 30. Tests about 590. The estimate was about 230: the violation parser keeps only safe
fields from two report formats (140 instead of about 30), and the smoke check and the browser
fixture were added. Not split: D-562 splits at about 750–850 lines, and the parts depend on each
other (the endpoint needs the policy that reports to it).

**CI fixes (2026-12-04, D-603):** CI's browser job failed on this PR and every one above it. There,
the signed storage links point at `http://rustfs:9000` (the service's name), which the preview's
`img-src` didn't allow: the upload test saw 22 violations, and their reports used up the
`cspReport` limit before the report test ran (429). The preview now allows both hosts. Gitleaks
flagged the invented Resend key in `check-build-secrets.test.mjs` (commit `2bbb457`): its two
lines are fingerprinted in `.gitleaksignore` and listed in the PM0.1-S06 table, and the value is
now obviously fake.

### PP1.14-S03 — Uploads, transport and ZAP

**Branch:** `slice/pp1.14-s03`, from `slice/pp1.14-s02` (#119). Built by Sabona with Claude.
Status: **built 2026-12-03 (D-596); the ZAP scan runs first after the merge (below).** Baseline: §0.3's S03
row: the OOXML guard, a verified TLS database connection required in production, `TRUST_PROXY`
re-verified, and a weekly ZAP baseline against the local stack (D-590 Q-3: weekly and by hand).

**What exists (read 2026-12-03):**

- **Uploads:** project documents (PP1.6-S07) are PDF, Word, Excel or PowerPoint, 10 MB at most, 3
  per project. `projects/infrastructure/document-validator.ts` reads the zip's central directory and
  inflates **only** `[Content_Types].xml`, capped at 1 MB, to find the main part and refuse macros.
  So the server never unpacks a whole file, and a zip bomb can't hurt it. The risk is to people who
  download and open the file. Nothing checks the total unpacked size or the entry count. A refused
  document is a 415 `UNSUPPORTED_TYPE`, which the project editor shows as the generic "This type of
  content can't be sent here."
- XML compresses 10–20×, so an ordinary 10 MB `.xlsx` of data can unpack to more than 50 MB.
  Images inside `.pptx` and `.docx` are stored already compressed.
- **Database TLS:** every URL Node's `pg` reads uses `sslmode=verify-full` with the committed
  Supabase CA (`NODE_EXTRA_CA_CERTS`, D-400), including Render's `DATABASE_URL`. Prisma's migration
  engine (`MIGRATION_DATABASE_URL`) and `pg_dump` (backups) use `require`, because they don't
  understand `verify-full`. D-400 left checking their certificates as a follow-up. **Nothing makes
  the API refuse to start with a weaker `DATABASE_URL`.**
- **Redis** is Render Key Value on the private network only (`ipAllowList: []`, `redis://`).
  Render doesn't offer TLS for internal connections, so the plan's "Redis over TLS" doesn't apply
  while it's internal-only.
- **`TRUST_PROXY=1`** (D-190: Render's load balancer, one hop). The web relay sends the visitor's IP
  in its own header with a shared secret (D-416), so the hop count matters only for direct calls
  to the API. The request log has `clientIp` (masked) and `xffCount`, and each answer carries
  `X-Request-Id`, so one log line shows what the API saw. Only the founder can read Render's logs.
- **ZAP:** nothing yet. CI's browser-test job already starts Postgres, Redis, Mailpit and RustFS,
  builds the API and web, and serves the web with `vite preview`, which now sends the enforced CSP
  (S02). `security.yml` shows the weekly pattern: a scheduled job that opens or updates an issue
  labelled `security`.

**Scope (proposed):**

1. **Document guard** (Q-1, Q-2): measure the unpacked size of an Office file and count its
   entries; refuse over the limits.
2. **Config:** in `preview` and `production`, `DATABASE_URL` must say `sslmode=verify-full` (Q-3);
   the problem names the variable, never the URL.
3. **`TRUST_PROXY` check** (Q-4): a procedure with the founder, recorded in `docs/runbooks/deploy.md`
   and `docs/launch/security-automation.md`.
4. **ZAP** (Q-5, Q-6): `.github/workflows/zap-baseline.yml`, weekly and by hand, against the local
   stack; `.zap/rules.tsv` (each ignored rule with a reason); `tools/ci/zap-gate.mjs` (+ test) fails
   on medium or high alerts the file doesn't accept, and the workflow opens or updates a `security`
   issue.
5. Docs: `security-automation.md` (S03 part), the encryption-in-transit notes, the runbook.

**Files:** `projects/infrastructure/document-validator.ts` (+ test), maybe a new error code and web
text (Q-2), `config/env.ts` (+ test), the ZAP workflow, `.zap/rules.tsv`, `tools/ci/zap-gate.mjs`
(+ test), docs. **Estimated lines:** ~200 production (guard ~60, config ~20, gate ~70, workflow ~50),
~200 tests. No CI minutes on PRs: ZAP runs weekly, about 10 minutes.

**Answers (Sabona, 2026-12-03; D-596: the recommended option for each):** Q-1 (a) unpack as a
stream; Q-2 (a) 50 MB and 1,000 entries, with the new code and its text (approved with the option);
Q-3 (a) `verify-full` required in preview and production; Q-4 (a) checked with the founder after
the next deploy; Q-5 (a) the web with the AJAX spider; Q-6 (a) medium/high fail and open a
`security` issue. The options as asked:

- **Q-1 How the document guard measures.** (a) **Unpack every entry as a stream, discarding the
  output, and stop as soon as the total passes the limit.** The sizes the file declares can be
  forged, so only unpacking gives the real size. It runs off the main thread (zlib's async
  stream), costs at most the limit's worth of unpacking per document upload (documents are 3 per
  project, uploads 60 an hour), and refuses broken, Zip64 or encrypted entries; (b) add up the
  sizes the central directory declares. That's instant, but a forged header gets past it.
  *Recommended: (a).*
- **Q-2 The limits, and what the uploader sees.** (a) **50 MB unpacked (the plan's figure) and 1,000
  entries, with a new code `DOCUMENT_TOO_LARGE_UNPACKED` and a text for approval:** "{{name}} can’t
  be added: it’s over 50 MB once opened. Save a smaller copy and try again."; (b) the same limits,
  answering the existing 415, which shows the generic "This type of content can't be sent here." (no
  new text, but confusing for a large spreadsheet); (c) 100 MB, which lets more large
  spreadsheets through. *Recommended: (a).*
- **Q-3 Which TLS the config requires.** (a) **In `preview` and `production`, `DATABASE_URL` must
  have `sslmode=verify-full`**: the API refuses to start otherwise, and Render keeps the previous
  version serving. The live value already has it (D-400). `MIGRATION_DATABASE_URL` and the backup
  stay `require`, and D-400's follow-up stays open (it needs testing against Supabase with the
  founder). Redis is documented as internal-only; (b) also try Prisma's `sslaccept=strict` with the
  CA for migrations now. *Recommended: (a).*
- **Q-4 Re-verifying `TRUST_PROXY`.** (a) **A short check with the founder after the next deploy.**
  Claude sends two requests to the live API, one plain and one with a made-up
  `X-Forwarded-For: 203.0.113.99`, and gives the founder their `X-Request-Id`s. The founder finds
  the two log lines in Render and sends back `clientIp` and `xffCount`. With one hop, both lines
  must show the same (masked) client address, never `203.0.113.0`. The result goes in the notes
  and as a D-number; (b) add a diagnostic endpoint that echoes what the API sees (no founder step,
  but one more public route that reveals request details). *Recommended: (a).*
- **Q-5 What ZAP scans.** (a) **The web on `vite preview` (with the enforced headers and the `/api`
  relay), unauthenticated, with ZAP's AJAX spider capped at 3 minutes**, so it finds the app's
  routes, not just `index.html`. The authenticated full scan stays at Gate B; (b) the traditional
  spider only (faster, but it sees almost nothing of a single-page app). *Recommended: (a).*
- **Q-6 What fails the run, and where findings go.** (a) **Any medium or high alert not accepted in
  `.zap/rules.tsv` fails the run, and the workflow opens or comments on one `security` issue, as the
  weekly audit does.** Low and informational alerts go only in the uploaded report (kept 90 days);
  (b) ZAP's own issue writer (one issue rewritten each run, including low alerts). *Recommended: (a).*

**Built (2026-12-03):**

- **Document guard:** `documentInspector.unpackedCheck` walks the central directory (more than
  1,000 entries, Zip64 markers, encrypted entries or other compression methods → 415
  `UNSUPPORTED_TYPE`), then inflates each entry with zlib's async stream, counting bytes and
  stopping past 50 MB (413 `DOCUMENT_TOO_LARGE_UNPACKED`). `ProjectMediaService.prepare` calls it
  for Office files. The code is in the shared `ErrorCode` list with both approved texts: the
  editor's, with the file name, and the general one, "This file is over 50 MB once opened. Save a
  smaller copy and try again." (approved separately, because every shared code needs one).
- **Config:** `DATABASE_URL` must have `sslmode=verify-full` in every hosted environment (preview,
  staging, production; there is no staging yet). The problem names the variable, never its value.
  The PR-preview placeholder URL carries it too. Comments in `render.yaml`.
- **`TRUST_PROXY`:** `deploy.md` §6 now has the two-request check with request IDs. It passes when
  both log lines show the same `clientIp` and neither shows `203.0.113.0`. **Waiting on the founder
  after the S03 deploy.**
- **ZAP:** `.github/workflows/zap-baseline.yml` (Mondays 07:00 UTC and by hand), the browser tests'
  stack on the runner, the production web build on `vite preview --host 0.0.0.0` (Java's ZAP
  connects over IPv4), the e2e seed, ZAP 2.17.0 pinned by digest (2.17.1 is from 2026-11-29,
  usable from 2026-12-06). `tools/ci/zap-gate.mjs` (+ tests): medium and high alerts fail unless
  IGNOREd with a 3+ word reason; a summary goes to the job page and the `security` issue.
  `.zap/rules.tsv` starts empty.
- Evidence: `security-automation.md` (uploads, transport, ZAP).

**Not run here: the ZAP scan itself.** Pulling the ZAP image from `ghcr.io` timed out four times
from this machine (`connection timed out` to GitHub's download servers), so no local report exists
yet. A by-hand run needs the workflow on `main`, so the **first scan runs after the merge**. Its
medium alerts are then either fixed or accepted in `.zap/rules.tsv` in a small follow-up PR, each
with a reason. Expected among them: CSP `style-src 'unsafe-inline'` (accepted in D-595).

**Negative checks:** a zip bomb (a 50 MB + 1 entry, under 200 KB on disk) is refused, also with
every declared size forged to 1 byte. Five 11 MB entries add up past the limit. A real upload of a
bomb `.xlsx` gets 413 and isn't stored (`projects.media.test.ts`). The ZAP gate fails on an
unaccepted medium alert and on an IGNORE without a reason (its tests).

**Checks:** lint 0 errors (the 10 existing warnings), typecheck, depcruise, format, unit (shared 121,
API 586, web 593), tools 108, integration 108 files and 747 tests (+1 zip bomb upload), on Node
26.12.0. No browser test changed. **Actual lines:** production about 205 (document guard 96, config
17, editor and texts 8, ZAP gate 84) plus the workflow (146 lines of YAML); tests about 190.

### PP1.14-S06 — Quality CI: portability, en-XA, browsers, data inventory

**Branch:** `slice/pp1.14-s06`, from `slice/pp1.14-s03`. Built by Sabona with Claude. Status:
**built 2026-12-03 (D-597); checks below.** Baseline: §0.3's S06
row and the original quality slice (§4, "PP1.14-S05 — Quality, portability and cross-browser CI").
The questions were asked while S03's checks ran, and written here afterwards.

**What exists (read 2026-12-03):**

- **PORT-01** (SRS v0.3; plan §1 rule 4): PostgreSQL now, MySQL possible later. Raw SQL only in
  `infrastructure/*.pg.ts`, each with a `*.mysql.md` note on the MySQL alternative
  (`check-raw-sql.mjs` runs with `npm run depcruise`). The schema copied with `provider = "mysql"`
  fails `prisma validate` on exactly **5** spots: the 4 GIN indexes of the search index
  (`tsvector`, PP1.9; MySQL alternative in the search notes) and `AccountDeletion.purgedModules`
  (`String[]`, PP1.12-S03c).
- **en-XA:** the pseudo-locale (`npm run pseudo`) is in test builds. Overflow is checked on three
  pages (`layouts.spec.ts`: `/home`, `/`, `/admin`) and in the gallery. Ethiopian dates are checked
  on the profile's experience months only (`preferences.spec.ts`).
- **Browsers:** Chromium only (phone and desktop projects). The Playwright image used in CI has
  Firefox and WebKit too.
- **Data inventory:** none (`docs/privacy/` doesn't exist). The schema has 73 models and about 700
  fields, many with `///` comments.

**Answers (Sabona, 2026-12-03; D-597: the recommended option for each):**

- **Q-1 Portability:** `tools/ci/check-mysql-schema.mjs` validates a MySQL copy of the schema and
  fails on any error not in an allow-list; each allowed item has a reason and its `*.mysql.md`
  alternative (a new note for `purgedModules`: a JSON column). No migration now. It runs in the
  existing CI job (about 2 seconds, no database).
- **Q-2 en-XA:** a new `l10n.spec.ts` visits every R1 page (about 30, as visitor, member and
  admin) in en-XA and fails on horizontal overflow, and on headings, buttons and form labels left
  in plain English (seeded names and titles excluded); Ethiopian dates on the profile, project and
  opportunity pages. Desktop only, in the normal browser-test job (about 1 minute more per PR).
- **Q-3 Browsers:** a weekly, by-hand workflow runs the critical specs on desktop Firefox and
  WebKit: sign-up and sign-in, onboarding (UC-01), project publish (UC-04), opportunity save and
  the feed. A failure opens or updates one issue.
- **Q-4 Data inventory:** a script turns `schema.prisma` into `docs/privacy/data-inventory.md`:
  every model and field, its type, its `///` comment and a first guess at "personal data" by name.
  Purposes are left for S07 and kept across regeneration. CI fails when the file is out of date.

**Built (2026-12-03):**

- `tools/ci/check-mysql-schema.mjs` + `apps/api/prisma/mysql-allow.json` (5 items, each with a
  reason and a note; lines compared with whitespace collapsed, because `prisma format` realigns
  columns). A new note, `privacy/infrastructure/prisma-deletion.mysql.md`. A CI step after
  depcruise.
- `apps/web/e2e/l10n.spec.ts`: 45 pages in en-XA, plus Ethiopian deadlines on the Hub and a
  listing page. The seed has a new account, `e2e-l10n`, set to the Ethiopian calendar, so no other
  spec's account changes. Language and country names are excluded as the browser's `Intl` output
  (D-256), computed in the page from the shared vocab.
- Playwright projects `firefox` and `webkit` (only with `OTHER_BROWSERS=1`; 47 tests) and
  `.github/workflows/browsers.yml` (weekly, by hand). The issue is written by a second job on the
  runner, because the Playwright container has no GitHub CLI.
- `tools/ci/data-inventory.mjs` → `docs/privacy/data-inventory.md` (73 tables, 586 columns, 88
  "likely" personal) and a CI step with `--check`.
- Evidence: `docs/launch/quality-ci.md`.

**Found while building:** the first run flagged ten spoken-language buttons on `/profile/edit` as
untranslated (Amharic, Afaan Oromoo, …). They're language names from `Intl.DisplayNames`, which has
no en-XA data, not missing translations; the spec now treats Intl's language and country names as
content. On `/profile` the page heading is the member's name, so the spec waits for en-XA text
anywhere in `main`.

**Negative checks (planted, run, reverted; not committed):** `@db.Uuid` in `AccountDeletion` fails
the MySQL check (its test). A 3,000 px element after `main` failed 19 member pages. A hard-coded
"Calendar system" legend failed `/settings/preferences`.

**A second finding, from the full suite:** other specs create projects ("Inbox 1796…"), whose
titles show as headings on `/projects`. A title that is wholly a link to a project, profile,
listing or post now counts as content.

**Checks:** lint 0 errors (the 10 existing warnings), typecheck, depcruise, format, unit (shared
121, API 586, web 593), tools 117, the inventory and MySQL checks, on Node 26.12.0. **The full
Playwright suite: 204 passed, 48 skipped by design, 0 failed.** No API code changed (only the e2e
seed), so the integration suite wasn't rerun. The Firefox and WebKit projects weren't run here:
WebKit's download timed out on this machine (Firefox installed); their first run is the weekly
workflow after the merge.

**Actual lines:** no app code. Tools about 260 (MySQL check 122, inventory 138), the browser
workflow 135 lines of YAML, Playwright config 24, CI steps 8, allow-list and note 53; tests about
310 (l10n spec 148, tool tests 158, seed and accounts 4). Estimate ~300.

### PP1.14-S05a — Performance: Lighthouse, baseline and cache headers

**Branch:** `slice/pp1.14-s05a`, from `slice/pp1.14-s06` (#121). Built by Sabona with Claude.
Status: **built 2026-12-03 (D-598); checks below.** Baseline:
§0.3's S05 row (split S05a/S05b) and the original performance slice (§4, "PP1.14-S01 —
Performance thresholds, fixes and prerendered landing"). S05b (fixes, prerender) follows on its
own branch.

**Baseline (measured 2026-12-03, before asking).** Lighthouse 13.6.0, Chrome 156 (headless), the production
web build on `vite preview` with the local API and the e2e seed, median of 3 runs:

| Page | Lighthouse default mobile (150 ms, 1.6 Mbps, 4× CPU) | DevTools "Slow 3G" (400 ms, 400 kbps, 4× CPU) |
|---|---|---|
| `/` (visitor) | LCP 0.75 s, CLS 0 | LCP 2.0 s, CLS 0 |
| `/home` (member) | **LCP 5.1 s**, CLS 0–0.378 | **LCP 16.3 s**, CLS 0–0.323 |
| `/opportunities` | member: **LCP 4.6 s**, CLS 0.052 | visitor: LCP 2.0 s, CLS 0.069 |

`/home` waits on a waterfall: the page, about 90 JS chunks, then `GET /auth/session`, then the feed
and picks. Its largest paint is a small paragraph far down the feed. It loads 455 KB, which alone
takes about 9 s at 400 kbps. The layout shifts when the banner and picks arrive.

**Answers (Sabona, 2026-12-03; D-598: the recommended option for each):**

- **Q-1 Profile:** PERF-01's "slow 3G" is Lighthouse's default mobile profile (150 ms RTT, 1.6 Mbps,
  4× CPU), which Lighthouse itself called "slow 3G" before renaming it "slow 4G". Targets: LCP ≤ 3 s
  and CLS ≤ 0.1, median of 3.
- **Q-2 Where and how:** a weekly, by-hand workflow on the local stack (like ZAP), with
  `@lhci/cli` 0.16.1 (2026-11-11; Lighthouse 13.6.0) as a new dev dependency: `/` as a visitor,
  `/home` and `/opportunities` as a member. A failure opens or updates one issue.
- **Q-3 Fixes (S05b):** one at a time, measured: start the session and feed requests together,
  reserve space for the banner and picks, group vendor code into fewer chunks, recording each step's
  effect; if 3 s still isn't reached, report back before bigger changes.
- **Q-4 Cache and prerender:** public uploads get `Cache-Control: public, max-age=31536000,
  immutable` (S05a; a new key per upload, so nothing is ever replaced under the same name); private
  files keep their 10-minute signed links. `/` is prerendered at build time in English and hydrated
  (S05b).

**Built (2026-12-03):**

- `storage.s3.ts`: `cacheControlFor(bucket)` sends `public, max-age=31536000, immutable` with every
  public upload (both `put` and `putFile`); private uploads get none. Checked against RustFS
  (`storage.s3.test.ts`).
- `@lhci/cli` 0.16.1, an exact dev dependency of the web workspace (2026-11-11). It brings
  Lighthouse 13.6.0 and **155 packages** in all. Installed with `npm install --before=2026-11-25`,
  because 7 of them had versions under 7 days old (`ws` 8.23.1, `tldts-core`/`tldts-icann` 7.6.4,
  `quickjs-wasi` 3.7.1, `modern-tar` 0.8.7, `robots-parser` 3.1.2, `string_decoder` 1.4.0). Now each
  is at its last version before that date. `npm audit`: 16 moderate (dev only) before and after.
- `apps/web/lighthouserc.cjs` (3 runs, performance only, thresholds on the median) and
  `.github/workflows/lighthouse.yml` (Mondays 09:00 UTC and by hand). It uses the ZAP workflow's
  stack; `/` is collected without a cookie, then `/home` and `/opportunities` with a member's
  session from `POST /auth/sign-in`; the reports go up as an artifact; on failure, one
  `performance` issue. Local outputs are git-ignored.
- `docs/launch/performance.md`: the method, the baseline and the cache header.

**Tried locally with the same commands:** 9 runs collected (3 pages × 3). `lhci assert` fails on
`/home` (median 5.15 s) and `/opportunities` (4.66 s), as expected before S05b. The weekly run will
keep failing, and the issue will stay open, until S05b's fixes reach 3 s.

**Note for the measurements:** `vite preview` serves HTTP/1.1 (6 connections per host), while
Cloudflare Pages serves HTTP/2 and HTTP/3. So the local runs overstate the cost of the about 90
JavaScript chunks; Lighthouse's simulation models the connections it sees.

**Checks:** lint 0 errors (the 10 existing warnings), typecheck, depcruise, format, unit (shared 121,
API 586, web 593), tools 117, integration 108 files and 748 tests (+1, the cache header), on Node
26.12.0. No browser test changed. **Actual lines:** production 11 (the cache header), the
Lighthouse config 26 and workflow 145 (YAML); tests 10; the lockfile grows by about 2,500 lines
(the dev dependency's tree).

### PP1.14-S05b — Performance fixes and the prerendered landing

**Branch:** `slice/pp1.14-s05b`, from `slice/pp1.14-s05a` (#122). Built by Sabona with Claude.
Status: **built 2026-12-03 (D-598 Q-3, Q-4; D-599).**

**Fixes, measured one at a time (D-598 Q-3):** the table is in `docs/launch/performance.md`.

- **A.** `main.tsx` starts `GET /auth/session` as the app starts, instead of when the auth guard
  first renders. On its own: no change (`/home` 5.14 → 5.17 s).
- **B.** A `loader` on `/home` (`features/feed/prefetch.ts`) starts the feed and picks requests
  during navigation, with the same keys as the page, so it finds them fresh: **`/home` 5.17 →
  0.75 s**, CLS 0.
- **C.** A `loader` on `/opportunities` (`features/opportunities/prefetch.ts`) starts the first
  page of the list for the URL's filters and, once the session says it's a member, the "Include
  unverified" preference: **`/opportunities` 4.70 → 0.75 s**, CLS 0.052 → 0.
- PERF-01 is met on all three pages, so the planned vendor-chunk grouping isn't needed and wasn't
  made. The prefetches add 1.8 kB gzip to the first load (203.6 of 250 kB). The prefetch modules
  import nothing from the shared package's runtime (Zod stays out of the first load, D-200); the
  Hub's prefetch leaves paging to the page's own options.

**The prerender (D-598 Q-4), and a choice asked about (D-599):** `index.html` is the shell for every
page and the service worker's fallback, so the landing's HTML can't go into it. Asked and answered:
**a Pages Function for `/`** (the recommended option), like the link-preview Functions.

- `src/prerender/landing.tsx` renders the public layout with the landing page (English, light theme,
  a visitor). `scripts/prerender-landing.ts` runs it after `vite build` through Vite's SSR loader,
  with a minimal `window` (no stored theme, light scheme), and writes
  `dist/prerender/landing.html` (about 13 KB) in about 2 seconds. It ends with `process.exit`,
  because Vite leaves watchers open after `close()` (the first run took minutes to exit).
- `functions/index.ts` + `edge/landing.ts`: for visitors, the shell with that HTML inside
  `<div id="root" data-prerendered="landing">` (`Vary: Cookie`); for members (the `av_sid` cookie,
  or `SESSION_COOKIE_NAME`), the plain shell. If the fragment is missing, the shell. `/` is in
  `_routes.json`; the security-headers middleware covers it.
- **Not hydrated, replaced when ready (Claude's choice, noted here):** the router's first client
  render is its loading state, not the page, so React can't hydrate the prerendered HTML cleanly.
  `main.tsx` instead waits until the route is loaded, the session is known and the English strings
  are in (three seconds at most), then renders. The first real render is the same page, so nothing
  flashes; in another language the text simply changes.

**Tests:** `edge/landing.test.ts` (visitor, member, missing fragment, cookie name);
`src/prerender/landing.test.tsx` (the approved hero text, the layout, nothing user-specific);
`e2e/prerender.spec.ts` plays the Function (the preview has none) and checks that the app replaces
the prerendered HTML with the real landing, with no console errors.

**Found by the full suite:** `layouts.spec.ts`'s phone tab-bar test read the labels as soon as the
page was ready and, under full-suite load, once before "Opportunities" had rendered. It passed 12
times out of 12 alone. Pages render sooner now; the test waits for that label first.

**Checks:** lint 0 errors (the 10 existing warnings), typecheck, depcruise, format, web unit 598
(+5), tools 117, the size budget (203.6 of 250 kB), **the full Playwright suite: 205 passed, 49
skipped by design, 0 failed**, on Node 26.12.0. No API code changed, so the integration suite
wasn't rerun.

**Actual lines:** production 244 (prefetches 56, `main.tsx` +34, router +11, the landing render 43
and build step 53, edge and Function 45, routes and build script 2), tests 146 (edge 66, render 42,
take-over 36, layouts 2).

### PP1.14-S07 — Analytics (built, switched off)

**Branch:** `slice/pp1.14-s07`, from `slice/pp1.14-s05b` (#123). Built by Sabona with Claude.
Status: **answers recorded 2026-12-03 (D-600: the recommended options); building.** Baseline: §0.3's
S07 row and the original analytics scope (§4, PP1.14-S04's "Plausible" bullet). The domain and the
Plausible account don't exist yet (D-590 Q-4), so Sabona chose to build it now, **off until a build
variable names the domain**.

**What exists (read 2026-12-03):** no analytics code. `GET /me/privacy` already tells a member
whether their processing is restricted (`processingRestricted`, PP1.12-S05b), so no API change is
needed. The session has no such flag, and adding one would make the identity module read from
privacy. The legal documents are still version 0 (R6), so the Privacy Notice's analytics wording
waits for v1. The data-hosting brief already lists Plausible (`docs/legal/s03-data-hosting-brief.md`).

**Answers (Sabona, 2026-12-03; D-600: the recommended option for each):**

- **Q-1 Tracker:** `@plausible-analytics/tracker` 0.4.7 from npm (2026-10-28, no dependencies),
  bundled in a lazy chunk; no third-party script, so `script-src` stays `'self'`.
- **Q-2 What's counted:** pageviews on public pages (`/`, the Marketplace, opportunities,
  `/u/:id`, `/projects/:id`) with IDs replaced by `:id` and no query strings, for visitors and
  members; the events `signup_completed` (after the email is verified), `onboarding_completed` and
  `project_published`, with no IDs; never admin or settings pages; **nothing at all for a
  processing-restricted member** (checked once through `GET /me/privacy`).
- **Q-3 Switch:** `VITE_PLAUSIBLE_DOMAIN` (and `VITE_PLAUSIBLE_ENDPOINT`, default
  `https://plausible.io/api/event`) at build time; empty means off and nothing loads. The endpoint
  joins the CSP's `connect-src` in the same PR that sets the variable for production.

**Built (2026-12-03):**

- `@plausible-analytics/tracker` 0.4.7, an exact dependency of the web workspace (1 package, no
  dependencies of its own). It's loaded only through a dynamic import, so it's its own lazy chunk
  (`lazy/plausible-….js`, 2.6 kB gzip), never requested while off.
- `src/features/analytics/paths.ts` (the public pages; `:id` for UUIDs and for whatever follows
  `/u/`; no query or fragment; only another site's origin as referrer), `analytics.ts` (the
  switch, `createAnalytics` with the lazy tracker initialised once with
  `autoCapturePageviews: false` and `bindToWindow: false`, a `transformRequest` that cleans every
  request and drops custom properties, `analyticsAllowed`) and `AnalyticsPageviews.tsx` on the
  router's new root element.
- Events: `signup_completed` in `useVerifyEmail`'s success, `onboarding_completed` in
  `useCompleteOnboarding`'s success (the wizard's last step, also reached by skipping), and
  `project_published` in the publish dialog's success when publishing (not a visibility change).
- Docs: `docs/launch/analytics.md` (what's counted, how to switch on); `production-services.md` §8.
- No new user-visible text. The Privacy Notice's analytics wording waits for legal v1 (R6).

**Checks:** the first load is 204.7 kB of 250 (+1.1 kB: the analytics module and the root route);
only the variable's name is in it, inside the build-time environment object, and no endpoint.
`check-vite-env`: no secret-looking names. Tests: 12 new (paths, the switch, the cleaning, the
restriction check).

**The phone tab-bar test, again:** S05b's wait (for the "Opportunities" link) wasn't enough. It
failed once more under full-suite load, though 66 runs of its own spec passed. The link's
accessible name comes from its `title` too, so the link can be found before its label's text has
rendered. The test now polls the measured labels until "Opportunities" is among them.

**Checks:** lint 0 errors (the 10 existing warnings), typecheck, depcruise, format, unit (shared
121, API 586, web 610: +12), tools 117, **the full Playwright suite: 205 passed, 49 skipped by
design, 0 failed**, on Node 26.12.0. No API code changed.

**Actual lines:** production 189 (analytics module 168, router 12, the three events 8, the
dependency 1); tests 210.

### PP1.14-S08 — Local load test

**Branch:** `slice/pp1.14-s08`, from `slice/pp1.14-s07` (#124). Built by Sabona with Claude.
Status: **answers recorded 2026-12-03 (D-601: the recommended options); building.** Baseline:
§0.3's S08 row (local, reduced, results reported not gating; D-589) and plan T3 (the data set, the
scenarios, p95 < 500 ms overall and search < 2 s, `docs/perf/r1-load-test.md`).

**What exists (read 2026-12-03):** no load tooling; k6 isn't installed; the local Postgres holds the
development and test databases; `apps/api/scripts/with-test-db.mjs` shows how a script points the
API at another database.

**Answers (Sabona, 2026-12-03; D-601: the recommended option for each):**

- **Q-1 Scale:** the plan's full data set (10,000 users, 3,000 projects, 200,000 posts, 500,000
  likes, 1,000 opportunities, 50,000 connections); load ramps to **100** virtual users with think
  time (one machine runs both sides); the thresholds are reported, not gating.
- **Q-2 k6:** the official `grafana/k6` Docker image, pinned by digest, started by a script.
- **Q-3 Database:** a separate local database, `ayoungvest_load`, created, migrated and seeded by
  the script and dropped with one command; the test and development databases are untouched.
- **Q-4 Accounts and limits:** 200 seeded load accounts with one local-only password; each virtual
  user signs in once and keeps its session; the API for the run raises every rate limit
  (`RATE_LIMIT_OVERRIDES`), and a short separate scenario checks that sign-in still answers 429.

**Built (2026-12-04):**

- `apps/api/scripts/with-load-db.mjs` (points a command at `ayoungvest_load`; refuses any host but
  localhost and 127.0.0.1), `scripts/load-db.mjs create|drop` (create, app role, migrations, app
  role again for the new tables, reference seed; drop with `FORCE`), `scripts/load-seed.ts` (the
  data set, deterministic; opportunities through the Hub's services and then put in the Hub's
  index, since no worker runs).
- `load/k6/scenarios.js` (100 members with think time; a per-request p95 for each endpoint; the
  sign-in protection check), `load/run.mjs` (the built API with raised limits, then k6 in Docker,
  `grafana/k6` 2.4.0 pinned by digest), `load/setup.mjs`, and the npm scripts `load:setup`,
  `load:run`, `load:drop`. Results are written to `load/results/` (git-ignored).
- `docs/perf/r1-load-test.md`: how to run it and the results.
- A test of the database guard (`tools/ci/load-db-url.test.mjs`).

**Results (details in `docs/perf/r1-load-test.md`):**

- At **25 users**: API p95 18 ms, search 243 ms, both met.
- At **100 users** (62 requests a second, the API, Postgres, Redis and k6 on one machine): API p95
  632 ms (missed), search 1,360 ms (met). Even `GET /auth/session` waits 476 ms, so this is queueing
  in one process, not slow queries.
- People search is the heaviest request (271 ms unloaded). Sign-in stays protected (lockout after
  5, rate limit at the 11th).
- **Proposed:** no fix slice from this run; the capacity question goes to the staging campaign
  (Gate B). Sabona decides.

**Found while building (the tooling, not the app):** the first scenario read results one `data`
level too high, so no profile, project or listing page was requested. The admin metrics need
`from` and `to`. ACC-04's lockout answers 429 `SIGN_IN_LOCKED` from the 6th wrong password, before
the rate limit's 11th. The Hub was empty until the seed indexed it. One run crossed a system clock
change and was discarded.

**Actual lines:** no app code. Tooling about 700 (seed 246, k6 scenario 200, runner 131, database
scripts 101, setup 17, npm scripts 3), the guard's test 29. The estimate was about 600 of tooling.

**CI fix (2026-12-04, D-603):** CI's raw-SQL check failed on the seed's one `$executeRaw` (the
check covers scripts, not only the app). The seed now draws the likes first and writes each post
with its count. Checked with a full `load:setup`: 200,000 posts whose counts add up to the
500,000 likes, and no post's count differs from its rows. Also: `npm run load:drop` failed from the
repository root (it reads the API's `.env` from its working folder); it now runs from `apps/api`.

### PP1.14-S09 — Web error reporting

**Branch:** `slice/pp1.14-s09`, from `slice/pp1.14-s08` (#125). Built by Sabona with Claude.
Status: **built 2026-12-04 (D-602: the recommended options); off until a DSN is set.** Baseline:
D-592 Q-6 (web error reporting in its own slice after S02).

**Answers (Sabona, 2026-12-04; D-602, the recommended option for each):** Q-1 the Sentry browser
SDK in a lazy chunk, loaded when the page is idle, a small first-load part keeping up to 10 errors
until then; Q-2 the API's scrubbing rules (paths with `:id`, member ID only, no headers, cookies,
bodies or query strings, emails and IPs replaced, breadcrumbs only for navigations and our API
calls, only our own scripts' errors); Q-3 no sampling, at most 10 events per page load, not API
errors with a status or offline noise, a failed call's `request_id` tag; Q-4 the ingest origin in
`ERROR_REPORTING_SOURCES` in its own PR, and the build refuses a DSN that isn't listed; Q-5
`VITE_SENTRY_DSN` (off while empty), `VITE_APP_ENV`, the commit SHA as release, a second Sentry
project; Q-6 no source maps for now; Q-7 the admin test-error button also sends a browser error
(text approved). From now on Sabona is asked only business and infrastructure questions; Claude
decides technical details and records them.

**Built:**

- `src/features/error-reporting/`: `error-reporting.ts` (first load: the switch, which errors are
  worth a report, the listeners, the queue, the idle load), `sentry.ts` (lazy: a `BrowserClient`
  with event filters, dedupe, linked errors and fetch/XHR/history breadcrumbs; no session tracking,
  global handlers, tracing, replay or feedback), `scrub.ts` (events and breadcrumbs).
- `RouteError` reports what it shows (a 404 answer isn't an error); `main.tsx` starts the
  listeners; the API client remembers the last failed call's request ID for a minute.
- `edge/security-headers.ts`: `ERROR_REPORTING_SOURCES` (empty) in `connect-src`, and
  `checkErrorReportingSource`, which the Vite build runs. `vite.config.ts` sets the release from
  `CF_PAGES_COMMIT_SHA`.
- Admin → Audit log: "Send a test error" also sends a browser test error when web reporting is on
  and the server's error was sent. One new text (approved in Q-7).
- `production-services.md` §8: how to switch it on (the founder's Sentry project, Claude's CSP PR,
  then the variables).

**Claude's choices while building (D-602):** `@sentry/browser` **11.9.0**, the API's version, not
11.19.0: with 11.19.0, npm nested a second `@sentry/core` under each Sentry package. A trimmed
`BrowserClient` instead of `init`: 28 kB gzip instead of 34. No `tracesSampleRate`, because even 0
turns span recording on. The SDK import is read from the build variable directly, so a build
without a DSN contains no Sentry chunk and the service worker precaches nothing for it.
`enhanceFetchErrorMessages: false`, so the SDK never rewrites the app's fetch errors.

**Dependencies (exact, all published 2026-10-23 or earlier):** `@sentry/browser` 11.9.0, and
indirectly `@sentry/browser-utils`, `@sentry/feedback`, `@sentry/replay`, `@sentry/replay-canvas`
11.9.0 and `web-vitals` 6.2.3. `@sentry/core` and `@sentry/conventions` were already there (the
API's). `npm audit`: nothing new.

**Checks:** first load 205.49 kB of 250 (204.72 before: +0.77 kB); with a DSN 206.64 kB plus the
lazy Sentry chunk (26.4 kB gzip). A build with a DSN not in `ERROR_REPORTING_SOURCES` fails.
**Checked by hand in Chromium** under the enforced preview CSP, with a local stand-in for Sentry
(the origin listed only for that run): an error before the SDK loaded and a later unhandled
rejection both arrived, with the page as `/u/:id` and `/projects/:id/edit`, the email, IP address
and link token replaced, `infer_ip: never`, no cookies, only API-path and navigation breadcrumbs,
and no CSP violation. Lint 0 errors (the 10 existing warnings), typecheck, depcruise, format; unit
(shared 121, API 586, web 636: +26), tools 119; on Node 26.12.0.

**Found:** the IPv6 pattern copied from the API's scrubber misses compressed addresses
(`fe80::1:2:3` kept `fe80::`); the web's pattern allows empty groups. The API's is left for R1.

**Actual lines:** production 414 (the error-reporting module 320, the CSP source and check 42,
the admin button 18, the Vite config 10, the client 9, the rest 15); tests 533. No estimate
existed beforehand (the slice came from D-592 Q-6).

### R1 — Internal security review

**Branches:** `slice/pp1.14-r1-f1`, `-f2` and `-f3`, stacked from `slice/pp1.14-s09` (#126). Done
2026-12-04 (D-604). Write-up: `docs/security/r1-review.md`.

**Result:** `/security-review` over the P1.14 changes found nothing, and neither did the hand review
of the checklist (ownership and IDOR on the 52 flagged routes, uploads, sessions and CSRF, admin
and moderation, redirects). Three low findings, each fixed in its own slice.

- **F1 (`slice/pp1.14-r1-f1`):** the API's Sentry scrubber now replaces compressed IPv6 addresses
  whole. 1 production line, 1 test. Checks: the reporter's tests (4), lint, typecheck, format.
- **F2 (`slice/pp1.14-r1-f2`):** `safeNextPath` refuses control characters and backslashes. 4
  production lines, 5 test cases. Checks: web unit tests 641, lint, typecheck, format; the specs
  that use `next` (sign-in, routing, saving an opportunity): 26 passed, 5 skipped by design.
- **F3 (`slice/pp1.14-r1-f3`):** the data-export link now sends `attachment;
  filename="ayoungvest-data-<date>.zip"` instead of the bare name. 1 production line; the export's
  integration test checks the header (it fails on the old line). Checks: API unit 587, integration
  748, typecheck, depcruise, lint, format.

**Also fixed on S09 while CI ran:** the `RouteError` test asserted before the report's effect had
run on CI's slower runner; it now waits for the call.

### PP1.14-S10 — People search performance

**Branch:** `slice/pp1.14-s10`, from `slice/pp1.14-r1-f3` (all of #113–#129 merged into `main`
2026-12-04). Done 2026-12-05 (D-605). Sabona accepted S08's proposal of no fix slice and asked for
this one.

**Built:** the load seed's names (`load/names.mjs`, shared with k6); people search ranks word
matches first and computes similarity only for typo matches (`people-search.pg.ts`); a test that
word matches come before typo matches. Results in `docs/perf/r1-load-test.md`: 271 ms was the
data; with real names 77 → 72 ms p95 at 25 users; a broad word 91 → 27 ms in the database.

**Checks:** see the PR. **Actual lines:** production 6 (the query); load tooling 88 (the names 83, the seed 3, k6 2); tests 9.


### R2 — Privacy, encryption and incidents (the parts without counsel)

**Branch:** `slice/pp1.14-r2`, from `main` (`a392500`, #131 merged). Done 2026-12-05 (D-606).
Counsel reviews the docs afterwards; the drill is run later with Robera.

**Built:**

- `tools/ci/data-purposes.mjs`: every table's purpose and retention, every personal column's
  purpose (164 of 586), `notPersonal` for wrong name guesses. `data-inventory.mjs` renders the
  inventory from it and its check fails on anything unsettled or stale.
- `docs/security/encryption.md`: providers in use, quotes read 2026-12-05, TLS measured per host.
  Open O-1 (Redis plain on Render's private network) and O-2 (Sentry at rest not stated).
- `docs/runbooks/breach-response.md`: containment, the 24-hour assessment, Art. 43/44 notification
  (72 hours to the Authority and to the people affected), contacts (placeholders), drill plan.
- `docs/privacy/notice-check.md`: 20 rows; fixed the sessions retention (R2-F1) and four brief
  errors; counsel items C-1 to C-8 (C-7: Art. 22(1), storage in Ethiopia).
- Smaller: the brief's update note, Minimum TLS 1.2 in `production-services.md` §1, evidence
  `docs/launch/privacy.md`.

**Checks (Node 26.12.0 locally; CI uses 24):** lint (0 errors; the 10 warnings are on `main`),
typecheck, depcruise, format:check, `npm test` (121 + 587 + 641), test:tools 123, test:int 749
(108 files), `data-inventory.mjs --check`.

**Actual lines:** tooling 594 (purposes 528, generator +66/−29); tests +68/−10; docs 397 written
(encryption 137, breach 158, notice check 70, evidence 15, brief 14, checklist 3) plus the
regenerated inventory.

### R2-F1 — Expired sessions deleted

**Branch:** `slice/pp1.14-r2-f1`, from `slice/pp1.14-r2`. Done 2026-12-05 (D-607). Found by the
notice check (row 11).

**Built:** the retention rule `expiredSessions` (no extra days) and its step, which deletes sessions
past `expires_at` (`purgeExpiredSessions` in identity); the run's audited counts include
`sessions`.

**Checks (Node 26.12.0; CI uses 24):** the retention integration test now has an expired and a
valid session; it fails without the fix (`sessions: 1` missing) and passes with it. Lint (0
errors), typecheck, depcruise, format:check, `npm test` (121 + 587 + 641), test:tools 123, test:int
749.

**Actual lines:** production 23 (code 12, comments 11); tests 24.

### R4 — Accessibility: the checks run here

**Branch:** `slice/pp1.14-r4`, from `slice/pp1.14-r2-f1`. Done 2026-12-05 (D-608). Results:
`docs/a11y/r1.md`.

**Built:** `e2e/support/keyboard.ts` (Tab to a control by name; each stop's focus style) and
`e2e/accessibility.spec.ts`: UC-01 (sign-up to a published project) and UC-04 (Hub to saved
listing) with the keyboard only; visible focus, skip link first and no sideways scrolling at 320
px, 640 px and 200% text on 16 pages.

**Found:** no blocker; A-1 and A-2 major (focus lost after navigation and on onboarding steps), A-3
minor (Filters dialog): each fixed in its own slice (R4-F1 to F3). A-4 and A-5 minor, logged.

**Checks (Node 26.12.0; CI uses 24):** the spec 4 passed, 3 skipped (mobile, by design); UC-01
5 of 5 with `--repeat-each=5`. Full list in the PR.

**Actual lines:** production 0; test 330 (spec 225, helper 105); docs 50.

### R4-F1 — Focus after navigation

**Branch:** `slice/pp1.14-r4-f1`, from `slice/pp1.14-r4`. Done 2026-12-05 (D-609). Finding A-1.

**Built:** `src/app/FocusOnNavigate.tsx` in the root route: after a path change, when the element
that had focus has gone (removed, or hidden by React while a lazy page loads) and nothing has
focus, focus moves to `<main>` (looked for 2 s, restored for up to 10 s). CI caught two earlier
versions: one moved focus merely on `<body>` (a redirect after load skipped the skip link), one
stopped while the old link was still focused during the router's transition; both have tests now.
Two more still failed on CI only: the watch now uses a 50 ms timer, and its state (path seen,
last focused element, timer) lives at module level, so a remount during a slow navigation can't
reset it (CI showed the page visible, focus on `<body>`). Its `focusin` listener is added once at module load (D-612), which also clears the lint warning an effect's listener raised. The browser test prints the focused
element, the page's visibility and the last focus events if it fails again.

**Checks (Node 26.12.0; CI uses 24):** unit tests (5: focus moves after a navigation; it waits
while the old link is still on screen; a blur is left alone; it survives a remount; a page's own
focus is kept), each failing without its rule; `accessibility.spec.ts` now expects `<main>` focused
after opening a listing and after finishing onboarding. Full list in the PR.

**Actual lines:** production 88 (component 82, router 6); tests 178 (unit 131, spec 47).

### R4-F2 — Onboarding steps take focus on their heading

**Branch:** `slice/pp1.14-r4-f2`, from `slice/pp1.14-r4-f1`. Done 2026-12-05 (D-610). Finding A-2.

**Built:** the wizard focuses the step's `<h2 tabIndex={-1}>` when the step changes.

**Checks (Node 26.12.0; CI uses 24):** the wizard's unit test checks the focus after Continue (fails
without the change); `accessibility.spec.ts` checks it on steps 3 to 7; onboarding, sign-up and l10n
specs pass. Full list in the PR.

**Actual lines:** production 13 (−2); tests 6.

### R4-F3 — The filter sheet returns focus to its button

**Branch:** `slice/pp1.14-r4-f3`, from `slice/pp1.14-r4-f2`. Done 2026-12-05 (D-611). Finding A-3.

**Built:** `FilterSheet` takes `returnFocusTo` and focuses that button on close; the Hub, the
Marketplace and Find people pass their Filters button's id.

**Checks (Node 26.12.0; CI uses 24):** a new unit test replaces the button while the sheet is open
and expects focus back on it (fails without the change); `accessibility.spec.ts` expects the
Filters button focused after "Show results"; the Hub, Marketplace and co-founder specs pass. Full
list in the PR.

**Actual lines:** production 23 (−4); tests 60.

### PP1.14-S11 — Search filters keep both updates

**Branch:** `slice/pp1.14-s11`, from `main` (`8a07cba`; #132–#137 merged, D-613). Done 2026-12-06
(D-614). Proposed in the handoff, approved by Sabona.

**Built:** `useSearchState`'s `update` builds each URL from the params it last wrote while no render
has shown new params (a ref keyed to the render's params object) and passes the finished params to
`setSearchParams`. Before, its functional form got the last render's params (react-router 8.5.3,
`lib.js` 757), so the second of two updates in one tick undid the first. Also removed R4's leftover
`DBG` logging in `accessibility.spec.ts`.

**Checks (Node 26.12.0; CI uses 24):** `useSearchState.test.tsx`: two updates in one tick both kept
(fails without the fix: `sector` lost), and after a render the URL is the base again. Lint (0
errors, `main`'s 10 warnings), typecheck, depcruise, format:check, `npm test` (121 + 587 + 649),
test:tools 123, test:int 749; browser: `find-cofounder`, `marketplace`, `opportunity-save`,
`empty-feed-opportunities`, `accessibility` (13 passed, 6 skipped mobile; accessibility again with
`--repeat-each=3`).

**Actual lines:** production 14 (+20/−16, 6 of them comment); tests 49.

### R3 — Availability: monitors, backups, restore

**Branch:** `slice/pp1.14-r3`, from `slice/pp1.14-s11`. 2026-12-06 (D-615). Requirements AVL-01,
AVL-02, MNT-02 (plan T14, T18); evidence `docs/launch/availability.md`. Robera sets up the accounts.

**Questions (Sabona, 2026-12-06: the recommended options):** Q-1 uptime service UptimeRobot free;
Q-2 alerts by email to Robera and Sabona; Q-3 backups twice a day with a heartbeat alert; Q-4 the
drill on a scratch Supabase project; Q-5 the database only (files an accepted gap for Gate A).

**Found after the answers:** UptimeRobot's free plan has no heartbeat monitors and, like Better
Stack's, is for personal use only; Sentry's free plan has one user. So Q-1 and how both get Sentry's
email went back to Sabona: our own monitor alerting a Telegram group, and Sentry's emails forwarded
from one mailbox (D-617). The backup started 8 to 11 hours late most days: 7 of the 15
gaps from 2026-11-20 to 2026-12-05 were over 24 hours (worst 31.3 h, 76.5 h while Actions was
out of minutes).

**Hosting (D-616, Sabona after the build):** everything moves later to Yegara shared hosting with
MySQL; the free services stay until then. Host-neutral and kept after the move: the URL monitors,
the heartbeat (any cron can call it), the Sentry rules, the quarterly reminder, the RPO/RTO targets.
Interim: `db-backup.yml`, `remote-db restore` and `restore.md` (Supabase/PostgreSQL), rewritten for
Yegara's backups in the move.

**Built:**

- `db-backup.yml`: twice a day (02:00, 14:00 UTC); the restore check uses the shared filter
  `apps/api/scripts/restore-sql.mjs` (replaces the `sed` lines); after a good check it calls
  `BACKUP_HEARTBEAT_URL` when set.
- `remote-db restore <file> --ref <ref>`: decrypts in memory, refuses our project and any project
  with tables, restores through the same filter, counts tables and migrations, prints its time and
  the backup's age. `--ref`/`--host` point every task at another project (`loginsFor` in
  `db-url.mjs`); `roles --drill` stops before Render.
- `ops/monitor/worker.js` (replaces `ops/keepalive`): every 5 minutes the API's health, the web and
  the relay; Telegram alert after 2 failures in a row and when back; the backup heartbeat
  (`/heartbeat/backup`, KV) with an alert after 24 hours; a Monday "monitor running" message.
  Set-up for Robera in `ops/monitor/README.md`.
- `docs/runbooks/restore.md` (recovery and drill), `restore-reminder.yml` (an issue each quarter),
  `production-services.md` §5 step 6 (Sentry alert rules) and §9 (the monitor, Sentry's
  forwarded email), `supabase-move.md` §7 updated.

**Checks (Node 26.12.0; CI uses 24):** `monitor.test.mjs` (7: alert after two failures and once
when back, no alert on one failure, resend when Telegram refused, backup late and back, the
heartbeat's key, the Monday message, `CHECK_URLS`); `restore-sql.test.mjs` (4: the filter, a stream split
anywhere, the CLI, the dump time); `loginsFor` unit test; the filter on a real local dump (74
tables, 19 migrations into a fresh database). `remote-db restore`'s refusals (no `--ref`, our ref, a bad ref, a missing file) in a terminal; the
restore itself runs first in the drill (it needs a Supabase project). Lint (0 errors, `main`'s 10
warnings), typecheck, depcruise, format:check, `npm test` (121 + 588 + 649), test:tools 134,
test:int 749. A backup run by hand on `main` 2026-12-06 09:26: both jobs green.

**Actual lines:** tooling 234 (`remote-db` +160/−7, `restore-sql` 53, `db-url` +21/−6);
workflows 65 (+27/−7 and the reminder 38); tests 78; docs: runbook 47, evidence 24, checklist 25.

### Yegara shared hosting: what it offers and the plan (D-618)

**Read 2026-12-06** from Yegara's guides (what each plan can run; SSH, terminal and cron; the
Node.js app guide; databases; resource limits; backups; deploying; the compare page):

- **Plans:** Standard (DirectAdmin, 3,800 Birr/year) runs PHP and static sites only, **no Node.js**;
  Premium (cPanel, 6,800 Birr/year) adds Node.js and Python "for lightweight apps" through cPanel's
  app selectors, cron jobs, Git, SSH without root; VIP (cPanel, 14,500 Birr/year) is Premium with
  services done for you. Disk and bandwidth unlimited; servers in the UK (and the US), not Ethiopia.
- **We use shared cPanel hosting only, never a VPS (Sabona).** So these are out: "always-on
  background workers", PM2, WebSockets, Docker, **Redis**, MongoDB, remote database connections.
- **Node.js:** cPanel "Setup Node.js App" (startup file, environment variables, Run NPM Install,
  Restart after each change; the app listens on the port cPanel gives it). No Node.js versions
  listed; we require Node 24.
- **Databases:** MySQL, unlimited databases on Premium, `localhost` only. PostgreSQL 13 "on some
  servers only", own account only, no extra extensions. **20 database connections** at a time.
- **Limits (can't be raised):** 100 processes (cron runs count), 30 requests at the same moment,
  2 GB memory, 150 outgoing emails an hour. Over a limit: 503 or "spawn EAGAIN".
- **Cron:** cPanel → Cron Jobs; "do not schedule a heavy script every minute".
- **Backups:** JetBackup, daily, files, databases and email, kept about three weeks (30 days on
  the compare page); restore by yourself in cPanel. "A safety net, not an archive": keep our own copy.
- **Deploying:** build the web locally and upload `dist` to `public_html` with an `.htaccess`
  rewrite for the SPA; pull code on the server (cPanel Git Version Control or `git pull`), since
  SSH from GitHub Actions "often fails".

**Decision (D-618):** remove Redis and the always-on worker now, so the API runs on shared hosting
(and still on Render until the move). Background work becomes rows in the database, run by a
short **tick**: after a request that queued work (so emails still go out in seconds), on a timer
while the host keeps the process up (Render), and by a cPanel cron every 5 minutes on Yegara.

| Slice | What | Est. lines |
|---|---|---|
| **H1** | Jobs in the database: `jobs` (name, payload, run at, attempts, de-duplication key, lock) and `job_schedules` (the 16 repeating jobs, next run); `runTick` claims due work with a portable conditional update (no `SKIP LOCKED`), runs it within a time budget and exits; the outbox dispatcher runs inside the tick; triggers: after the response, a timer (`JOB_TICK=timer`), or `node dist/tick.js` from cron (`JOB_TICK=cron`); one tick at a time (a lock row). BullMQ, `worker.ts` and `WORKER_MODE` removed | ~450, split if over 500 |
| **H2** | The rest of Redis on the database: route rate limits (an `express-rate-limit` store), the `RateLimiter` port, the sign-in attempt counter, daily flags, the email-sent marker, and the cache (`cache_entries`: blocks, settings and counts are invalidated on change, so a per-process memory cache would be wrong when the host runs several processes); expired rows removed by a schedule. The Redis probe, `REDIS_URL`, `ioredis`, `bullmq`, `rate-limit-redis`, the Render Key Value, Docker's and CI's Redis removed | ~350 |

**Later, for the move itself** (sized when they start): MySQL (PORT-01: Prisma provider, the
`.pg.ts` queries' MySQL forms, search without `pg_trgm`); files on the account's disk (a local
`Storage` adapter, private files through the API); the web on LiteSpeed (`.htaccess` for the
security headers, CSP and SPA routing; robots, sitemaps and the landing without Pages Functions;
the API on the same domain, so no relay); deploy by `git pull`, the cron, a connection pool under
the 20-connection limit, and our own encrypted copy of the daily backup; then the cut-over.

**Questions (infrastructure, Robera to ask Yegara on Telegram):** Q-1 the plan: Premium (Standard
has no Node.js). Q-2 the Node.js versions in "Setup Node.js App" (we need 24). Q-3 whether our
server has PostgreSQL 13 with `pg_trgm`: if yes, the MySQL slice could be skipped (Sabona decides).

**Checked online 2026-12-06:** Q-2: Yegara's guides name no Node.js version ("Choose the Node.js
version"); it depends on the server, so Robera reads the list in the Setup Node.js App dropdown or
asks support. If 24 isn't there, the API must also run on 22 (a small slice: `engines`, CI on 22).
Q-3 settled: PostgreSQL there is version 13, "on some Premium servers only", and "Extensions such
as PostGIS or btree_gist cannot be added" (the plan page: "extra extensions cannot be added"). Our
search needs `pg_trgm`, an extension, so PostgreSQL on shared hosting is not a path: **MySQL as
planned.** No MySQL or MariaDB version is named either.

**Answered (Sabona, D-620):** the Node.js version can be switched as needed in cPanel, so it isn't a
constraint (we stay on 24); the database on Yegara is MySQL, whatever its version. Q-1 Premium
follows (Standard has no Node.js). No questions left for H1 and H2.

### PP1.14-H1 — Background jobs in the database

**Branch:** `slice/pp1.14-h1`, from `slice/pp1.14-r3`. 2026-12-06 (D-618, D-619).

**Built:**

- `jobs` and `job_schedules` (migration `0019_p1_14_jobs`). A job row has its run time, attempts,
  backoff, de-duplication key, lease, and how long it is kept when finished; a schedule row has
  the next run of one repeating job (its pattern stays in the code; `cron-parser`).
- `shared/infrastructure/jobs.ts`: `DbJobQueue` (the `JobQueue` port), `runTick` (queue the due
  schedules, deliver the outbox, run due jobs, repeat while work appears and the budget lasts;
  claims are conditional updates, so ticks running at once share the work), `JobTicker` (in the
  API: a tick right after a job is queued, after a response that published an event, and every
  minute with `JOB_TICK=timer`).
- `src/tick.ts` (`npm run tick`): one tick of up to 4 minutes, for cron every 5 minutes on Yegara
  (`JOB_TICK=cron`). `JOB_TICK` (`timer`, `cron`, `off`) replaces `WORKER_MODE`; BullMQ,
  `queue.ts` and `worker.ts` are gone; the browser tests start the API only.
- `Job.scope`: each integration test file has its own, so it never runs another file's jobs or
  schedules (they share the test database, as they shared Redis with a queue prefix).

**Checks (Node 26.12.0; CI uses 24):** `jobs.queue.test.ts` (12: payload and keeping a day,
backoff, the last attempt and its report, `PermanentJobError`, de-duplication, `removeOnComplete`,
delay, schedules and missed runs, scopes, two ticks at once, the budget, the in-process ticker and
shutdown); `outbox.test.ts` (`deliverDue`); `email.test.ts` (an unknown template fails once and is
kept 24 hours); `main.process.test.ts` (the cron tick exits 0 with the database down). Lint (0
errors, `main`'s 10 warnings), typecheck, depcruise, format:check, MySQL schema check, data
inventory, `npm test` (121 + 587 + 649), test:tools 134, test:int 754; the full
browser suite with `CI=1` (the API alone runs the jobs, emails through Mailpit): 208 passed, 52 skipped.

**Actual lines:** production about 400 net (jobs 351, runner 73, tick 22, schema 33; BullMQ
adapter and worker removed); tests +322/−316.

### PP1.14-H2 — The rest of Redis in the database; Redis removed

**Branch:** `slice/pp1.14-h2`, from `slice/pp1.14-h1`. 2026-12-06 (D-618, D-621).

**Built:**

- `counters` and `cache_entries` (migration `0020_p1_14_counters`). `DbCounters`: a fixed-window
  `hit` (the increment returns its own row inside a transaction, so concurrent hits each see their
  count, on PostgreSQL and MySQL), `decrement`, `clear`, `set`, `setOnce`, `remainingMs`,
  `purgeExpired`. An expired row counts as absent; the hourly `counters.purge` job deletes them.
- On it: the route rate limits (`DbRateLimitStore` for express-rate-limit, inside the existing
  fallback wrapper), the `RateLimiter` port, the sign-in attempt counter and lock, the daily
  activity flags, the email-sent marker; `DbCache` for the Cache port (shared by every process, so
  a block or a setting change is seen everywhere).
- Removed: `ioredis`, `rate-limit-redis`, `REDIS_URL`, the Redis health probe (health reports
  `db` only), the Redis service in Docker Compose, CI, the weekly workflows and `render.yaml`.

- **Found by the browser run:** Admin → Metrics lost "Show as table" when the weekly data arrived
  after the click (the chart remounts with the new granularity), 1 run in 5 on mobile. The choice
  now lives in `MetricsBoard`; a unit test changes the data after the click (fails without it);
  `metrics.spec.ts` 41 of 41 with `--repeat-each=5`.

**After deploy (founder):** delete `ayoungvest-redis` (Render → Key Value) and the API's old
`REDIS_URL` and `WORKER_MODE` variables; that closes O-1 (`encryption.md`).

**Checks (Node 26.12.0; CI uses 24):** `counters.test.ts` (6: the window, 50 hits at once counted
exactly (failed before the transaction), decrement and clear, `setOnce` under concurrency, purge,
the cache); the rate-limit, sign-in (lock expiry, store failing), health (database down) and
smoke-check tests updated. Lint (0 errors, `main`'s 10 warnings), typecheck, depcruise,
format:check, MySQL schema check, data inventory, migration drift, `npm test` (121 + 586 + 650),
test:tools 134, test:int 760; the full browser suite with `CI=1` and the local Redis stopped: 208
passed, 52 skipped, none flaky.

**Actual lines:** production +88/−280 in existing files plus 279 new (counters 112, cache 49,
rate limiter 87, daily flags 16, purge job 25): about 90 net; tests +243/−228 and 98 new.

### R4-F4 — The focus watch stops once the page is gone

**Branch:** `slice/pp1.14-r4-f4`, from `docs/p114-stack-merge` (#142). 2026-12-10 (D-624). Seen
once in a web unit run during the D-622 checks.

**Built:** each tick of `FocusOnNavigate`'s watch first checks that the document still exists and
stops if not. A test that ended mid-watch left the timer running (Vitest keeps Node's timers while
it removes jsdom's globals), and the next tick threw "document is not defined". No change in a
browser.

**Checks (Node 26.12.0; CI uses 24):** a unit test removes the document mid-watch and expects no
error and no timer left (fails without the change). Lint (0 errors, `main`'s 10 warnings),
typecheck, depcruise, format:check, MySQL schema check, data inventory, `npm test` (121 + 586 +
651), test:tools 134, build and its bundle checks, test:int 760, the browser suite with `CI=1`: 207 passed, 52 skipped, 1 flaky on retry (`layouts.spec.ts`, tab labels at 360 px, unrelated).

**Actual lines:** production +4/−1; tests +26/−1.

### R7 — Gate A readiness brief

**Branch:** `slice/pp1.14-r7`, from `slice/pp1.14-r4-f4` (#144). 2026-12-10 (D-625). Written:
`docs/launch/r1-gate.md`.

**Result:** not ready. Of the ten S12 items and the six workstream pass lines, none is met (10
partly, 6 open). Blockers first: Actions billing, the API deploy of `86ae8bb`, production services
(S00b), the `TRUST_PROXY` check. Found while writing it: no security review of S10 to H2 yet, and
§11 has 2 of 54 R1 rows marked. Follow-ups listed in order; none fixed here.

**Checks:** each status read on 2026-12-10 (live health and `/legal/current`, the Actions runs,
`CSP_MODE`, the open Dependabot alerts); format:check, test:tools, gitleaks.

**Actual lines:** docs 87 (brief) plus these notes, the decision and the handoff line.

### R1b — Security review of the slices merged after R1

**Branch:** `slice/pp1.14-r1b`, from `slice/pp1.14-r7` (#145). 2026-12-10 (D-627). Written:
`docs/security/r1-review.md` (R1b).

**Result:** `/security-review` over `dd1898b...86ae8bb` (S10, R2-F1, R4-F1 to F3, S11, R3, H1, H2)
found no high or medium. The hand review with R1's checklist, hardest on H2's counters and cache,
H1's jobs, R3's restore and monitor and R2-F1's purge, found one medium and two low, each fixed in
its own stacked slice (R1b-F1 to F3). Three risks accepted in the write-up.

- **F1 (`slice/pp1.14-r1b-f1`):** `restore-sql.mjs` decodes with a `StringDecoder`, so a letter
  split between chunks stays whole (the nightly check and `remote-db restore` share it). 4
  production lines; a test splits `ሰ` between two chunks (fails without the change). Checks: lint,
  format, typecheck, depcruise, MySQL schema, data inventory, `npm test` (121 + 586 + 651),
  test:tools 135, build. Integration and browser tests don't load the script.
- **F2 (`slice/pp1.14-r1b-f2`):** the project and profile meta routes cache only indexable answers,
  so random ids add no `cache_entries` rows, and private and unknown ids take the same path. 2
  production lines; both meta integration tests count the cache rows (they fail without the
  change). Checks: as F1, plus test:int 760.
- **F3 (`slice/pp1.14-r1b-f3`):** a job claimed again after its last attempt (its process ended
  mid-job) is marked failed and reported instead of run; the failure path moved into
  `markFailed`. Production +7 net (`jobs.ts`); a jobs integration test leaves a claimed job with
  its lease run out and expects no run (fails without the change). Checks: as F2, test:int 761,
  and the browser suite with `CI=1` on the whole stack: 207 passed, 52 skipped, 1 flaky on retry
  (`opportunity-save.spec.ts`, the saved button after a click; uses no cache, job or meta route).

**PRs:** #146 (the review), #147 (F1), #148 (F2), #149 (F3), stacked in that order.

**Checks:** format:check, test:tools, gitleaks.

**Actual lines:** docs 52 (review) plus the brief's rows, these notes, the decision and the handoff
line.

### A1 — The §11 R1 rows

**Branch:** `slice/pp1.14-a1`, from `slice/pp1.14-r1b-f3` (#149). 2026-12-10 (D-628).

**Result:** each of the 54 R1 rows in `IMPLEMENTATION_PLAN.md` §11.1 checked against the SRS text
and the tests (requirement IDs in test names, then the assertions): 46 ☑, each with its real test
files after the mark; 8 ☐ that need production email or file storage (S00b): ACC-01, ACC-02,
ACC-05, PRF-07, PRF-08, PRF-09, PRJ-04, NET-05. Their code and tests are done; they close with the
smoke check. No requirement text or "Verified by" cell changed. A1 in `r1-gate.md` updated.

**Checks:** every cited file exists; format:check, test:tools, gitleaks.

**Actual lines:** docs only: 52 status cells, the legend line, the decision, the brief's row, these
notes and the handoff line.

### SEC-07 — The written patch SLA

**Branch:** `slice/pp1.14-sec07`, from `slice/pp1.14-a1` (#150). 2026-12-10 (D-629). Written:
`docs/runbooks/security-patches.md`.

**Built:** the deadlines by severity (critical live within 7 days of the alert, high 30, medium and
low in the monthly Dependabot run or dismissed), who does each step (Sabona finds and fixes, Robera
merges and checks the deploy; Sabona's choice), and the steps from alert to live, including the
manual Render deploy while checks can't run. W6 in `r1-gate.md` updated. T10 stays open: the
weekly workflow can't run until Actions billing is fixed.

**Checks:** format:check, test:tools, gitleaks.

**Actual lines:** docs only: the runbook (36), the brief's rows, the decision, these notes and the
handoff line.

### MNT-01 — The maintainability check

**Branch:** `slice/pp1.14-mnt01`, from `slice/pp1.14-sec07` (#151). 2026-12-10 (D-630). Written:
`docs/launch/mnt-01-check.md`.

**Result:** met except preview deployments, which are off (D-414, D-421). Sabona chose to record
them as a known gap for Robera's sign-off. Found and fixed: 7 of the 36 exported shared components
and hooks in D-209's scope had `//` file headers, not doc comments; each header moved to a `/** */`
block above its component (comments only, the text unchanged). Every commit on `main` since
2026-10-21 is a PR merge; GitHub can't enforce that on a free private repository. W6 updated.

**Checks (Node 26.12.0; CI uses 24):** lint (0 errors, 10 warnings), typecheck, depcruise,
format:check, MySQL schema check, data inventory, `npm test` (121 + 586 + 651), test:tools 135,
build with `AV_BUILD_CANARY` and its three bundle checks, size (205.78 of 250 kB), test:int 761,
the browser suite with `CI=1`: 207 passed, 52 skipped, 1 flaky on retry (`layouts.spec.ts`, as
before).

**Actual lines:** production 0 (comments: +34/−26 in 7 files); docs: the check (20), the brief's
rows, the decision, these notes and the handoff line.

### A7 and A9 — ZAP and Lighthouse by hand

**Branch:** `slice/pp1.14-a7-a9`, from `slice/pp1.14-mnt01` (#152). 2026-12-10 (D-631). Rechecked
first: Actions still refused on billing (CI 14:54 UTC), API still on `8355eb7`.

**Result:** both workflows' steps by hand on the development machine. ZAP: no high on the local
build, the live web or the live API; three mediums (one for Robera to accept, one closing with A6,
one fixed in A7-F1). Lighthouse: PERF-01 met on all three pages (LCP 0.76 s, CLS 0, medians of 3).
Found and fixed: `lighthouse.yml` never asserted `/`; the ZAP gate could only accept a whole plugin.
A7 and A9 stay partly met until Sabona agrees to count a hand run.

**Checks (Node 26.12.0; CI uses 24):** format:check, test:tools, gitleaks.

**Actual lines:** tools +30/−8 (the gate and its tests), workflows +5/−2; docs: the two evidence
sections, the brief's rows, the decision, these notes and the handoff line.

### A7-F1 — No `Access-Control-Allow-Origin: *` on the web

**Branch:** `slice/pp1.14-a7-f1`, from `slice/pp1.14-a7-a9`. 2026-12-10 (D-632).

**Built:** Cloudflare Pages' default `Access-Control-Allow-Origin: *` is detached in `_headers` and
deleted by the Functions middleware (`DETACHED_HEADERS`). The smoke check's web header lines fail
while the live web sends it. Not on `/api`: the relay keeps the API's own CORS.

**Checks (Node 26.12.0; CI uses 24):** lint (0 errors, 10 warnings), typecheck, depcruise,
format:check, MySQL schema check, data inventory, `npm test`, test:tools 139, build with
`AV_BUILD_CANARY` and its three bundle checks, size (205.78 of 250 kB), test:int 761, the browser
suite with `CI=1`: 208 passed, 52 skipped.

**After the deploy:** the smoke check's web header lines pass, and the next ZAP run has no `10098`.

### A7 and A9 met — the hand runs counted

**Branch:** `slice/pp1.14-a7-a9-met`, from `slice/pp1.14-a7-f1` (#154). 2026-12-11 (D-633).
Rechecked first: Actions still refused on billing (the scheduled `db-backup` at 07:02 UTC), API
still on `8355eb7`.

**Result:** Sabona counts the 2026-12-10 hand runs (D-631), so A7 and A9 are met (2 of 16). The first
weekly runs after billing confirm them.

**Checks (Node 26.12.0; CI uses 24):** format:check, test:tools, gitleaks.

**Actual lines:** docs only: the brief's rows, the decision, these notes and the handoff line.

### jsdom 31 — the crop test reads numbers

**Branch:** `slice/pp1.14-jsdom31`, from `slice/pp1.14-a7-a9-met` (#155). 2026-12-11 (D-634).

**Built:** `PhotoSection.test.tsx` reads the crop offsets from the image's `transform` as numbers,
so it passes whether jsdom writes `+ -10px` (30) or `- 10px` (31, as browsers do), and checks the
clamp exactly (−12.8 px). Test only. Checked on `main` with #79 merged: web tests 650/650.

**Dependabot (D-634):** #79 merges after this; #78 after CI is back; #130 closed by Dependabot as
replaced by #143 (mergeable, without the packages H2 removed), which needs full CI.

**Checks (Node 26.12.0; CI uses 24):** lint (0 errors, 10 warnings), typecheck, depcruise,
format:check, MySQL schema check, data inventory, `npm test` (web 652), test:tools 139, build with
`AV_BUILD_CANARY` and its three bundle checks, size (205.78 of 250 kB), test:int 761, the browser
suite with `CI=1`: 207 passed, 52 skipped, 1 flaky on retry (`opportunity-save.spec.ts`).

**Actual lines:** test +16/−3; docs: the decision, these notes and the handoff line.


### Dependabot PRs tested (D-635)

**Branch:** `slice/pp1.14-dependabot-check`, from `slice/pp1.14-jsdom31` (#156). 2026-12-12. Docs only.

**How:** each PR fetched to `refs/scratch/pr<n>`, merged onto `origin/main` in a detached scratch
worktree, then `npm ci` and the CI fast job (Node 26.12.0). Nothing posted on the PRs.

| PR | Conflicts (`main`, stack) | Result |
| --- | --- | --- |
| #143 (32 minor and patch) | none, none | All fast checks pass; size 191.47 of 250 kB. Needs the Playwright container at 1.65.1 (slice 1). |
| #111 (terser 5.51.4) | none, none | Merges to `main`'s exact tree: already in S00a. Close. |
| #96 (cross-spawn 7.1.2) | none, none | Merges to `main`'s exact tree: already in S00a. Close. |
| #89 (react-router 8.5.1) | `apps/web/package.json`, both | `main` has 8.5.3 (S00a); #143 doesn't hold react-router. Close. |

**Proposed slices, stacked on #156 (Sabona to choose):** (1) the CI `e2e` and `browsers.yml` image
at `mcr.microsoft.com/playwright` v1.65.1-noble (`sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579`,
built 2026-11-13) with `@playwright/test` 1.65.1, checked with the browser suite; (2)
`OnboardingWizard.test.tsx` waits for the focus on the step heading (1 of 30 runs under load
failed, on `main` and on #143).

**Checks:** format:check, test:tools, gitleaks over the new commit.

### The wizard focus test waits for the focus (D-636)

**Branch:** `slice/pp1.14-wizard-focus`, from `slice/pp1.14-dependabot-check` (#157). 2026-12-12.

**Built:** `OnboardingWizard.test.tsx` waits for the focus on the step 2 heading instead of reading
`document.activeElement` once. Test only. Under load (6 runs at a time): 0 of 60 failed, against 1
of 30 on `main`; with the wizard's `focus()` call removed it still fails.

**Dependabot:** #111, #96 and #89 closed by Sabona (already on `main`, D-635).

**Checks (Node 26.12.0; CI uses 24):** lint, format:check, typecheck, depcruise, MySQL schema check,
data inventory, `npm test`, test:tools, build with `AV_BUILD_CANARY` and its three bundle checks,
size, gitleaks over the new commit. test:int and the browser suite run on the next slice, which
holds this one.

**Actual lines:** test +5/−3; docs: the decision, these notes and the handoff line.

### Playwright 1.65.1 and its CI image (D-637)

**Branch:** `slice/pp1.14-playwright-165`, from `slice/pp1.14-wizard-focus` (#158). 2026-12-12.

**Built:** `@playwright/test` 1.65.1 (lockfile: `playwright` and `playwright-core` only); the CI
`e2e` and `browsers.yml` containers at v1.65.1-noble (`sha256:1507cbfc…5579`, built 2026-11-13).
#143 merges cleanly on top and its browser jobs get the browsers they need.

**Checks (Node 26.12.0; CI uses 24):** lint (0 errors, 10 warnings), format:check, typecheck,
depcruise, MySQL schema check, data inventory, `npm test` (web 652), test:tools 139, build with
`AV_BUILD_CANARY` and its three bundle checks, size (205.78 of 250 kB), test:int 761, the browser
suite with `CI=1` on Playwright's Chromium 1255: 207 passed, 52 skipped, 1 flaky on retry
(`layouts.spec.ts:53`, the 360 px tab labels; 0 of 15 failed on repeat). Firefox and WebKit wait
for the first weekly `browsers.yml` run.

**Actual lines:** workflows +4/−4, package +1/−1, lockfile +12/−12; docs: the decision, these notes
and the handoff line.

### Gate A count corrected (D-638)

**Branch:** `slice/pp1.14-gate-count`, from `slice/pp1.14-playwright-165` (#159). 2026-12-12. Docs only.

**Changed:** `r1-gate.md`'s summary line says 9 partly and 5 open, as the rows do (it said 8 and 6).
No item changed.

### The usability kit (D-639)

**Branch:** `slice/pp1.14-usability-kit`, from `slice/pp1.14-gate-count` (#160). 2026-12-12. Docs only.
Rechecked first: Actions still refused on billing (the scheduled `db-backup` at 16:24 UTC, CI at
18:50 UTC), API still on `8355eb7`.

**Built:** `docs/launch/usability.md` (A4, W5): what's needed before the first session, recruitment
criteria, roles and setting, the consent text and the moderator script (both approved by Sabona),
the help rule, the timing sheet and the results tables. Sabona's answers: no incentive; Sabona
moderates, Robera takes notes; in person on the participant's own phone; English, Amharic and
Afaan Oromo for the consent and the spoken script. `r1-gate.md`: A4 and W5 point to the kit; both
stay open until the sessions.

**Checks (Node 26.12.0; CI uses 24):** format:check, test:tools, gitleaks over the new commit.

**Actual lines:** docs only: the kit, the brief's rows, the decision, these notes and the handoff line.

### The usability pre-check (D-640)

**Branch:** `slice/pp1.14-usability-precheck`, from `slice/pp1.14-usability-kit` (#161). 2026-12-12.
Docs only.

**How:** a temporary Playwright script (not committed) walked the task card as a new member on the
browser suite's stack (test build, local API, Mailpit), Chromium at 360 × 740 with touch, network
150 ms and 1.6 Mbit/s, CPU × 4, with screenshots of each screen. Scripted path 19 s, email 0.8 s.

**Found:** P-1 to P-5 in `usability.md` § Pre-check. P-1 (no way in until the sign-up switch after
legal v1) joins the kit's "Before the first session" and A3's row. P-2 to P-4 are fixed in UX-F1 to
F3, each its own slice on this one; P-5 is watched in the sessions.

**Checks (Node 26.12.0; CI uses 24):** format:check, test:tools, gitleaks over the new commit.

**Actual lines:** docs only: the pre-check section, the kit's prerequisite row, the brief's A3 and A4
rows, the decision, these notes and the handoff line.

### UX-F1 — a new page starts at the top (D-641)

**Branch:** `slice/pp1.14-ux-f1`, from `slice/pp1.14-usability-precheck`. 2026-12-12.

**Built:** `apps/web/src/app/ScrollOnNavigate.tsx` in `RootRoute`: on a new path by push or replace,
`window.scrollTo(0, 0)`; query-only changes, back, forward and the first load are left alone. Four
unit tests (three fail without the call). Walked again on the throttled phone: after "Save draft"
the editor opens at the top.

**Checks (Node 26.12.0; CI uses 24):** the CI fast job: gitleaks allow markers, vite-env, lint (0
errors, 10 warnings), format:check, typecheck, depcruise, MySQL schema check, data inventory,
`npm test`, test:tools, build with `AV_BUILD_CANARY` and its three bundle checks, size (205.86 of
250 kB); gitleaks over the new commit. test:int and the browser suite ran on UX-F3, which holds this:
all passed, none flaky (see UX-F3).

**Actual lines:** production 37 (the component 34, the router 3); tests 87.

### UX-F2 — no floating "+" where it covers the task (D-642)

**Branch:** `slice/pp1.14-ux-f2`, from `slice/pp1.14-ux-f1`. 2026-12-12.

**Built:** `PostProjectButton`'s floating variant returns nothing on onboarding, the new-project page
and the project editor. Four unit tests in `nav.test.tsx`.

**Checks (Node 26.12.0; CI uses 24):** the CI fast job as UX-F1 (size 205.91 of 250 kB); gitleaks
over the new commit. test:int and the browser suite ran on UX-F3, which holds this: all passed, none
flaky (see UX-F3).

### UX-F3 — a labelled "Post a project" on your own empty profile (D-643)

**Branch:** `slice/pp1.14-ux-f3`, from `slice/pp1.14-ux-f2`. 2026-12-13.

**Built:** `ProfileProjects` on your own profile with no projects: under "Projects you create or join
appear here." a "Post a project" button-link to `/projects/new` (`common:nav.postProject`, no new
text). Other members' profiles unchanged. One unit test in `ProfilePage.test.tsx` (fails without it).
Walked again on the 360 px phone after "Finish setup": the labelled link at y = 618, above the fold,
beside the floating "+".

**Checks (Node 26.12.0; CI uses 24), on top of the stack:** the CI fast job: gitleaks self-tests and
allow markers, vite-env, lint (0 errors, 10 warnings), format:check, typecheck, depcruise, MySQL
schema check, data inventory, `npm test` (web 661), test:tools 139, build with `AV_BUILD_CANARY` and
its three bundle checks, size (205.92 of 250 kB); test:int 761; the browser suite with `CI=1` on
Playwright 1.65.1's Chromium 1255: 208 passed, 52 skipped, none flaky (`layouts.spec.ts` and
`accessibility.spec.ts` unchanged by UX-F1's scroll reset and UX-F2's floating button); gitleaks over
the new commit.

**Actual lines:** production +17/−4; tests +12.

### CI-B — CI on merges to `main` only (D-644)

**Branch:** `slice/pp1.14-ci-budget`, from `slice/pp1.14-ux-f3`. 2026-12-13.

**Why:** the Actions refusals since 2026-12-06 are the free 2,000 minutes used up (2,040 from 1 to
6 December, CI on PR pushes) with the $0 limit; paying is ruled out (Sabona).

**Built:** `ci.yml` on pushes to `main` and by hand, its `changes` job comparing with the last
commit on `main` that passed CI (the PR-run lookup removed); Dependabot version updates off
(security updates stay); the PR template's CI line; `r1-gate.md` (blocker row, step 1),
`mnt-01-check.md`.
