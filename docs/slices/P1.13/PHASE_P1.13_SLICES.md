# Phase P1.13 — Admin metrics and platform settings: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.13 — Admin metrics and platform settings" (tasks T1–T4), with §1.4, §2.1, §2.3, §2.6, §2.7, §12, §13.3 (Q-16).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.12/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP1.13-Sxx`. **Sizing rule:** 300–500 production LOC per slice.
**Status:** planning only. No code has been written.

---

## 1. Phase P1.13 scope summary

**Objective (from the plan, refined by your decisions):** complete ADM-01 with typed, audited platform settings (incl. a scheduled announcement banner, a read-only runtime limits view and the team-cap override UI) and deliver ADM-02 metrics for admins: the eight required metrics plus moderation, deletion and data-request metrics, bucketed in the reporting time zone, with sector/country breakdowns, small-number suppression and aggregate CSV export.

**Commitments from earlier phases fulfilled here:**

| From | Commitment | Slice |
|---|---|---|
| P1.1 | `user_activity_days` feeds ADM-02 (extended here with first-seen timestamps and reporting time zone) | S01 |
| P1.7 (A-8) | Admin UI for the per-project team-cap override | S05 |
| P1.11 | Metrics count reports opened/closed and actions by type | S02 |
| P1.12 | Metrics exclude processing-restricted users; count deletions and data-subject requests | S02 |
| P1.2 | Metrics and Settings sections in the admin registry; settings changes audited | S04, S05 |

**Requirements in scope:**

| SRS ID | Text (Edited SRS) | P1.13 part |
|---|---|---|
| ADM-01 (rest) | "… admin console … with … platform settings." | Typed settings, banner, limits view, team-cap UI |
| ADM-02 | "… key metrics: sign-ups, activated users, weekly and monthly active users, projects published, connections, opportunities saved, reports opened and closed." | Eight metrics + extras, breakdowns, export |
| TRS-06 | Admin actions audited | Settings changes and exports audited |
| PRIV-01 | Data minimization | Aggregates only, "<5" suppression, restricted users excluded |

**Your decisions for this phase (2026-10-18):**

- **Activated user** = verified + onboarding completed + within 14 days of sign-up (config) at least one of: published a project, had a connection accepted, posted, joined a project team (accepted), or saved an opportunity. Follows don't count. Each qualifying action type is stored with its timestamp so the metric can be broken down by action and redefined later without losing history.
- **Reporting time zone:** config `REPORTING_TZ` (default `Africa/Addis_Ababa`); weeks start Monday; timestamps stored in UTC; buckets computed from raw timestamps in `REPORTING_TZ`; the metrics page states the zone ("All dates in EAT, UTC+3"). Activity tracking (P1.1) is changed to record the `REPORTING_TZ` day, the first-seen UTC instant (`firstSeenAt`) and the zone used (`reportingTz`), so days can be recomputed if the zone changes; older rows exist only in dev/test, noted in `docs/metrics.md`.
- **Settings included:** the plan's five keys (legal versions read-only, opportunity recheck days, urgent report reasons, scam guidance URL, announcement banner), the **team-cap override UI**, and a **read-only runtime limits view**.
- **Metrics scope:** admins see the eight ADM-02 metrics plus moderation actions by type, account deletions and data-subject requests (open/overdue); moderators see only moderation metrics in their queue view; restricted users excluded; aggregates only, no drill-down to named users; breakdowns show values under 5 as "<5"; overdue data-subject requests also appear as a warning on the admin home.
- **Breakdowns:** sign-ups, activated users and projects published by sector (primary profile/project sector) and by country; no city breakdown.
- **Announcement banner:** text per enabled language (English required), level info/warning, optional https link, start and end time, audience (everyone / signed-in), plain text, audited; info banners dismissible, warning banners not dismissible until their end time; dismissals stored on the server for signed-in users and in browser storage for visitors (fails safely); one active banner at a time.
- **Export:** CSV of the currently shown aggregates (same "<5" suppression), audited.

**Phase dependants:** P1.14 (load tests include the metrics endpoint; launch gate reviews admin functions), P2.1 (feature flags join the settings area), P2.7 (`opportunities.recheckDays` used by OPP-08 alerts).

**Out of scope:** feature flags (P2.1), analytics tooling (Plausible, P1.14 T18), editable runtime limits (view only), per-user drill-downs.

---

## 2. Decomposition principles and LOC methodology

**Principles:** one cohesive feature per slice at 300–500 LOC; data collection (activation events, activity days) separate from computation and API; settings and banner as their own API feature; two web slices (metrics; settings + banner). TDD: fixture tests per metric (plan), time-zone bucketing tests, suppression tests, settings schema/audit tests; `[SEC-01]` (member, moderator, curator, admin).

**LOC methodology** (unchanged); `docs/metrics.md` is docs. All numbers are **estimates**; measure with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=test,e2e <changed paths>`.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PP1.13-S01 | Metrics data collection and definitions | P1.1, P1.5–P1.8, P1.10 | ~380 | Migration (`platform_settings`, `metrics_daily`, `user_activation_events`), activity-day change (reporting day, `firstSeenAt`, `reportingTz`), activation handlers, metric definitions, `docs/metrics.md`. |
| PP1.13-S02 | Metrics computation, query and export API | S01, P1.11, P1.12 | ~460 | Daily materialization, WAU/MAU, breakdowns, restricted exclusion, suppression, CSV export, moderator metrics, overdue-DSR signal. |
| PP1.13-S03 | Platform settings and announcement banner API | P1.2 | ~420 | Typed settings store (cache, reauth, audit), five keys, banner schedule/levels/translations/audience, dismissals, runtime limits view. |
| PP1.13-S04 | Web metrics page | S02 | ~450 | Stat tiles, SVG line charts, range/granularity, breakdown tables with "<5", time-zone label, CSV export, moderator metrics, admin-home DSR warning. |
| PP1.13-S05 | Web settings, banner and team-cap UI | S03 | ~430 | Settings page, banner editor and display, runtime limits page, team-cap override UI. |
| | **Total** | | **~2,140** | All five in range. |

---

## 4. Detailed slice specifications

### PP1.13-S01 — Metrics data collection and definitions

**1. Identity**
- **Feature:** the data that ADM-02 metrics are computed from: activity days recorded in the reporting time zone with the first-seen timestamp and the zone used; activation events recorded per qualifying action type with timestamps; storage for platform settings and materialized daily metrics; and written metric definitions.
- **Value:** ADM-02 accuracy and auditability; your activation and time-zone decisions.

**2. Traceability**
- **SRS:** ADM-02.
- **Plan tasks:** T1 (migration `platform_settings`, `metrics_daily`), T3 (definitions in `docs/metrics.md`).
- **Inherited acceptance:** plan Q-16 definition (extended by your decision).

**3. Scope**
- **Included:**
  - **Migration `p1_13_admin`:** `platform_settings` (`key` PK, `value` Json, `updatedBy`, `updatedAt`); `metrics_daily` (`day` string `YYYY-MM-DD`, `metric`, `dimension` (`none` | `sector` | `country` | `action` | `type`), `dimensionValue`, `value` int, `reportingTz`; PK (`day`, `metric`, `dimension`, `dimensionValue`)); `user_activation_events` (`userId`, `action { project_published, connection_accepted, post_created, team_joined, opportunity_saved }`, `occurredAt`; PK (`userId`, `action`) — first occurrence per type); `banner_dismissals` (S03 uses it; created here, A-1); `user_activity_days` adds `firstSeenAt` (UTC) and `reportingTz`.
  - **Config:** `REPORTING_TZ` (default `Africa/Addis_Ababa`), `ACTIVATION_WINDOW_DAYS=14`.
  - **Activity middleware (P1.1-S09) change:** the day key is computed in `REPORTING_TZ`; on the first request of that day store `firstSeenAt` and `reportingTz` (Redis flag key uses the reporting day).
  - **Activation handlers** (outbox): `ProjectPublished` (owner), `ConnectionAccepted` (both users), `PostCreated` (author), team membership created via join-request acceptance or invitation acceptance (member), saved opportunity (user) → insert the first occurrence per user and action (ignore duplicates); follows ignored.
  - **Definitions** (`admin/domain/metric-definitions.ts`): sign-ups (verified accounts? A-2: counts all created accounts; verified count shown separately), activated users (by sign-up cohort day: verified + onboarding completed + any activation event within the window), WAU/MAU (distinct users with activity days in the trailing 7/30 reporting days), projects published (first `publishedAt`), connections (accepted, by `respondedAt`), opportunities saved (`createdAt`), reports opened/closed (cases `openedAt`/`resolvedAt`), moderation actions by type, account deletions (confirmed and purged), data-subject requests (created, closed, open overdue); exclusions (processing-restricted users; deleted users counted only in deletion metrics).
  - `docs/metrics.md` (docs): each metric's definition, sources, time zone, exclusions, suppression rule, and the dev/test-only note about older activity rows.
- **Excluded:** computation and API (S02).
- **Behavior after:** activation and activity data are captured correctly from now on.
- **Edge cases:** an activation event after the 14-day window still stored (useful for breakdowns) but doesn't count toward activation; a user active at 23:30 and 00:30 EAT → two reporting days; DST irrelevant for EAT but supported by `Intl` if the zone changes.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/prisma/schema.prisma` + migration | Existing / new (generated) | Tables and columns | T1 |
| `apps/api/src/modules/identity/http/activity.middleware.ts`, repository | Existing (PP1.1-S09) | Reporting-day recording | Your decision |
| `apps/api/src/modules/admin/application/activation-handlers.ts` | New | Activation events | Your decision |
| `apps/api/src/modules/admin/domain/metric-definitions.ts`, `reporting-time.ts` | New | Definitions, bucketing helpers | T3 |
| `apps/api/src/config/env.ts`, `.env.example` | Existing | Config | Your decision |
| `docs/metrics.md` | New (docs, 0 LOC) | Definitions | T3 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `schema.prisma` | Modified | 60 |
| Activity middleware + repository | Modified | 40 |
| Activation handlers | New | 90 |
| Definitions + reporting-time helpers | New | 160 |
| Config, module wiring | Modified | 30 |
| **Total** | | **~380** |

**6. Implementation steps:** reporting-time unit tests (day/week buckets in EAT and a DST zone; Monday weeks) → helpers → definitions with fixtures → activity middleware change → activation handlers with integration tests → migration → `docs/metrics.md`.

**7. Testing plan:** unit — bucketing; integration — each activation event recorded once per user/action; follows ignored; activity rows carry reporting day, `firstSeenAt`, `reportingTz`; window rule.

**8. Acceptance criteria:** activation events and reporting-day activity are recorded as defined; definitions are documented.

**9. Dependencies and integration:** prerequisites P1.1 (activity), P1.5 (connections), P1.6 (publish), P1.7 (team join), P1.8 (posts), P1.10 (saves); provides data and definitions; downstream S02. Unresolved: A-1, A-2.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: about 440 production lines added and 7 removed (S01a +251 / −7, S01b +187; new files 270 raw; modified files +168 / −7). Estimate ~380.

---

### PP1.13-S02 — Metrics computation, query and export API

**1. Identity**
- **Feature:** a daily job materializes every metric per reporting day (and breakdowns by sector and country for sign-ups, activated users and projects published; by action for activation; by type for moderation actions); `GET /admin/metrics` returns series for a range at day or week granularity with totals, breakdowns ("<5" suppression), and the time zone; restricted users are excluded; admins download the shown aggregates as CSV (audited); moderators get moderation metrics; the admin home gets an overdue-DSR signal.
- **Value:** ADM-02; P1.11 and P1.12 commitments.

**2. Traceability**
- **SRS:** ADM-02, PRIV-01, TRS-06.
- **Plan tasks:** T3 (daily job and query endpoint). API row `GET /admin/metrics`.
- **Inherited acceptance:** "[ADM-02] seeded data produces the expected counts per metric (each metric has a fixture test); members → 403."

**3. Scope**
- **Included:**
  - Job `metrics.daily` (02:30 reporting time): recomputes the previous 2 reporting days (late events) and on demand a range (`npm run metrics:backfill -- --from --to`); upserts `metrics_daily` rows; excludes users in `user_processing_restrictions` (P1.12 `ProcessingRestrictionQuery`) from user-based metrics; computes activated users for cohorts whose window closed or is open (marked provisional, A-3).
  - `GET /admin/metrics?from=&to=&granularity=day|week&breakdown=none|sector|country|action` (admin): series per metric with totals; weeks Monday-based in `REPORTING_TZ`; today's partial values computed live (cheap counts) and flagged; breakdown values `< 5` returned as `'<5'` (and excluded from totals' reconstruction — totals are true counts, A-4); response includes `reportingTz` and its UTC offset label.
  - `GET /admin/metrics/export.csv?…` (admin): the same aggregates as CSV with suppression; audited (`metrics.export` with parameters).
  - `GET /moderation/metrics?from=&to=` (moderator/admin): reports opened/closed, actions by type, median time to resolution, overdue urgent cases.
  - `GET /admin/home-signals` (admin): overdue data-subject requests count (P1.12) for the admin-home warning.
  - Ports: reads modules through query ports (no cross-module internals): `ProjectMetricsQuery`, `NetworkMetricsQuery`, `ContentMetricsQuery`, `OpportunityMetricsQuery`, `ModerationMetricsQuery`, `PrivacyMetricsQuery` (portable `groupBy`/count by date bucket; bucketing done in application code from UTC timestamps, A-5).
- **Excluded:** UI (S04).
- **Behavior after:** admins and moderators get accurate, privacy-preserving metrics.
- **Edge cases:** range > 400 days → 422; a day with zero activity returns 0 (not missing); deleted users removed from user-based counts after purge except in deletion metrics; restricted user excluded retroactively on recompute.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/admin/application/metrics.query.ts`, `metrics-materializer.ts` | New | Query and materialization | T3 |
| `apps/api/src/modules/admin/infrastructure/prisma-metrics.query.ts` | New | `metrics_daily` reads/writes | T3 |
| Module metric query ports (projects, network, content, opportunities, moderation, privacy) | New | Counts per module | Layering |
| `apps/api/src/modules/admin/http/metrics.routes.ts`, `moderation/http/metrics.routes.ts` | New | Endpoints, CSV | Plan + decisions |
| `apps/api/src/jobs/metrics-daily.ts`, `scripts/metrics-backfill.ts` | New | Job, backfill | T3 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Query + materializer | New | 160 |
| Repository | New | 50 |
| Module query ports (6) | New | 120 |
| Routes (incl. CSV) | New | 70 |
| Job + backfill | New | 40 |
| Schemas | Modified | 20 |
| **Total** | | **~460** |

**6. Implementation steps:** fixture tests per metric (plan) with a seeded dataset across EAT midnight boundaries → module query ports → materializer → query service → routes and CSV → job/backfill.

**7. Testing plan:** [ADM-02] each metric's fixture test (sign-ups, activated, WAU, MAU, projects published, connections, opportunities saved, reports opened, reports closed) plus moderation actions by type, deletions, DSRs (plan + extras); members → 403 (plan), moderators → 403 on admin metrics but 200 on moderation metrics; restricted users excluded; "<5" in breakdowns; week buckets start Monday in EAT; CSV matches the JSON with suppression and is audited; overdue DSR signal.

**8. Acceptance criteria:** all metrics compute correctly in the reporting time zone with breakdowns, suppression and exclusions; CSV export is audited.

**9. Dependencies and integration:** prerequisites S01, P1.11 (cases/actions), P1.12 (restrictions, deletions, DSRs); provides metrics API; downstream S04, P1.14 (load tests). Unresolved: A-3, A-4, A-5.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: about 1,230 production lines added and 43 removed (S02a +609 / −1 without the merge of `main` in `f2b04f0`, S02b +328 / −1, S02c +290 / −41; new files 968 raw; modified files +259 / −43). Estimate ~460; split in three (D-562).

---

### PP1.13-S03 — Platform settings and announcement banner API

**1. Identity**
- **Feature:** admins read and change typed platform settings (each key validated by its own Zod schema, changes require recent re-authentication, are cached for 30 seconds and audited with before/after values): legal current versions (read-only view), opportunity recheck days, urgent report reasons (used by P1.11's urgency rule), scam guidance URL, and the announcement banner (translations, level, https link, schedule, audience; one active). A public endpoint serves the active banner; signed-in dismissals are stored on the server. A read-only runtime limits endpoint lists the config values set in earlier phases.
- **Value:** ADM-01 platform settings; your banner and limits decisions.

**2. Traceability**
- **SRS:** ADM-01, TRS-06.
- **Plan tasks:** T2 (settings service with schemas, audit and cache).
- **Inherited acceptance:** "[ADM-01] setting update requires admin + reauth, validates the schema and is audited."

**3. Scope**
- **Included:**
  - `settings-schema.ts`: registry `{ key, schema, default, readOnly?, description }`: `legal.currentVersions` (read-only, derived from `legal_documents`), `opportunities.recheckDays` (int 7–180, default 30), `moderation.urgentReasons` (array of report reasons, must include `scam_fraud`, A-6), `support.scamGuidanceUrl` (https URL), `site.announcementBanner` (`{ id, texts: { en, am?, om? } (≤ 300 chars, plain), level: info|warning, linkUrl?: https, startsAt, endsAt, audience: everyone|signed_in }` or null).
  - `SettingsService.get(key)` (Redis cache 30 s, invalidated on write), `list()`, `set(actor, key, value)` (admin + `requireRecentAuth`, schema validation, audit `settings.update` with key and before/after — values contain no personal data).
  - P1.11 urgency rule reads `moderation.urgentReasons` (small change).
  - Routes: `GET /admin/settings`, `PUT /admin/settings/:key`.
  - **Banner:** `GET /banner` (public): active banner if `now ∈ [startsAt, endsAt)` and audience matches; text in the requested language with English fallback; `dismissible = level === 'info'`. `POST /me/banner-dismissals/:bannerId` (signed-in) → `banner_dismissals`; `GET /banner` excludes dismissed info banners for that user. Setting a new banner replaces the previous (one active).
  - **Runtime limits view:** `GET /admin/runtime-limits` (admin) → curated list of config values from earlier phases (rate limits, expiries, caps, retention periods, grace periods) with descriptions and their source phase; read-only (A-7).
- **Excluded:** UI (S05); feature flags (P2.1).
- **Behavior after:** settings and the banner are manageable and auditable.
- **Edge cases:** `endsAt` before `startsAt` → 422; http link → 422; warning banner dismissal attempt → 409; cache invalidated across instances (key versioning).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/admin/domain/settings-schema.ts` | New | Key registry | Plan file table |
| `apps/api/src/modules/admin/application/settings.service.ts`, `banner.service.ts`, `runtime-limits.ts` | New | Services | T2 + decisions |
| `apps/api/src/modules/admin/infrastructure/prisma-settings.repository.ts`, `prisma-banner-dismissal.repository.ts` | New | Persistence | T2 |
| `apps/api/src/modules/admin/http/{settings.routes.ts, banner.routes.ts}` | New | Routes | Plan |
| `apps/api/src/modules/moderation/domain/urgency.ts` | Existing (PP1.11-S01) | Read setting | Integration |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Settings schema registry | New | 80 |
| Services (3) | New | 150 |
| Repositories | New | 50 |
| Routes | New | 70 |
| Urgency change, schemas, codes | Modified | 70 |
| **Total** | | **~420** |

**6. Implementation steps:** schema unit tests → registry → services → repositories → routes → urgency integration → runtime limits list.

**7. Testing plan:** [ADM-01] update requires admin + reauth, validates the schema, audited with before/after (plan); cache invalidation; read-only key rejects writes; banner active window, audience, language fallback, info dismissal persisted, warning not dismissible, one active; https enforcement; runtime limits list matches config; `[SEC-01]` non-admins denied.

**8. Acceptance criteria:** settings are typed, editable by admins with re-authentication and audit; the banner behaves as decided; runtime limits are visible read-only.

**9. Dependencies and integration:** prerequisites P1.2 (admin, audit), P1.1 (reauth), P1.11 (urgency rule); provides settings API, banner API; downstream S05, P2.1, P2.7. Unresolved: A-6, A-7.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: about 760 production lines added and 21 removed (S03a +316 / −6, S03b +445 / −15; new files 559 raw; modified files +202 / −21). Estimate ~420; split in two (D-574).

---

### PP1.13-S04 — Web metrics page

**1. Identity**
- **Feature:** the admin Metrics section shows stat tiles for the eight ADM-02 metrics plus moderation, deletion and DSR metrics, lightweight SVG line charts per metric, a date range and day/week toggle, breakdown tables (sector, country, activation action) with "<5" values, the time-zone label, and CSV export. Moderators see a moderation metrics panel in their queue view. The admin home shows a warning when data-subject requests are overdue.
- **Value:** ADM-02 for admins; your visibility decisions.

**2. Traceability**
- **SRS:** ADM-02, UI-03, ACC-A-01.
- **Plan tasks:** T4 (admin pages: stat tiles + simple line charts, lightweight SVG, no chart library). File `features/admin/metrics/pages/MetricsPage.tsx`.
- **Inherited acceptance:** DoD "the metrics page shows all eight metrics".

**3. Scope**
- **Included:** `MetricsPage` (range picker, granularity toggle, `StatTile` grid, `LineChart` (SVG, accessible: title, description, data table fallback), `BreakdownTable` with "<5", "All dates in EAT, UTC+3" label from the API, provisional/partial markers, "Download CSV"); `ModerationMetricsPanel` in the moderation queue page (P1.11-S08); `AdminHomeSignals` warning on the admin home (P1.2-S03 page); strings `admin.json`; follows the project's chart conventions (the repository's dataviz guidance applies at implementation time).
- **Excluded:** settings (S05).
- **Behavior after:** admins and moderators read metrics in the console.
- **Edge cases:** empty ranges show zero lines; long ranges at day granularity paginate or auto-switch to weeks (A-8); color contrast meets ACC-A-01 in light/dark.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/admin/metrics/pages/MetricsPage.tsx` | New | Page | Plan |
| `apps/web/src/features/admin/metrics/components/{StatTile, LineChart, BreakdownTable, RangeControls}.tsx` | New | Components | Plan + decisions |
| `apps/web/src/features/admin/moderation/components/ModerationMetricsPanel.tsx` | New | Moderator metrics | Your decision |
| `apps/web/src/features/admin/pages/AdminHomePage.tsx` | Existing (PP1.2-S03) | Overdue DSR warning | Your decision |
| `apps/web/src/features/admin/sections.ts`, API/hooks, strings | Existing | Wiring | — |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `MetricsPage.tsx` | New | 90 |
| Components (4) | New | 210 |
| Moderation panel | New | 50 |
| Admin home signal | Modified | 25 |
| Wiring, API/hooks | Modified | 40 |
| Strings | Modified | 35 |
| **Total** | | **~450** |

**6. Implementation steps:** component tests (chart renders series and accessible table; "<5" rendering; range controls) → components → page → panel and home signal → E2E.

**7. Testing plan:** E2E — admin opens Metrics: all eight metrics + extras shown with the EAT label; switches to weeks; opens a sector breakdown with "<5" values; downloads CSV; moderator sees only the moderation panel; member gets NotFound; overdue DSR warning on admin home. Axe passes (charts have text alternatives).

**8. Acceptance criteria:** the metrics page shows all eight ADM-02 metrics plus extras with correct labels, breakdown suppression and export (plan DoD).

**9. Dependencies and integration:** prerequisites S02, P1.2-S03, P1.11-S08; provides metrics UI. Unresolved: A-8.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: about 1,180 production lines added and 93 removed (S04a +675 / −1, S04b +506 / −92; new files 946 raw; modified files +235 / −93). Estimate ~450; split in two (D-578).

---

### PP1.13-S05 — Web settings, banner and team-cap UI

**1. Identity**
- **Feature:** the admin Settings section edits each typed setting (with re-authentication), including a banner editor (translations, level, https link, schedule, audience, preview); a read-only Runtime limits page; a team-cap override form (find a project, set a cap with a reason). The banner component in all layouts shows the active banner, with dismissal for info banners (server for signed-in users, browser storage for visitors, failing safely).
- **Value:** ADM-01 in the UI; P1.7 commitment; your banner decisions.

**2. Traceability**
- **SRS:** ADM-01, TRS-06, C-7 (banner texts are admin content per language).
- **Plan tasks:** T4 (settings page). File `features/admin/settings/pages/SettingsPage.tsx`. P1.7 A-8.
- **Inherited acceptance:** DoD "settings are editable and audited".

**3. Scope**
- **Included:** `SettingsPage` (one form per key; read-only legal versions with links; `withReauth` on save; before/after shown in a toast); `BannerEditor` (texts per enabled language with English required, level, link (https validation), start/end pickers in reporting time with UTC shown, audience, live preview); `RuntimeLimitsPage` (grouped table with descriptions and source phase); `TeamCapOverridePage` (project lookup by URL/ID, current cap, new cap + reason, audited via P1.7 API); `SiteBanner` component mounted in `PublicLayout` and `AppLayout` (fetch `/banner`; info dismiss → server or `localStorage` wrapped in try/catch; warning shows until end); sections registered; strings.
- **Excluded:** feature flags (P2.1).
- **Behavior after:** admins manage settings, the banner and team caps; users see the banner as configured.
- **Edge cases:** banner text over 300 chars → inline error; `localStorage` blocked → banner shows each visit; switching language picks the matching text or English.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/admin/settings/pages/{SettingsPage, RuntimeLimitsPage, TeamCapOverridePage}.tsx` | New | Pages | Plan + decisions |
| `apps/web/src/features/admin/settings/components/BannerEditor.tsx` | New | Banner editor | Your decision |
| `apps/web/src/shared/components/SiteBanner.tsx`, layouts | New/existing | Banner display | Your decision |
| `apps/web/src/features/admin/sections.ts`, API/hooks, router, strings | Existing | Wiring | — |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Three pages | New | 190 |
| `BannerEditor.tsx` | New | 90 |
| `SiteBanner.tsx` + layouts | New/modified | 60 |
| Wiring, API/hooks | Modified | 50 |
| Strings | Modified | 40 |
| **Total** | | **~430** |

**6. Implementation steps:** component tests → banner component → settings pages → editor → team-cap page → wiring → E2E.

**7. Testing plan:** E2E — admin edits recheck days with reauth (audit row via API check); schedules an info banner → visible to visitors and members → dismissed by a member (persists across devices) and by a visitor (persists in the browser); a warning banner can't be dismissed; runtime limits page lists values; team-cap override raises a project's cap and is audited. Axe passes.

**8. Acceptance criteria:** settings are editable with re-authentication and audit; the banner displays and dismisses per the rules; team caps can be overridden in the UI (P1.7 commitment).

**9. Dependencies and integration:** prerequisites S03, P1.7-S04 (cap API), P1.2-S03; provides settings UI and banner display. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: about 1,650 production lines (S05a ~810, S05b ~840; see the slice notes).

---

## 5. Slice dependency graph

```
P1.1 + P1.5–P1.8 + P1.10 ──▶ PP1.13-S01 (data collection, definitions)
                                   └──▶ PP1.13-S02 (computation, query, export) ──▶ PP1.13-S04 (web metrics)
P1.2 + P1.11 ──▶ PP1.13-S03 (settings, banner API) ──▶ PP1.13-S05 (web settings, banner, team cap)
```

- S01: P1.1, P1.5–P1.8, P1.10
- S02: S01, P1.11, P1.12
- S03: P1.2, P1.11
- S04: S02
- S05: S03, P1.7

No cycles. **Parallel:** S01 ‖ S03; then S02 ‖ S05; S04 after S02. **Critical path:** S01 → S02 → S04.

---

## 6. Parallelizable slices and required execution order

| Window | Slices in parallel |
|---|---|
| Start | S01, S03 |
| After S01 / S03 | S02, S05 |
| After S02 | S04 |

**Recommended order:** S01 → S02 → S03 → S04 → S05.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Part | Slice(s) |
|---|---|---|
| ADM-01 | Platform settings | S03, S05 |
| ADM-02 | Sign-ups | S01, S02, S04 |
| ADM-02 | Activated users | S01 (events, definition), S02, S04 |
| ADM-02 | WAU / MAU | S01 (reporting days), S02, S04 |
| ADM-02 | Projects published, connections, opportunities saved | S02, S04 |
| ADM-02 | Reports opened and closed | S02, S04 |
| TRS-06 | Settings changes and exports audited | S02, S03 |
| PRIV-01 | Aggregates, "<5", restricted excluded | S02, S04 |

| Plan task | Slice(s) |
|---|---|
| T1 migration | S01 |
| T2 settings service | S03 |
| T3 metrics job, endpoint, `docs/metrics.md` | S01 (definitions), S02 |
| T4 admin pages | S04, S05 |

| Plan test / DoD | Verified in |
|---|---|
| [ADM-02] fixture per metric; members 403 | S02 |
| [ADM-01] admin + reauth, schema, audit | S03 |
| DoD: eight metrics shown; settings editable and audited | S04, S05 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `REPORTING_TZ`, reporting-time helpers | S01 | S02; later reporting (P2.x) |
| Activation event types (extensible) | S01 | Future activation definitions |
| Module metric query ports | S02 | P2.x metrics (messages, organizations) add ports |
| Settings registry (`settings-schema.ts`) | S03 | P2.1 feature flags area, P2.7 (`opportunities.recheckDays`) |
| Banner API and `SiteBanner` | S03, S05 | Operations (maintenance, scam alerts) |
| Runtime limits view | S03 | Each later phase registers its config values in the list |

**Boundary with P1.14:** load tests include `GET /admin/metrics`; security review covers settings and export.
**Boundary with P2.1:** feature flags are added as a settings sub-area using the same audit and re-authentication rules.
**Boundary with P2.7:** OPP-08 recheck alerts read `opportunities.recheckDays`.

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? |
|---|---|---|
| S01 | ~380 | Yes |
| S02 | ~460 | Yes |
| S03 | ~420 | Yes |
| S04 | ~450 | Yes |
| S05 | ~430 | Yes |
| **Total** | **~2,140** | All in range; no exceptions |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-18):**
- D-a: target phase P1.13 (confirmed after the "P1.1" typo); same conventions; 300–500 LOC sizing.
- D-b: activated-user definition with five qualifying actions, follows excluded, events stored per type with timestamps.
- D-c: `REPORTING_TZ` (default EAT), Monday weeks, buckets from raw UTC timestamps, zone shown; activity rows store reporting day, `firstSeenAt` and `reportingTz`; older rows dev/test only.
- D-d: settings: plan's five keys, team-cap override UI, read-only runtime limits view.
- D-e: admin metrics = eight + extras; moderators see moderation metrics; aggregates only; "<5" in breakdowns; overdue DSR warning on admin home.
- D-f: breakdowns by sector and country (no city).
- D-g: scheduled multilingual banner with info/warning rules, https links, server/browser dismissals, one active.
- D-h: CSV export of aggregates with suppression, audited.

**Assumptions (please confirm or correct):**
- **A-1:** the `banner_dismissals` table is created in S01's migration (with the other P1.13 tables) and used by S03.
- **A-2:** "sign-ups" counts all created accounts per day; verified sign-ups are shown alongside (users can't sign in unverified, P1.1 D-c, so the gap shows verification drop-off).
- **A-3:** activated-user counts for sign-up cohorts whose 14-day window hasn't closed yet are shown as provisional.
- **A-4:** totals are always true counts; only breakdown cells under 5 are shown as "<5" (so a total can't be reconstructed exactly from suppressed cells).
- **A-5:** day/week bucketing happens in application code from UTC timestamps (portable; no database time-zone functions), with indexes on the timestamp columns.
- **A-6:** `moderation.urgentReasons` must always include `scam_fraud` (TRS-03 requires scam reports to be urgent); admins can add more reasons.
- **A-7:** the runtime limits view is a curated list maintained in code (each phase registers its values), read-only; changing a value still needs a deploy.
- **A-8:** day granularity is limited to ranges of 120 days; longer ranges switch to weeks automatically.

**Risks:**
- **R-1:** metric definitions drift as features change; mitigated by `docs/metrics.md`, fixtures per metric and stored activation events.
- **R-2:** small-number suppression can confuse admins; mitigated by an explanation tooltip.
- **R-3:** materialization lag (daily) — today's values computed live and flagged.

**Gaps:** **G-1** feature flags (P2.1); **G-2** editable runtime limits (view only by your decision); **G-3** product analytics (Plausible, P1.14 T18).

**Unresolved questions:** none block S01–S05. A-1 to A-8 are open for your confirmation.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase P1.13 requirement mapped | Yes: ADM-01 (rest), ADM-02, TRS-06, PRIV-01 aspects (§7) |
| Every plan task T1–T4 mapped | Yes (§7) |
| Every plan test and DoD item verified | Yes (§7) |
| Earlier-phase commitments fulfilled | Yes: P1.1, P1.2, P1.7 (A-8), P1.11, P1.12 (§1 table) |
| Your decisions D-b to D-h reflected | Yes, across S01–S05 |
| One cohesive feature per slice; 300–500 LOC | Yes (§9) |
| Clear scope boundaries | Yes |
| LOC excludes tests, docs, generated SQL | Yes |
| Valid dependency order | Yes (§5) |
| No reliance on unimplemented functionality | Yes |
| Observable acceptance criteria | Yes |
| No scope leakage | Yes; feature flags, analytics and editable limits excluded |

---

## 12. Slice notes

Earlier P1.13 slices are recorded in the decision log (§13.4 of the plan: D-559 to D-571). From S02c
on, each slice also gets a note here.

### PP1.13-S02c — Moderator metrics and the overdue-request signal

**Branch:** `slice/pp1.13-s02c`, from `slice/pp1.13-s02b` (D-562 split). Built by Sabona with Claude;
the founder confirmed the slice owner.

**Answers (D-572, the recommended options):**

1. **Queues.** `GET /moderation/metrics` counts only the viewer's queues: moderators the moderation
   queue, admins every queue. `metrics_daily` mixes the three queues and P1.11 hides admin-queue cases
   from moderators (D-480), so the series are computed live from the moderation tables, reusing the
   S02a materializer and the S02b query service (Monday weeks, today partial, "<5", 400-day limit).
2. **Admin home signal.** `overdueDataRequests` added to `GET /admin/system/status` (already
   admin-only and already fetched by the console), not a new `/admin/home-signals`.
3. **Median time to resolution** shown with its case count, not suppressed below 5.
4. **Curators** get 403 on `/moderation/metrics`.
5. **Notes** kept here and in the decision log.
6. **Node.** Node 24 is not installed on this machine; the checks ran on Node 26.12.0 (CI uses 24).

**Claude's choices, for review:** actions taken without a case belong to no queue, so they count only
for admins (whose totals then match `/admin/metrics`); S02a's module-root moderation source
(`modules/moderation/metric-source.ts`) now reads through `PrismaModerationStats` instead of Prisma
directly, so the new and the old reads are the same code.

**Built:**

| Path | Change |
|---|---|
| `packages/shared/src/schemas/admin-metrics.ts` | `moderationMetricsQuerySchema` (breakdown `none`/`type`), `ModerationMetricsResponse` |
| `packages/shared/src/schemas/admin.ts` | `SystemStatus.overdueDataRequests` |
| `admin/application/metrics.query.ts`, `metric-sources.ts`, `admin/index.ts` | optional metric subset; `overdueRequests` on a source; `moderatorMetricsSeries` (live, never stored); the status sums the sources' overdue counts |
| `moderation/domain/roles.ts`, `stats.ts` | queues per role (moved from `case-query.service.ts`); `median` |
| `moderation/application/ports.ts`, `moderation-metrics.service.ts` | `ModerationStatsQuery` port; the service (role → queues, series, median, overdue urgent) |
| `moderation/infrastructure/prisma-moderation-stats.ts` | the reads, by queue |
| `moderation/http/metrics.routes.ts`, `moderation/index.ts` | route and wiring |
| `moderation/metric-source.ts` | uses `PrismaModerationStats` with every queue |
| `privacy/infrastructure/prisma-dsr.repository.ts`, `privacy/metric-source.ts` | `countOverdue(now)` (shares the queue's overdue filter); registered as the source's `overdueRequests` |
| `docs/metrics.md` | moderation metrics and the admin-home warning |

The overdue count reaches the admin module through the privacy metric source (S02a's registration),
not an import of the privacy index, which would close a cycle (admin → privacy → moderation → admin).

**Tests:** unit `moderation/domain/stats.test.ts` (median; queues per role). Integration
`moderation.metrics.test.ts`: a moderator's series, median and overdue count cover only the
moderation queue; an admin's cover every queue and case-less actions; Monday weeks; "<5" by type; no
median without resolved cases; 422 for a reversed range, over 400 days and other breakdowns;
`[SEC-01]` visitor 401, member 403, curator 403, moderator 200, admin 200. `admin.system.test.ts`:
overdue requests (open and in progress past due count; not yet due, completed and rejected don't);
its existing `[SEC-01]` block covers visitors, members, curators and moderators.

**Size:** production code about 290 lines added and 41 removed (new files 153 raw, 123 code lines by
cloc; modified files +137 / −41). Estimate ~210; D-562 had ~150 before the queue scoping.

**Checks (Node 26.12.0, 2026-12-02):** lint (0 errors; 10 existing web warnings), typecheck,
depcruise (546 modules, no violations; raw SQL ok), format:check, unit tests (shared 109, api 552, web
487) and API integration tests (101 files, 682 tests) all green. One web unit test
(`opportunities.test.tsx`, a card heading) failed once in the full run and passed on 3 re-runs alone
and on a full re-run; it is outside this slice (timing under load).

**Approved (aac, D-573):** committed and pushed to `origin/slice/pp1.13-s02c` as a backup; no PR
until P1.13 is complete.

### PP1.13-S03a — Typed platform settings

**Branch:** `slice/pp1.13-s03a`, from `slice/pp1.13-s02c`. Built by Sabona with Claude.

**Answers (D-574, the recommended options):** S03 split into S03a (settings) and S03b (banner,
runtime limits); a change to the urgent reasons applies to new reports only; changes need the
10-minute password re-entry; the recheck days and the scam guidance link are built now as planned;
runtime limits return codes only, with descriptions written in S05; new error messages come with
each slice for approval.

**Built:**

| Path | Change |
|---|---|
| `packages/shared/src/schemas/admin-settings.ts` | the four keys, value schemas (recheck days 7–180; urgent reasons must include `scam_fraud`, kept in list order without repeats; https link or none), request and `AdminSetting` contracts |
| `packages/shared/src/errors/codes.ts`, `locales/en/errors.json` | `SETTING_READ_ONLY` and its English message (needs approval) |
| `admin/domain/settings.ts` | defaults (30, `['scam_fraud']`, none), editable keys, parsing |
| `admin/application/settings.service.ts` | `get` (30 s Redis cache; a stored value that no longer fits reads as the default), `list`, `set` (read-only → 409; schema → 422; audit lock, `settings.value.updated` with before and after; same value → no change; cache entry dropped) |
| `admin/infrastructure/prisma-settings.repository.ts` | `platform_settings` reads and upsert (null stored as JSON null) |
| `admin/http/settings.routes.ts`, `admin/index.ts` | `GET /admin/settings`, `PUT /admin/settings/:key` (admin, re-authentication, CSRF); `settingsService` for other modules |
| `identity/index.ts` | `currentLegalVersions` for the read-only key |
| `moderation/domain/urgency.ts`, `application/report.service.ts`, `index.ts` | a report is urgent when its reason is in the setting, read once per report |

**Text for approval:** `SETTING_READ_ONLY`: "This setting can’t be changed here. It’s shown for
reference only." (only `legal.currentVersions` is read-only; the web app shows it with links in S05).

**Tests:** unit: urgency with the setting's list (a reason added there makes a case urgent).
Integration `admin.settings.test.ts`: defaults and the read-only legal key; a change with
re-authentication, audited with before and after, the same value not audited again; the link set and
cleared; 422 for each invalid value, a missing value and an unknown key; 409 for the legal key; 403
without re-authentication and without CSRF; a harassment report is not urgent by default and is
after the reason is added (also shows the cache is dropped on change); `[SEC-01]` visitor 401,
member, curator and moderator 403 on both routes. The test file clears the settings cache entries
before and after each test (Redis is shared and the keys are fixed).

**Size:** production code about 316 lines added and 6 removed (new files 265 raw, 209 code lines by
cloc; modified files +51 / −6). Estimate ~300.

**Checks (Node 26.12.0, 2026-12-02):** lint (0 errors; the 10 existing web warnings), typecheck,
depcruise (552 modules, no violations; raw SQL ok), format:check, unit tests (shared 109, api 553,
web 487, including the every-error-code-has-a-message test) and API integration tests (102 files,
697 tests) all green.

**Approved (aac, D-575),** with the `SETTING_READ_ONLY` text; committed, pushed to
`origin/slice/pp1.13-s03a` and opened as a PR against `slice/pp1.13-s02c`.

### PP1.13-S03b — Announcement banner and runtime limits

**Branch:** `slice/pp1.13-s03b`, from `slice/pp1.13-s03a`. Built by Sabona with Claude.

**Answers (D-576, the recommended options):**

1. **Language.** `GET /banner?lang=en|am|om` (default `en`; other values → 422). A missing
   translation falls back to English, and the response says which language the text is in.
2. **Banner ID.** The server assigns it: a new ID when the text, level or link changes; the same ID
   when only the start, end or audience changes, so moving the end time doesn't bring back a banner
   members dismissed. An `id` sent by the admin is ignored.
3. **Dismissing.** Only the banner currently shown to that member can be dismissed (otherwise 404
   `BANNER_NOT_FOUND`); a warning banner → 409 `BANNER_NOT_DISMISSIBLE`; dismissing again → 204. The
   member's rows for earlier banners are deleted at the same time, so each member has at most one row
   and no cleanup job is needed.
4. **Data export.** A member's dismissals (banner ID and time) are in their data export.
5. **Runtime limits.** The config values changed by deploy (retention, expiries, caps, grace
   periods, windows, switches, auto-hide thresholds per type) and the rate-limit rules as running
   (after `RATE_LIMIT_OVERRIDES`). Codes are the env names and `rateLimit.<policy>`, with a `group`
   code for the S05 table. Constants written in the code (signed-link lifetimes, the 10-minute
   re-authentication, the settings cache) are not listed.
6. **End time already passed** when saving → 422 `ENDS_IN_PAST`.

**Claude's choices, for review:** banner texts on one line without control characters (HTML is
kept as plain text and shown as text, as posts); no rate limit on `GET /banner`, as other public
reads; `Cache-Control: private, no-store` on it, since the answer depends on who is signed in.

**Node.** Node 24 is not installed on this machine; the checks run on Node 26.12.0 (CI uses 24).

**Baseline (fresh branch, before any change, Node 26.12.0):** lint, typecheck, depcruise,
format:check, unit tests (shared 109, api 553, web 487) and API integration tests (102 files, 697
tests) all green.

**Built:**

| Path | Change |
|---|---|
| `packages/shared/src/schemas/admin-settings.ts` | `site.announcementBanner` (texts per language, English required, trimmed, 1–300 characters on one line; level; https link or none; start and end with a zone, stored in UTC, end after start; audience) or null; `bannerQuerySchema`, `bannerIdParamsSchema`, `ActiveBanner`, `RuntimeLimit` |
| `packages/shared/src/errors/codes.ts`, `locales/en/errors.json` | `BANNER_NOT_FOUND`, `BANNER_NOT_DISMISSIBLE` and their English messages (need approval) |
| `admin/domain/banner.ts` | `bannerFor` (window, audience, language with English fallback, dismissible) and `prepareBanner` (end already passed, ID kept or new) |
| `admin/domain/settings.ts`, `application/settings.service.ts` | the banner's default (none) and a prepare step run in the change's transaction with the stored value, the clock and a new ID |
| `admin/domain/runtime-limits.ts` | the curated list: 51 config values and the per-type auto-hide thresholds by env name, every rate-limit rule as running, each with group, unit and source phase |
| `admin/application/banner.service.ts`, `infrastructure/prisma-banner-dismissals.ts` | the shown banner without the member's dismissed info banner; dismissing (404, 409, at most one row per member) |
| `admin/http/banner.routes.ts`, `admin/index.ts` | `GET /banner`, `POST /me/banner-dismissals/:bannerId`, `GET /admin/runtime-limits` |
| `container.ts` | `rateLimitPolicies`: the rules as running, after `RATE_LIMIT_OVERRIDES` |
| `admin/privacy-adapter.ts` | dismissals in the member's data export, read through `PrismaBannerDismissals` |

The runtime limits route sits in `banner.routes.ts` with the banner routes (one small file instead of
two). The 422 detail codes (`ENDS_BEFORE_START`, `ENDS_IN_PAST`, `HTTPS_REQUIRED`, `TOO_LONG`,
`REQUIRED`, `PLAIN_TEXT_ONLY`) get their text in S05 with the editor, as S03a's did.

**Text for approval:**

- `BANNER_NOT_FOUND` (404): "This announcement has ended or been replaced. Refresh the page to see
  the latest."
- `BANNER_NOT_DISMISSIBLE` (409): "This announcement can’t be dismissed. It stays up until it ends."

**Tests:** unit: the banner schema (`packages/shared/src/schemas/admin-settings.test.ts`: UTC times,
no link as null, a sent ID kept for the server to replace, end before or at the start, http link, no
or blank English, 301 characters, line break, control character, no zone; 300 allowed);
`admin/domain/banner.test.ts` (window edges, audience, fallback, dismissible, ID kept or new, end
passed; runtime limits: one entry per rule with source, env names, auto-hide per type, unique codes).
Integration `admin.banner.test.ts`: set and audited, the server's ID, `Cache-Control`; ID kept for a
time-only edit and new for new text; 422 for each invalid value and `ENDS_IN_PAST` by name; shown
from the start up to the end; signed-in audience; language and fallback, `lang=fr` → 422; cleared
with null; a member's dismissal hides it for them only, again → 204; a time-only edit keeps it
dismissed, new text shows it again and replaces the row; warning → 409; other ID, not started,
invalid ID → 404/422; no CSRF → 403; the export. `[SEC-01]`: `GET /banner` 200 for visitors,
members, curators, moderators and admins; dismissing 401 for visitors and 204 for every role.
`admin.runtime-limits.test.ts`: running values, units, groups and phases; rate-limit rules as
running; no secrets or addresses; `[SEC-01]` visitor 401, member, curator and moderator 403 (admin
200 above). `admin.settings.test.ts`: the new key's default.

**Size:** production code about 445 lines added and 15 removed (new files 294 raw, 241 code lines
by cloc; modified files +151 / −15). Estimate ~360–400; over it mainly because of the runtime limits
list (`runtime-limits.ts`, 125 raw lines) and the shared contracts (+72).

**Checks (Node 26.12.0, 2026-12-02):** lint (0 errors; the 10 existing web warnings), typecheck,
depcruise (557 modules, no violations; raw SQL ok), format:check, unit tests (shared 121, api 565,
web 487) and API integration tests (104 files, 724 tests) all green.

**Approved (aac, D-577),** with the two texts and Claude's choices; committed on
`slice/pp1.13-s03b`.

### PP1.13-S04a — Admin metrics page

**Branch:** `slice/pp1.13-s04a`, from `slice/pp1.13-s03b`. Built by Sabona with Claude.

**Answers (D-578, the recommended options):**

1. **Split.** S04a: the admin Metrics page. S04b: breakdown tables, the moderators' metrics, the
   overdue data-requests warning and the browser test `admin/metrics.spec.ts`.
2. **Layout.** A tile per metric with its range total, and one chart for the selected tile (kept in
   the URL), not 14 charts.
3. **Range.** The last 30 days by day by default; presets 7, 30 and 90 days and 12 months; custom
   dates up to 400 days (the API's limit).
4. **Overdue warning (S04b).** On every admin page for admins while data requests are overdue, with
   a link to Data requests: `/admin` redirects to the first section, so there is no home page to
   put it on.
5. **Moderators' metrics (S04b).** A Metrics tab in Moderation (`/admin/moderation/metrics`).
6. **Breakdowns (S04b).** A table per metric of range totals per value, largest first, with "<5"
   and "Not set"; per-day values stay in the CSV.

**Claude's choices, for review:** presets use the browser's date (the API counts in the reporting
zone and stops at its today); weekly and monthly active members say "On the last day of the
range"; the zone is named by the browser in the page's language ("East Africa Time"); tooltips and
the table say "Provisional", with the full sentence once under the chart; the query hook sits in
`api.ts`, as the privacy pages keep their calls; the line uses the primary color, whose contrast
on the card is at least 3:1 in light (`#17643f`) and dark (`#4cc48a`) mode (the palette
validator's categorical checks don't apply to a single series).

**Chart (dataviz guidance):** one series on one axis, no legend (the title names it); a 2px line
and a 1px recessive grid with clean ticks (1, 2 or 5 × 10ⁿ); the part that can still change
dashed, with a note; a crosshair that snaps to the nearest period on hover and with the arrow keys
(Home, End), read out to screen readers; "Show as table" for every value; a new range keeps the
old numbers faded until it arrives.

**Built:**

| Path | Change |
|---|---|
| `features/admin/metrics/range.ts` | presets, custom dates (400 days), the view in the URL |
| `features/admin/metrics/api.ts` | `getMetrics`, `metricsCsvUrl`, `useMetrics` (previous data kept) |
| `features/admin/metrics/components/{RangeControls, StatTile, LineChart}.tsx` | filters, tiles, the chart |
| `features/admin/metrics/pages/MetricsPage.tsx` | the page: zone line, Download CSV, tiles, chart |
| `shared/api/keys.ts`, `app/routes.ts`, `app/router.tsx`, `features/admin/sections.ts` | the admin-only route; Metrics shown in the nav |
| `packages/shared/locales/en/admin.json` | `metrics.*` |
| `sections.test.ts`, `router.test.tsx`, `e2e/admin/shell.spec.ts` | Metrics in the nav lists |

**Texts for approval (English):** the planned drafts (intro, the 14 metric names, presets, "By day",
"By week", the 120-day note, the zone line, "On the last day of the range", "Today so far", the
provisional sentence, "Show as table", "Show as chart", "Date", "Week of", "Count", "Download CSV"),
plus: "Choose an end date after the start, up to 400 days later.", "The dashed part of the line can
still change.", "Provisional", "Week of {{date}}", the group labels "Dates" and "Group by", and the
chart's screen-reader summary "{{metric}} from {{from}} to {{to}}. Highest: {{max}}."

**Tests:** `range.test.ts` (default, presets, weeks, metric, custom dates and the 400-day limit,
the URL); `LineChart.test.tsx` (the summary, the dashed part and its notes, the keyboard readout
with "Today so far" and "Provisional", the table with "Week of", no dashed part when final, clean
steps); `MetricsPage.test.tsx` (tiles with totals and the last-day note, the zone line, the CSV
link, choosing a metric, 12 months → weeks note and "By day" disabled, custom dates over 400 days
not asked for, error with Try again).

**Size:** production code about 675 lines added and 1 removed (new files 609 raw, 536 code lines
by cloc; modified files +66 / −1). Estimate ~420; over it mainly because of the chart
(`LineChart.tsx`, 269 raw lines: hover, keyboard, table view) and JSX written one attribute per
line.

**Checks (Node 26.12.0, 2026-12-02):** lint (0 errors; the 10 existing web warnings), typecheck,
depcruise, format:check, unit tests (shared 121, api 565, web 507) and API integration tests (104
files, 724 tests) all green. Not yet looked at in a real browser: that comes with S04b's browser
test.

**Approved (aac, D-580),** with the texts and Claude's choices; committed on `slice/pp1.13-s04a`.
Looked at later in a real browser (with S04b): the tooltip's date wrapped near the right edge, so
its text is kept on one line (in this commit).

### PP1.13-S04b — Breakdowns, moderators' metrics and the overdue notice

**Branch:** `slice/pp1.13-s04b`, from `slice/pp1.13-s04a`. Built by Sabona with Claude. Choices: D-578
answers 4 to 6; no new questions.

**Claude's choices, for review:** one shared `MetricsBoard` (zone line, tiles, chart, breakdown)
for Admin → Metrics and the moderators' tab; the breakdowns each metric allows are mirrored in the
web app (`METRIC_BREAKDOWNS`, as the API's metric definitions); the breakdown is kept in the URL and
in the CSV link, so the file holds what is shown; existing labels reused (`moderation:actions.*`,
`privacy:requests.types.*`, `vocab:sectors.*`, country names from `useDisplayNames`); the notice
uses `role="status"` and the warning color, and the system status is fetched only for admins
(moderators would get 403); Data requests reads `?overdue=1`; the median shows "—" when nothing was
resolved.

**Built:**

| Path | Change |
|---|---|
| `features/admin/metrics/components/BreakdownTable.tsx` | range totals per value: order, "<5", "Not set", names, notes |
| `features/admin/metrics/components/MetricsBoard.tsx` | the shared board, with the breakdown choice for the selected metric |
| `features/admin/metrics/{pages/MetricsPage.tsx, range.ts, api.ts, components/StatTile.tsx}` | the page on the board; breakdown in the URL and requests; `useModerationMetrics`; a static tile |
| `features/admin/moderation/pages/ModerationMetricsPage.tsx`, `components/ModerationTabs.tsx` | Moderation → Metrics and its tab |
| `features/admin/layout/OverdueRequestsNotice.tsx`, `app/layouts/AdminLayout.tsx`, `features/admin/hooks.ts` | the notice on every admin page; `useSystemStatus({ enabled })` |
| `features/admin/privacy/pages/DataRequestsAdminPage.tsx` | "Overdue only" on from `?overdue=1` |
| `shared/api/keys.ts`, `app/routes.ts`, `app/router.tsx` | `/admin/moderation/metrics` (moderators and admins) |
| `packages/shared/locales/en/admin.json` | `metrics.breakdown.*`, `metrics.values.*`, `metrics.moderation.*`, `metrics.overdueRequests*`, `moderation.tabs.metrics` |

**Texts (approved with the aac):** "Break down by", "No breakdown", "Sector", "Country", "Action",
"Type", the table caption "{{metric}} by {{breakdown}}", "Numbers under 5 show as “<5” to protect
privacy.", "Members can list several sectors, so the rows can add up to more than the total.",
"Nothing to break down for these dates.", "Not set", "Published a project", "Had a connection
accepted", "Posted", "Joined a project team", "Saved an opportunity", "Deletion confirmed",
"Account removed", "Moderation metrics", "These count the cases in the moderation queue.", "These
count every queue.", "Median time to resolution", "{{hours}} hours", "{{count}} cases resolved",
"Overdue urgent cases", "Right now", "{{count}} data requests are past their due date.", "Review
data requests", the tab "Metrics".

**Tests:** `range.test.ts` (breakdown read and applied only when the metric allows it);
`BreakdownTable.test.tsx` (order; sectors with both notes; countries; types per metric; actions);
`MetricsPage.test.tsx` (a sector breakdown asked for and shown; no choice for WAU);
`moderation-metrics.test.tsx` (a moderator's queue line, median and overdue tiles, the tab current;
actions by type; an admin's every queue and no median; the notice for admins with its link, none at
0, never asked for moderators). Browser test `e2e/admin/metrics.spec.ts`: admin (zone line, the 14
metrics, chart, weeks, sector breakdown, table "Week of", CSV download on desktop), moderator
(Moderation → Metrics; Admin → Metrics not found), member (not found), the overdue notice (count
stubbed: a request is overdue only 30 days after it arrives; the count is tested in
`admin.system.test.ts`) and its link. `shell.spec.ts` with Metrics in the nav.

**Looked at in a real browser** (desktop, 360 px phone, dark mode; the dataviz guidance's last
step): clean ticks and layout; the tooltip's date wrapped at the right edge, fixed in S04a's commit.
Playwright's Chromium was installed on this machine for the browser tests.

**Size:** about 500 lines added and 90 removed (new files 337 raw; modified files +164 / −90, of
which about 70 moved from `MetricsPage.tsx` into the shared board), plus the browser test. Estimate
~220; over it mainly because of the shared board and the moderators' page.

**Checks (Node 26.12.0, 2026-12-02):** lint (0 errors; the 10 existing web warnings), typecheck,
depcruise, format:check, unit tests (shared 121, api 565, web 521), API integration tests (104
files, 724 tests), browser tests `admin/metrics.spec.ts` and `admin/shell.spec.ts` (19 passed, 2
skipped by design; mobile and desktop; axe clean).

**Approved (aac, D-581),** with the texts and Claude's choices; committed on `slice/pp1.13-s04b`.

### PP1.13-S05a — Admin settings page and banner editor

**Branch:** `slice/pp1.13-s05a`, from `slice/pp1.13-s04b`. Built by Sabona with Claude.

**Answers (D-582, the recommended options):**

1. **Split.** S05a: the admin Settings page (one form per key, the banner editor with a live preview,
   the password check on save, the field-error texts). S05b: the banner in the public and app
   layouts with dismissals, the Runtime limits page, the team-cap override and the browser test
   `admin/settings.spec.ts`.
2. **Banner times** are entered in the reporting time zone, with UTC shown under each. `GET
   /admin/settings` now returns `{ settings, reportingTz }`; nothing read it before this slice.
3. **One Settings nav entry** with three tabs: Platform settings, Runtime limits, Team caps (S05b
   adds the last two).
4. **Current team cap (S05b):** a small admin-only `GET /admin/projects/:id/team-cap` (project
   title, override or default, team size); the project is found by its URL or ID.
5. **Runtime limit descriptions (S05b):** one short sentence per code (~75) in `admin.json`, listed
   for approval with S05b; a code the web app doesn't know shows as the code.
6. **Saving** shows "Setting saved." and the new value on the page; before and after stay in the
   audit log.

**Baseline:** the branch starts at S04b's commit, whose state passed every check (D-581: lint,
typecheck, depcruise, format, unit, integration and browser tests, Node 26.12.0).

**Claude's choices, for review:** the forms use plain state with `withReauth`, as the other admin
panels (not React Hook Form); the banner is checked with the shared schema before it is sent and
the problems are shown next to their fields; the server's 422 codes are shown under the card;
banner times are converted with `Intl` only (`zoned-time.ts`, twice around clock changes); the
preview and S05b's banner share `shared/components/BannerView.tsx` (texts in `common:banner.*`, as
the banner shows in every layout); the zone name moved to `shared/lib/zone-name.ts` (used by the
metrics pages too); each card restarts from the saved value (keyed by `updatedAt`); legal versions
link to `/legal/<slug>/<version>` through the shared document list (stored types such as
`code_of_conduct` differ from the slugs; found when the page was looked at in a browser).

**Built:**

| Path | Change |
|---|---|
| `packages/shared/src/schemas/admin-settings.ts`, `admin/http/settings.routes.ts`, `admin/index.ts` | `GET /admin/settings` returns `{ settings, reportingTz }` |
| `features/admin/settings/api.ts` | `getSettings`, `putSetting`, `useSettings`, `useSaveSetting` (password check, toast, 422 codes) |
| `features/admin/settings/zoned-time.ts` | reporting-zone wall clock ↔ UTC |
| `features/admin/settings/components/SettingForms.tsx` | the card, problem texts, legal versions, recheck days, urgent reasons (scam or fraud locked), scam link |
| `features/admin/settings/components/BannerEditor.tsx` | texts per language with counts, level, link, start and end with UTC, audience, preview, save, remove |
| `features/admin/settings/pages/SettingsPage.tsx` | the page |
| `shared/components/BannerView.tsx`, `shared/lib/zone-name.ts` | the banner as shown; the zone name |
| `features/admin/sections.ts`, `app/{routes.ts, router.tsx}`, `shared/api/keys.ts` | Settings shown in the nav; admin-only route |
| `packages/shared/locales/en/{admin.json, common.json}` | `admin:settings.*`, `common:banner.*` |

**Texts for approval (English):** the planned drafts (page title and intro, "Setting saved.", the
setting titles and hints, the banner editor's labels, "{{count}} of {{max}} characters", "{{time}}
UTC", "Preview", "Save banner", "Remove banner", "No banner is set.", the field errors), plus:
"Save", "Opportunity rechecks" (card title), "Between 7 and 180 days.", "Urgent reports are
reviewed first. Scam or fraud is always urgent. Changes apply to new reports.", "Where members can
read about scams. Leave it empty for none.", "Link", "These follow the published legal documents
and can’t be changed here.", "Version {{version}}", "Times are in {{zone}}.", "Level", "Who sees
it", "Enter a full link, starting with https://.", "This is needed.", "Scam or fraud must stay
urgent.", "Check this value and try again.", and for the banner itself (`common`): "Announcement"
(its region name), "See details" (its link), "Dismiss announcement" (its close button, S05b).

**Tests:** `settings-rules.test.ts` (EAT ↔ UTC, a zone with summer time, unfinished fields; the
banner value and each problem by field); `SettingsPage.test.tsx` (every card; legal links by slug;
recheck days saved with "Setting saved."; scam or fraud locked and a reason added in list order;
the server's problem in words; the banner sent with EAT times as UTC and a preview; problems next
to fields with nothing sent; an existing banner shown in EAT and removed); `BannerView.test.tsx`
(region, language, safe link, close button only when dismissible); `admin.settings.test.ts` now
reads `{ settings, reportingTz }`; Settings added to the nav lists (`sections.test.ts`,
`router.test.tsx`, `shell.spec.ts`).

**Looked at in a browser** (desktop and 360 px phone): clean; the legal names were raw keys for two
documents, fixed above.

**Size:** production code about 810 lines added and 13 removed (new files 708 raw, 623 code lines
by cloc; modified files +100 / −13). Estimate ~450; over it mainly because of the banner editor
(validation by field, times with UTC, preview) and the four separate forms.

**Checks (Node 26.12.0, 2026-12-03):** lint (0 errors; the 10 existing web warnings), typecheck,
depcruise, format:check, unit tests (shared 121, api 565, web 540), API integration tests (104
files, 724 tests), browser test `admin/shell.spec.ts` (passed, mobile and desktop, axe clean).

**Approved (D-583),** with the texts and Claude's choices: Sabona asked to commit, push and open
the PR, taken as the aac. Committed on `slice/pp1.13-s05a`, pushed, PR against `slice/pp1.13-s04b`.

### PP1.13-S05b — Banner in the layouts, runtime limits and team caps

**Branch:** `slice/pp1.13-s05b`, from `slice/pp1.13-s05a` (upstream unset, so a push can't land on
S05a). Built by Sabona with Claude. The last P1.13 slice.

**Answers (D-584, the recommended options):**

1. **One slice**, re-estimated at ~850–950 production lines (~150 of them strings in `admin.json`).
2. **Where the banner shows:** the public and app layouts (pages on `AdaptiveLayout` included),
   under the header, scrolling with the page. Not in the admin console, where the editor's preview
   shows it.
3. **Dismissals across sign-in:** every dismissal is also kept in the browser, so it stays hidden
   after signing out. Signed in, a banner already dismissed in this browser is sent to the server
   quietly instead of shown.
4. **A failed dismissal:** the banner hides at once; if the call fails it comes back with the error
   as a toast; 404 (replaced meanwhile) loads the new banner.
5. **Team caps** use P1.7's `PUT` as it is: reason required and audited, no password check.
6. **A cap below the team's current size** is allowed, with a note: nobody is removed, nobody new
   joins until there's room.
7. **Browser test:** `admin/settings.spec.ts` changes platform-wide state, so it runs in its own
   Playwright project after the phone and desktop projects (desktop width, one phone-width banner
   check) and restores what it changes.
8. **Runtime limits layout:** two columns, Limit (description, code, "Added in …") and Value; one
   row per rate-limit policy with a line per rule; the API's order within each group.
9. **Team caps page:** the project kept in the URL (`?project=`); any `…/projects/<id>` link or a
   bare ID; the existing project-status labels.
10. **`message` and `ai` rate limits** (listed, not used yet) say "Not in use until …".

**Node.** Node 24 is not installed on this machine; the checks run on Node 26.12.0 (CI uses 24).

**Baseline (fresh branch, before any change, Node 26.12.0, 2026-12-03):** lint (0 errors; the 10
existing web warnings), typecheck, depcruise (558 modules), format:check, unit tests (shared 121,
api 565, web 540), API integration tests (104 files, 724 tests), browser tests
`admin/shell.spec.ts` and `layouts.spec.ts` (33 passed, 8 skipped by design) all green.

**Claude's choices, for review:** the banner lives in `features/banner/` (it needs the session and a
query; the layouts already import features), not `shared/components/`; the browser keeps one
dismissed banner ID (`av:banner-dismissed`), replaced by the next; the banner is cached for 5
minutes and asked for again on focus, on a language change and on sign-in or sign-out; a member's
dismissal that fails stays remembered in the browser, so on the next visit it is hidden and sent
again (D-584 answer 3); the team-cap read is `TeamSettingsService.teamCapOf` on the existing
`ProjectRepository.find` and `TeamRepository.usage` (no new Prisma reads), so a project removed by
moderation or deleted is "not found", as for the `PUT`; its tests sit in
`projects.team-extras.test.ts`, next to the `PUT`'s, to reuse its project setup; the Team caps page
checks the cap (1–1000) and the reason (at least 5 characters) before sending, and a problem clears
as soon as the field changes; the Settings tabs scroll sideways at 360 px, as the admin nav does;
the e2e file explains how to run it alone (`--project=platform-wide --no-deps`), because Playwright
runs a project's dependencies in full.

**Built:**

| Path | Change |
|---|---|
| `packages/shared/src/schemas/teams.ts` | `TeamCapStatus` |
| `projects/application/team-settings.service.ts`, `http/team-settings.routes.ts`, `index.ts` | `GET /admin/projects/:id/team-cap` (admins): title, status, override, default, cap in force, members, open invitations |
| `features/banner/{api.ts, dismissed.ts, SiteBanner.tsx}` | the banner in the page's language (en-XA asks for English), dismissals in the browser (try/catch) and on the server, the quiet send, a failed dismissal back with its error, a replaced banner reloaded |
| `app/layouts/{PublicLayout, AppLayout}.tsx` | `SiteBanner` under the header |
| `features/admin/settings/components/SettingsTabs.tsx`, `pages/SettingsPage.tsx` | Platform settings, Runtime limits, Team caps |
| `features/admin/settings/pages/RuntimeLimitsPage.tsx` | grouped tables (shared group order, empty groups left out), description or code, code, "Added in", values in words, a line per rule |
| `features/admin/settings/{project-ref.ts, pages/TeamCapsPage.tsx}` | link or ID, project in the URL, status, default or own cap with a reason, below-size note, field problems, not found |
| `features/admin/settings/api.ts`, `shared/api/keys.ts`, `app/{routes.ts, router.tsx}` | hooks; `/admin/settings/runtime-limits` and `/admin/settings/team-caps` (admins) |
| `packages/shared/locales/en/admin.json` | `settings.tabs.*`, `limits.*` (82 descriptions), `teamCaps.*` |
| `apps/web/playwright.config.ts` | the `platform-wide` project after the phone and desktop projects; they skip its file |

**Texts for approval (English):** as drafted in the plan, unchanged: the tabs ("Settings sections",
"Platform settings", "Runtime limits", "Team caps"); Runtime limits (intro, the seven group names,
"Limit", "Value", "Added in {{phase}}", "On", "Off", the unit forms, the four rule forms "{{max}} in
{{window}}, per IP address / member / email address / link", and the 82 descriptions: 23 rate-limit
policies, 51 config values, 8 auto-hide types); Team caps (intro, "Project link or ID", "Find
project", "Paste a project link or ID.", "Open project", "Status", "Current cap", "Default", "Set
for this project", "Members", "Pending invitations", "New cap", "Use the default ({{cap}})", "Set a
cap for this project", "Cap", "Between 1 and 1000.", "Reason", "Recorded in the audit log. At least
5 characters.", "Save cap", "Team cap saved.", the below-size note, "Enter a whole number from 1 to
1000.", "Write at least 5 characters."). No new error codes; the banner uses `common:banner.*` and
the existing error messages.

**Tests:** integration (`projects.team-extras.test.ts`): the default with members and open
invitations (an expired invitation not counted), the override, back to the default; missing,
malformed and deleted projects → 404 with nothing leaked; `[SEC-01]`: visitor 401; member, the
project's owner, curator and moderator 403 with no data; admin 200 above. Unit: `SiteBanner.test.tsx`
(10: language and `lang`, visitor in the browser only, remembered, blocked storage, member on the
server and in the browser, the quiet send, warning without a close button, a failed dismissal, a
replaced banner, none); `RuntimeLimitsPage.test.tsx` (groups and order, a policy's rules in words,
units, switches, auto-hide, unknown code, error with Try again); `TeamCapsPage.test.tsx` (link,
URL, own cap, back to default, below-size note, problems with nothing sent, no project / not
found); `project-ref.test.ts`. Browser `e2e/admin/settings.spec.ts` (5, `platform-wide`): recheck
days with the password check and its audit entry; an info banner for visitors and members, a
member's dismissal holding on a second device, a visitor's after a reload at 360 px with no
sideways scroll; a warning without a close button; the runtime limits; a team-cap override and its
audit row. It removes the banner and puts recheck days back.

**Looked at in a browser** (desktop and 360 px, light and dark): the banner in both layouts (info
and warning), Runtime limits, Team caps with problems and the below-size note. Two fixes from it:
a policy's rules wrapped into each other at 360 px (now spaced), and a field's problem stayed after
it was corrected (now cleared on change).

**Found while testing (not changed, for a decision):** integration tests leave their last file's
rows in the shared test database, and the e2e seed replaces only the `e2e-*` accounts. After an
integration run, a leftover admin (`member2@example.com`) let `roles.spec`'s "can't remove your own
admin role" step succeed, and the e2e admin stepped down, so 14 admin specs failed. Deleting the two
leftover rows fixed it; the full run then passed. `layouts.spec`'s "bottom-tab labels fit at 360 px
(/projects)" failed once and passed three times in a row (flaky). When any phone or desktop test
fails, the `platform-wide` project doesn't run (CI's retry lets a flaky test pass first).

**Size:** production code about 840 lines added and 7 removed (new files 544 raw, 466 code lines by
cloc; modified files +295 / −7, of which `admin.json` +164). Estimate ~850–950 (D-584).

**Checks (Node 26.12.0, 2026-12-03):** lint (0 errors; the 10 existing web warnings), typecheck,
depcruise (558 modules, no violations; raw SQL ok), format:check, unit tests (shared 121, api 565,
web 573), API integration tests (104 files, 728 tests), full browser suite (195 passed, 41 skipped
by design; mobile, desktop and `platform-wide`; axe clean).

**Approved (aac, D-585),** with the texts and Claude's choices; committed on `slice/pp1.13-s05b`,
pushed, PR #109 against `slice/pp1.13-s05a`. P1.13 is complete in code; the next step is the
phase PR to `main`.

**Follow-up (D-586): the browser-test seed empties the test database first.** Sabona asked for the
fix of the leftover-rows problem above. `apps/api/test/e2e-seed.ts` now runs `truncateAll` (the
integration tests' helper, as the database owner) before it seeds, and clears the cached settings
(`cache:settings:v1:*`) with the sign-in counters and rate limits. Checked by planting a leftover
admin after an integration file: full browser suite 195 passed, 41 skipped; afterwards only the
`e2e-*` accounts were left. Lint, format and depcruise pass. Committed and pushed on
`slice/pp1.13-s05b` (PR #109).

**Phase PR (D-587).** `slice/pp1.13-pr`: one combined commit on `main` with the same tree as this
branch, as for P1.12; PR #110 to `main` carries the description and deploy notes. Writing them showed
that `docs/metrics.md` called pre-P1.13 activity rows dev-only; corrected (production has them, by
UTC day) and the missing activation history before the deploy stated.

