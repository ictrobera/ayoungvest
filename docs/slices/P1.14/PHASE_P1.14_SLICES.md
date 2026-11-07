# Phase P1.14 — R1 quality, security and launch gate: implementation and readiness slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.14 — R1 quality, security and launch gate" (tasks T1–T23), with §2.6, §2.7, §11, §13.2 (D-1, D-2), §13.3 (Q-17).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.13/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP1.14-Sxx`.
**Format (your decision):** mixed. **Code slices** (S01–S05) use the normal template with production LOC budgets (300–500 target). **Readiness slices** (S06–S12) use the M0.4 adapted template (deliverables, effort, verification) and each states its **owner role**, **pass/fail criteria** and **evidence location** (`docs/launch/<slice>.md`). The launch-gate slice (S12) depends on every other slice and lists each evidence link as a checkbox.
**Status:** planning only. No code has been written; no reviews or tests have been run.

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
