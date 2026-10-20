# Phase P2.1 — Feature flags: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §6 "P2.1 — Feature flags" (tasks T1–T4), with §2 (`requireFlag` in the coarse checks), §6 R2 intro ("every new R2 feature is behind a feature flag … starts off in production"), §14 traceability rows (ADM-03, SUP-06, LEG-02, LEG-07, C-4).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP2.1-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P2.1 scope summary

**Objective (from the plan, refined by your decisions):** admins switch features on or off at runtime without a release (ADM-03). The server enforces flags and the web hides or pauses flagged UI. Three flag categories:

- **Release flags** (R2 and later features): off in production until the feature passes its phase gate; global (`everyone`) or `targeted` to roles, users and pilot cohorts.
- **Kill switches** (existing R1 features): on by default everywhere; an admin can pause a feature in an emergency.
- **Locked flags** (`investor_intros`, `payments`): can't be enabled from the UI; unlocking needs a migration referencing a signed legal approval (C-4, LEG-02, LEG-07).

**Requirements covered:**

| ID | SRS text (short) | Covered by |
|---|---|---|
| ADM-03 | "Admins switch individual features on or off (feature flags) without a new release." | S01–S06 |
| C-4 / LEG-02 | Investment, payment-for-funding and securities features stay disabled until written legal advice and a licensed partner / ECMA authorization exist. | S01 (locked flags, unlock CI check), S03 (409), S06 (read-only display) |
| SUP-06 (R4), LEG-07 (P3.7) | Locked flags now; enabled only after legal readiness. | S01 |
| UI-01 (part) | Nav items appear when their features are released. | S05 (nav `flag` replaces `release`) |

**Your decisions for this phase (2026-10-18):**

- **Audience (release flags):** each flag has a **mode** `everyone` or `targeted`. Targeted audiences combine roles, individual users (found by email or name) and named **pilot cohorts** that admins manage. In targeted mode an **empty audience means nobody**. Changes to mode, audience or cohort membership are audited. Cohort names are unique; deleting a cohort used by any flag is blocked until it's removed from those flags.
- **Dependencies:** each key declares its parents in the code registry. A child is on for a user only if every parent is also on **for that same user** (audiences combine). The admin UI blocks enabling a child while a parent is off, and warns which children go dark when a parent is turned off. A registry test fails on circular or unknown dependencies. Turning off a parent records the affected children in the audit row.
- **Locked flags:** shown read-only with a lock icon, the reason (e.g. "LEG-02: needs written legal advice and ECMA authorization or a licensed partner") and a link to the readiness document; `PUT` → 409 `FLAG_LOCKED`, and every attempt is audited. An unlock migration must reference a signed legal approval document (path + date) in `docs/legal/`; a CI check fails if it doesn't. Unlocking only makes the flag available; it stays off until an admin turns it on (audited).
- **Environment defaults:** the migration seeds every release flag **off**. A seed script turns non-locked release flags on in development and staging; it **refuses to run when `APP_ENV=production`**. Locked flags are off everywhere. Tests set flags explicitly through a helper.
- **Rehearsing production config on staging:** staging never gets production credentials. A production admin **exports a flag-config JSON** (on/off, mode, roles, cohort names; **no user IDs**) from the admin API (audited); a staging command imports the file. Cohorts map by name; if a mapped staging cohort doesn't exist, the import creates it with a few synthetic test users and reports it.
- **Web refresh:** flags load with the session and refetch on window focus and every 60 s; any API response `404 FEATURE_DISABLED` triggers an immediate refetch. When a flag turns off, nav items disappear. An open flagged page shows "This feature is not available right now" with a link home, **except** when the page has a form with unsaved input: then the notice appears as a banner above the form, the form is disabled, and its text stays selectable so the user can copy it.
- **Reason and confirmation:** every change (on/off, mode, audience) needs a reason (10–500 characters) stored in the audit row. Turning a flag off for `everyone` shows a confirmation listing affected child flags.
- **Registry:** a typed code registry in `packages/shared` is the source of truth (key, category, description, parents, locked reason, owning phase). P2.1 seeds the plan's R2 keys, the two locked keys and six kill switches.
- **Kill switches:** separate category, **default on in all environments** (the off-by-default seeding doesn't apply): `signups`, `media_uploads`, `posting` (posts + comments), `connection_requests`, `link_previews`, `opportunity_submissions`. Global only (no mode, audience or parents). Turning one off needs a reason and shows as a warning on the admin home page until turned back on.
  - **API:** `503 FEATURE_PAUSED` with `Retry-After` from config (default 300 s); no staff bypass. Staff communicate during a pause through the announcement banner (P1.13). Moderation, reports, deletion, export and admin actions are never covered by kill switches.
  - **Scope — new actions only:** `signups` stops new email sign-ups and Google sign-up (P2.5); existing users still sign in, and accounts that already signed up can still complete email verification. `posting` stops new posts, comments and edits; deleting one's own content still works. `connection_requests` stops new requests; accepting or declining pending ones still works. `media_uploads` stops new upload URLs for all media; existing files are still served. `opportunity_submissions` stops new opportunity creation (curator create/publish in R1, and organization submissions once P2.8 ships — P2.8 checks both flags); editing, closing and hiding existing listings still work.
  - **UI:** the composer, upload buttons, connect buttons, sign-up form and "New opportunity" button stay visible but disabled with a short "Paused for now" note.
  - **`link_previews`:** covers the Vercel edge preview tags for shared public profile and project URLs (P1.3, P1.6). When off, the edge serves the generic AyoungVest preview for every URL with no database lookups. The edge caches the flag for at most 60 s; if a read fails it keeps the last known value, and keeps previews on only if it has never read the flag.

**Out of scope:** the R2 features themselves (each phase adds `requireFlag` to its routes, per the plan's DoD); percentage rollouts; realtime push of flag changes; the AI eval gate rule itself (P3.13 plugs into the enable-guard hook provided here); R3/R4 keys (added by their phases).

**Phase dependants:** every R2+ phase (`requireFlag` on all new routes; `FlagGate`/nav `flag` in the web); P2.5 (`google_sign_in`, and Google sign-up honours `signups`); P2.8 (`org_opportunity_submissions` + `opportunity_submissions`); P2.11 (`lang_am`); P2.12 (T5 enables the R2 flags for pilot users — cohorts); P3.7 (`payments` readiness doc); P3.13 (eval gate via the enable guard); P4.4 (`investor_intros` unlock).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Data and registry first; evaluation, cache and enforcement next; admin API; kill-switch enforcement end to end; web runtime; admin UI. TDD: registry tests (cycles, unknown parents, registry ↔ DB parity), evaluation table tests (mode × audience × parents × category), cache propagation test `[ADM-03]` within 15 s, `[SEC-01]` (member, moderator, curator, admin).

**LOC methodology:** production TypeScript/TSX, SQL-free Prisma schema lines, CI scripts and config count; tests, fixtures, generated migration SQL and docs excluded. Estimates are labelled "(estimate)".

**Assumptions about earlier phases:** P1.2 provides `AuditService.record`, admin section registry, `RequireRole`; P1.1 provides `requireRecentAuth` (reauth); P1.13 provides the settings area, the announcement banner and the admin home page; P1.12 provides the DMMF coverage test (every new personal-data field classified) and account deletion; P1.14 provides staging (synthetic data only) and the authz matrix that every new route must join.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP2.1-S01 | Flag registry, data model, seeding and legal lock guard | R1 | ~360 | Shared registry, `feature_flags` + cohort/target tables, migration seed, dev/staging seed (refuses production), unlock-migration CI check. |
| PP2.1-S02 | Flag evaluation, cache and enforcement middleware | S01 | ~420 | `FlagService` (mode, audience, parents, categories, enable guard), 15 s cache + pub/sub, `requireFlag` (404), `requireKillSwitch` (503), `GET /flags`. |
| PP2.1-S03 | Admin flags and cohorts API, export/import | S02, P1.2, P1.1 | ~460 | List/update with reauth, reason, audit, 409 locked, dependency rules; cohorts CRUD + members; config export (audited) and staging import command; paused-switch summary for admin home. |
| PP2.1-S04 | Kill switches applied to R1 features | S02 | ~380 | Server enforcement on six switches, edge `link_previews`, web "Paused for now" disabled states, `FEATURE_PAUSED` handling. |
| PP2.1-S05 | Web flag runtime and gating | S02 | ~340 | `useFlag`, `FlagGate`, refetch rules, unavailable page / form-banner behavior, nav `flag`. |
| PP2.1-S06 | Admin flags and cohorts UI | S03, S05 | ~460 | Flags page by category, toggle with reason + confirm, mode/audience editor, locked display, cohorts page, export, admin home warning. |

---

## 4. Shared definitions

**Registry entry (`packages/shared/src/flags/registry.ts`):**

```ts
type FlagCategory = 'release' | 'kill_switch' | 'locked';
interface FlagDefinition {
  key: FlagKey;                 // union of all keys, type-checked
  category: FlagCategory;
  descriptionKey: string;       // i18n key (admin namespace)
  parents?: FlagKey[];          // release flags only
  lockedReason?: string;        // locked only, e.g. 'LEG-02'
  readinessDoc?: string;        // locked only, e.g. 'docs/legal/payments-readiness.md'
  phase: string;                // owning phase, e.g. 'P2.3'
}
```

**P2.1 keys:**

| Category | Keys | Parents |
|---|---|---|
| release | `messaging`, `message_attachments`, `scam_warnings`, `google_sign_in`, `highlights`, `sharing`, `project_versions`, `opportunity_alerts`, `opportunity_personalization`, `organizations`, `org_opportunity_submissions`, `sponsored_labels`, `mentors`, `resources`, `email_notifications`, `push_notifications`, `lang_am` | `message_attachments` → `messaging`; `opportunity_personalization` → `opportunity_alerts`; `org_opportunity_submissions` → `organizations`; `sponsored_labels` → `organizations` |
| kill_switch | `signups`, `media_uploads`, `posting`, `connection_requests`, `link_previews`, `opportunity_submissions` | none |
| locked | `investor_intros` (LEG-02, C-4, SUP-06), `payments` (LEG-02, LEG-07) | none |

**Evaluation rule (per actor):**

```
isOn(key, actor):
  def = registry[key]; row = store[key]
  if def.category == 'locked' and row.locked: return false
  if not row.enabled: return false
  if def.category == 'kill_switch': return true            // global
  if row.mode == 'targeted' and not matches(actor, row.audience): return false   // empty → nobody; anonymous never matches
  return all(isOn(p, actor) for p in def.parents)
matches = actor.roles ∩ audience.roles ≠ ∅  or  actor.id ∈ audience.users  or  actor ∈ any audience.cohorts
```

**Error codes:** `404 FEATURE_DISABLED` (release flag off for this actor); `503 FEATURE_PAUSED` + `Retry-After` (kill switch off); `409 FLAG_LOCKED`; `409 FLAG_PARENT_OFF` (enabling a child while a parent is off for `everyone`, see A-3); `409 COHORT_IN_USE`; `409 COHORT_NAME_TAKEN`; `422 VALIDATION_FAILED` (reason length, unknown roles/users/cohorts).

**Audit actions:** `flag.update` (key, before/after of enabled/mode/audience — user IDs only, reason, `affectedChildren`), `flag.locked_attempt`, `flag.export`, `flag.import`, `flag_cohort.create`, `flag_cohort.rename`, `flag_cohort.delete`, `flag_cohort.member_add`, `flag_cohort.member_remove`.

---

## 5. Detailed slice specifications

### PP2.1-S01 — Flag registry, data model, seeding and legal lock guard

**1. Identity**
- **Feature:** the typed flag registry shared by API and web; tables for flags, targeted users and cohorts; a migration that seeds every registry key with its category default; a development/staging seed that turns release flags on (and refuses production); a registry ↔ database parity test; a CI check that unlock migrations reference a signed legal approval.
- **Value:** the foundation of ADM-03; C-4/LEG-02 enforced at the deployment level.

**2. Traceability**
- **SRS:** ADM-03, C-4, LEG-02, LEG-07 (lock mechanism), SUP-06 (lock now).
- **Plan tasks:** T1 (migration and seed of the keys).
- **Inherited acceptance:** "Locked flags … unlocking is via a migration only." "Every new R2 feature … starts off in production."

**3. Scope**
- **Included:**
  - `packages/shared/src/flags/registry.ts` (§4 definitions, `FlagKey` union, `FLAG_REGISTRY`, helpers `parentsOf`, `childrenOf`, `isKillSwitch`).
  - Prisma models (migration `p2_1_flags`):
    - `feature_flags`: `key` PK, `enabled` bool, `mode` enum `{ everyone, targeted }` default `everyone`, `audience_roles` Json default `[]`, `locked` bool, `updated_by?`, `updated_at`. (The plan's single `audience` Json is split: roles stay Json; users and cohorts become relations so account deletion cascades — A-1.)
    - `feature_flag_users`: (`flag_key`, `user_id`) PK, FK `user_id` → `users` **on delete cascade**.
    - `flag_cohorts`: `id`, `name` unique (case-insensitive), `description?`, `created_by`, `created_at`.
    - `flag_cohort_members`: (`cohort_id`, `user_id`) PK, FK cascade on both.
    - `feature_flag_cohorts`: (`flag_key`, `cohort_id`) PK, FK `cohort_id` **restrict** (enforces "delete blocked while in use" at the DB level too).
  - Migration seed: release → `enabled=false`; kill switches → `enabled=true`; locked → `enabled=false, locked=true`.
  - P1.12 data classification: `feature_flag_users`, `flag_cohort_members` classified (personal: user link; purpose: feature pilots; deleted with the account; not exported — A-2).
  - `scripts/flags-seed-dev.ts` (`pnpm flags:seed-dev`): sets non-locked release flags `enabled=true, mode=everyone`; exits non-zero with a clear message when `APP_ENV=production`; idempotent.
  - `tools/ci/check-flag-unlocks.mjs` + CI step: scans migration SQL for statements setting `locked` to false on `feature_flags`; each such migration must contain `-- legal-approval: docs/legal/<file> (YYYY-MM-DD)`, the file must exist in the repo, and the date must be valid and not in the future; otherwise fails.
  - Registry tests: unique keys; parents exist and are release flags; no cycles; kill switches and locked flags have no parents; locked entries have `lockedReason` and `readinessDoc`.
  - Parity test: every registry key has a row after migrations; no DB row lacks a registry entry (catches a phase that adds a key without a migration).
- **Excluded:** evaluation and cache (S02); admin API (S03).
- **Behavior after:** flags exist with correct defaults in every environment; locked flags can't be unlocked by a migration without a legal reference.
- **Edge cases:** running the dev seed twice is a no-op; a registry key removed later must be removed by a migration (parity test fails otherwise); cohort name uniqueness ignores case.

**4. File plan**

| File | Change type | Purpose | Requirement source |
|---|---|---|---|
| `packages/shared/src/flags/registry.ts`, `index.ts` | New | Registry, types, helpers | Your registry decision |
| `apps/api/prisma/schema.prisma` + migration `p2_1_flags` | Modified/new | Tables and seed | T1, A-1 |
| `apps/api/src/modules/privacy/data-classification.ts` | Modified | Classify new personal links | P1.12 DMMF rule |
| `scripts/flags-seed-dev.ts`, `package.json` script | New | Dev/staging defaults | Your defaults decision |
| `tools/ci/check-flag-unlocks.mjs`, `.github/workflows/ci.yml` | New/modified | Legal unlock guard | Your locked decision |

**5. LOC budget (estimate)**

| File | Estimated production LOC |
|---|---|
| Registry + helpers | 130 |
| Prisma models + seed SQL generation helper | 90 |
| Data classification entries | 20 |
| Dev seed script | 50 |
| Unlock CI check + CI step | 70 |
| **Total** | **~360** |

**6. Implementation steps:** registry tests (cycles, unknowns) → registry → schema + migration with seed → parity test → classification → dev seed with production refusal test → unlock CI check with fixtures (good/bad migration).

**7. Testing plan:** registry unit tests; parity integration test; seed refuses `APP_ENV=production` (exit code, no writes); dev seed leaves locked flags off and kill switches on; CI check fails on a fixture unlock migration without a reference, with a missing file, or with a future date, and passes with a valid one; P1.12 DMMF coverage test passes; deleting a user removes their `feature_flag_users` and `flag_cohort_members` rows.

**8. Acceptance criteria:** all 25 keys seeded with category defaults; registry rules enforced by tests; the dev seed can't touch production; unlock migrations without a signed legal reference fail CI.

**9. Dependencies and integration:** prerequisites P1.12 (classification), M0.1 (CI). Provides the registry, tables and seed to S02–S06 and all later phases. **Unresolved:** A-1, A-2.

**10. DoD:** global DoD + acceptance criteria; actual LOC recorded.

---

### PP2.1-S02 — Flag evaluation, cache and enforcement middleware

**1. Identity**
- **Feature:** a `FlagService` that evaluates every flag for an actor (mode, audience, parents, categories) from a snapshot cached in memory for at most 15 s and invalidated across instances via Redis pub/sub; `requireFlag(key)` (404 `FEATURE_DISABLED`) and `requireKillSwitch(key)` (503 `FEATURE_PAUSED` + `Retry-After`); the public `GET /flags`; an enable-guard hook for later gates.
- **Value:** ADM-03 "without a new release" — changes take effect within 15 s; one enforcement path for every R2 route.

**2. Traceability**
- **SRS:** ADM-03.
- **Plan tasks:** T2 (service, cache, middleware, audience evaluation); API `GET /flags`.
- **Inherited acceptance:** "[ADM-03] toggling takes effect within 15 s without a restart"; "a disabled flag returns 404 on its routes."

**3. Scope**
- **Included:**
  - `modules/flags/domain/flag.ts` (entity, evaluation rule §4, pure and table-tested).
  - `modules/flags/application/flag.service.ts`: `snapshot()` loads all rows + targets + cohort memberships needed for evaluation (cohort membership resolved per actor via a cached set lookup, A-4); `isOn(key, actor)`; `evaluateAll(actor)` → `Record<FlagKey, boolean>`; `assertEnabled`; `EnableGuard` port (`canEnable(key) → ok | { reason }`, default allow; P3.13 registers the eval-gate guard).
  - Cache: per-instance memory snapshot with 15 s TTL and a version key in Redis; on write (S03) publish `flags:changed` → all instances drop their snapshot; if Redis is unavailable, TTL expiry still bounds staleness to 15 s.
  - `shared/http/middleware/require-flag.ts`: `requireFlag(key)` → 404 `FEATURE_DISABLED` (problem+json, P1.1 error format); `requireKillSwitch(key)` → 503 `FEATURE_PAUSED` with `Retry-After: <FLAGS_PAUSE_RETRY_AFTER_SECONDS>` (config, default 300).
  - `GET /flags` (public): evaluates for the current actor (anonymous if no session); `Cache-Control: private, no-store`; kill switches included; locked flags included as `false`.
  - Session payload (P1.1 `GET /auth/session`) includes `flags` so the web loads them with the session.
  - Test helper `setFlag(key, state)` for integration/E2E tests (test-only module, not exported in production builds).
  - Authz matrix (P1.14) entry for `GET /flags`.
- **Excluded:** admin writes (S03); applying kill switches to routes (S04).
- **Behavior after:** routes can be gated; clients read their flags.
- **Edge cases:** anonymous actor never matches a targeted audience; suspended users (P1.11) have no session, so evaluate as anonymous; a child whose parent is targeted is on only for the parent's audience; unknown key at runtime is impossible (type-checked) but the service throws in development and returns false in production.

**4. File plan**

| File | Change type | Purpose | Requirement source |
|---|---|---|---|
| `apps/api/src/modules/flags/domain/flag.ts` | New | Evaluation rule | T2 |
| `apps/api/src/modules/flags/application/flag.service.ts`, `enable-guard.ts` | New | Service, guard port | T2, P3.13 hook |
| `apps/api/src/modules/flags/infrastructure/prisma-flag.repository.ts`, `flag-cache.redis.ts` | New | Persistence, cache, pub/sub | Plan file table |
| `apps/api/src/modules/flags/http/flags.routes.ts`, `index.ts` | New | `GET /flags`, registration | Plan API |
| `apps/api/src/shared/http/middleware/require-flag.ts` | New | Both middlewares | Plan file table, your kill-switch decision |
| `apps/api/src/modules/auth/http/session.routes.ts`, config schema | Modified | Flags in session; `FLAGS_PAUSE_RETRY_AFTER_SECONDS` | Your web refresh decision |

**5. LOC budget (estimate)**

| File | Estimated production LOC |
|---|---|
| Domain evaluation | 70 |
| Service + enable guard | 110 |
| Repository + Redis cache/pub-sub | 110 |
| Routes + module registration | 45 |
| Middlewares | 50 |
| Session + config changes | 35 |
| **Total** | **~420** |

**6. Implementation steps:** evaluation table tests → domain → repository → cache with pub/sub (integration with Redis) → service → middlewares → `GET /flags` + session → authz entry.

**7. Testing plan:** evaluation table (category × enabled × mode × roles/users/cohorts × parents, anonymous, empty targeted audience = nobody, parent targeted to a different audience → child off); `[ADM-03]` two API instances: toggle on one, the other reflects it within 15 s (and immediately with pub/sub); Redis down → still within 15 s; `requireFlag` → 404 with code; `requireKillSwitch` → 503 with `Retry-After` from config; `GET /flags` per actor; session includes flags; enable guard default allows.

**8. Acceptance criteria:** flags evaluate exactly per §4; changes propagate within 15 s; disabled release routes return 404 `FEATURE_DISABLED`; paused routes return 503 `FEATURE_PAUSED`.

**9. Dependencies and integration:** prerequisites S01, P1.1 (session, errors), M0.2 (Redis). Provides `FlagService`, middlewares, `GET /flags`, `EnableGuard` to S03–S06, all R2+ phases, P3.13. **Unresolved:** A-4.

**10. DoD:** global DoD + acceptance criteria; actual LOC recorded.

---

### PP2.1-S03 — Admin flags and cohorts API, export/import

**1. Identity**
- **Feature:** admins list and change flags (on/off, mode, audience) with re-authentication, a required reason and an audit row; locked flags refuse changes; dependency rules apply; admins manage pilot cohorts and their members; production config can be exported (audited) and imported on staging; the admin home gets a summary of paused kill switches.
- **Value:** ADM-03 for admins; your audience, dependency, reason, locked and staging-rehearsal decisions.

**2. Traceability**
- **SRS:** ADM-03, LEG-02, C-4, SEC-01.
- **Plan tasks:** T3 (admin API, audited).
- **Inherited acceptance:** "locked flag → 409; audit row written; a non-admin → 403."

**3. Scope**
- **Included (all admin-only + CSRF; writes need `requireRecentAuth`):**
  - `GET /admin/flags` → registry metadata + state per key: category, enabled, mode, roles, users (id, display name, email for admins), cohorts, parents, children, locked, lockedReason, readinessDoc, updatedBy/At.
  - `PUT /admin/flags/:key` `{ enabled?, mode?, audience?: { roles, userIds, cohortIds }, reason }`:
    - reason 10–500 chars (422 otherwise);
    - locked → 409 `FLAG_LOCKED`, audited `flag.locked_attempt` (in its own transaction so the 409 doesn't roll it back);
    - kill switches accept only `enabled` (mode/audience → 422);
    - enabling a release child while any parent is off (`enabled=false`) → 409 `FLAG_PARENT_OFF` listing the parents (A-3);
    - `EnableGuard.canEnable` must pass when turning on (409 `FLAG_GUARD_FAILED` with the guard reason);
    - roles must be known roles; userIds must be active users; cohortIds must exist (422);
    - audit `flag.update` with before/after, reason and, when turning a parent off or narrowing its audience, `affectedChildren` (children currently on);
    - publishes `flags:changed`.
  - `GET /admin/flags/preview-off/:key` → children that would go dark (for the confirmation dialog).
  - Cohorts: `GET /admin/flag-cohorts`, `POST` `{ name, description? }` (409 `COHORT_NAME_TAKEN`), `PATCH /:id` (rename), `DELETE /:id` (409 `COHORT_IN_USE` listing flags), `GET /:id/members?cursor=`, `POST /:id/members` `{ userIds }`, `DELETE /:id/members/:userId`; all audited with a reason on deletes and membership changes (A-5); publishes `flags:changed`.
  - User lookup for audiences reuses P1.2 `GET /admin/users?q=` (email or name).
  - `GET /admin/flags/export` → JSON `{ exportedAt, environment, flags: [{ key, enabled, mode, roles, cohortNames }] }` (no user IDs); audited `flag.export`.
  - `pnpm flags:import --file <path>` (staging/dev command): refuses `APP_ENV=production`; validates keys against the registry (unknown → reported, skipped); sets enabled/mode/roles; maps cohorts by name; creates missing cohorts with 3 synthetic test users from the staging seed (A-6) and reports them; locked flags never imported as enabled; audited `flag.import` with the system actor.
  - `GET /admin/flags/paused` → kill switches currently off with who/when/reason (for the admin home warning).
  - Authz matrix entries for all routes.
- **Excluded:** UI (S06).
- **Behavior after:** admins manage flags and cohorts safely; staging can rehearse production config without production data.
- **Edge cases:** switching mode `targeted → everyone` keeps the stored audience (unused) so switching back restores it; removing the last audience entry in targeted mode is allowed (nobody) with the UI warning in S06; concurrent edits → last write wins, both audited (A-7); a user deleted after being targeted disappears via cascade.

**4. File plan**

| File | Change type | Purpose | Requirement source |
|---|---|---|---|
| `apps/api/src/modules/flags/application/flag-admin.service.ts`, `cohort.service.ts`, `flag-config.ts` | New | Admin rules, cohorts, export/import format | T3 + your decisions |
| `apps/api/src/modules/flags/infrastructure/prisma-cohort.repository.ts` | New | Cohort persistence | Your audience decision |
| `apps/api/src/modules/flags/http/admin-flags.routes.ts`, `admin-cohorts.routes.ts`, schemas | New | Routes and validation | Plan API |
| `scripts/flags-import.ts` | New | Staging import | Your staging decision |
| `apps/api/test/authz-matrix.ts` | Modified (test) | New routes | P1.14 contract |

**5. LOC budget (estimate)**

| File | Estimated production LOC |
|---|---|
| Flag admin service (validation, locked, parents, guard, audit, children) | 140 |
| Cohort service + repository | 100 |
| Routes + Zod schemas | 110 |
| Export format + import script | 80 |
| Paused summary | 30 |
| **Total** | **~460** |

**6. Implementation steps:** service tests (locked, parent, guard, reason, audit content) → admin service → routes → cohort tests (unique, in-use, membership audit) → cohort service → export/import with fixtures → paused summary → authz entries.

**7. Testing plan:** locked → 409 + `flag.locked_attempt` audit row; non-admin → 403; no reauth → 401 `REAUTH_REQUIRED`; reason too short → 422; enabling a child with parent off → 409; turning a parent off records `affectedChildren`; mode/audience changes audited with before/after; kill switch rejects mode/audience; cohort name taken (case-insensitive) → 409; deleting an in-use cohort → 409 listing flags; membership add/remove audited; export contains no user IDs (schema test) and is audited; import refuses production, maps cohorts, creates missing ones with synthetic users, never enables locked flags; changes propagate (pub/sub) — reuses S02 timing test.

**8. Acceptance criteria:** every flag and cohort change requires admin + reauth + reason and is audited; locked and dependency rules hold; export/import rehearses production config on staging with no user IDs.

**9. Dependencies and integration:** prerequisites S02, P1.2 (audit, admin users lookup, `RequireRole`), P1.1 (reauth), P1.14 (staging seed users). Provides admin API to S06; export/import to the R2 release process; paused summary to S06. **Unresolved:** A-3, A-5, A-6, A-7.

**10. DoD:** global DoD + acceptance criteria; actual LOC recorded.

---

### PP2.1-S04 — Kill switches applied to R1 features

**1. Identity**
- **Feature:** the six kill switches pause their R1 features end to end: server routes return 503 `FEATURE_PAUSED`; the Vercel edge serves generic previews when `link_previews` is off; the web shows the affected controls disabled with a "Paused for now" note and handles `FEATURE_PAUSED` responses.
- **Value:** your kill-switch decision; operational safety for the pilot.

**2. Traceability**
- **SRS:** ADM-03; SEC-04/PRIV (pausing uploads or posting during an incident — supports the P1.14 breach runbook).
- **Plan tasks:** T2 (middleware use), T4 (web) — extended by your kill-switch decision.

**3. Scope**
- **Included:**
  - **Server (`requireKillSwitch`):**
    - `signups`: `POST /auth/signup` (and Google sign-up in P2.5). Not on sign-in, verification, verification resend, password reset.
    - `posting`: `POST /posts`, `PATCH /posts/:id`, `POST /posts/:id/comments`, `PATCH /comments/:id`, project update create/edit (P1.6 updates, A-8). Not on deletes.
    - `connection_requests`: `POST /connections` (new request). Not on accept/decline/withdraw/remove.
    - `media_uploads`: every upload-URL issuing route (avatar, cover, project media, post images, evidence documents). Not on reads or deletes.
    - `opportunity_submissions`: curator `POST /opportunities` and publish of a draft. Not on edit/close/hide. (P2.8 adds the check to organization submissions.)
  - **Edge (`link_previews`):** the Vercel middleware reads `GET /flags` (anonymous) with an in-memory cache ≤ 60 s; on read failure it keeps the last known value; with no prior value it keeps previews on; when off it returns the generic preview path without calling the preview API.
  - **Web:** `usePaused(key)` helper (from S05's flag store); disabled states with a "Paused for now" note on the sign-up form, post/comment composers and edit buttons, upload buttons (all media pickers), Connect buttons, "New opportunity" / "Publish" buttons; an API error handler mapping `FEATURE_PAUSED` → toast "Temporarily unavailable — please try again later" + flag refetch; strings in `en` (and `am` placeholders via P2.11).
  - Authz/behaviour tests listing exactly which routes each switch covers (a route-to-switch table test fails if a covered route lacks the middleware).
- **Excluded:** admin UI (S06); P2.5 and P2.8 wiring (their phases, recorded in §8).
- **Behavior after:** an admin can pause any of the six features within 15 s (60 s for previews) without a release.
- **Edge cases:** a verification link opened while `signups` is off still verifies; a half-finished upload whose URL was issued before the pause may complete (the URL is already signed; finalize still allowed — A-9); a draft opportunity can still be edited while paused.

**4. File plan**

| File | Change type | Purpose | Requirement source |
|---|---|---|---|
| R1 route files (auth, content, connections, media, projects, opportunities) | Modified | Add `requireKillSwitch` | Your scope decision |
| `apps/web/middleware.ts` (Vercel edge) | Modified | `link_previews` read and cache | Your preview decision |
| `apps/web/src/shared/flags/usePaused.ts`, `PausedNote.tsx` | New | Disabled-state helper | Your UI decision |
| Feature components (sign-up, composers, uploaders, connect, opportunity actions) | Modified | Disabled states | Your UI decision |
| `apps/web/src/shared/api/error-handler.ts`, strings | Modified | `FEATURE_PAUSED` handling | Your API decision |

**5. LOC budget (estimate)**

| File | Estimated production LOC |
|---|---|
| Server route changes (≈ 15 routes) | 60 |
| Edge flag read + cache + fallback | 70 |
| `usePaused` + `PausedNote` | 50 |
| Feature component disabled states (≈ 8 components) | 150 |
| Error handler + strings | 50 |
| **Total** | **~380** |

**6. Implementation steps:** route-to-switch table test → server middleware on routes → edge read/cache with fallback tests → web helper → components → error handler → E2E.

**7. Testing plan:** per switch: covered routes → 503 with `Retry-After`; uncovered actions (delete, accept, sign-in, verify, edit opportunity) still work; edge: off → generic preview, read failure keeps last value, never-read → on, cache ≤ 60 s; web component tests show disabled control + note; E2E: admin (via helper) pauses `posting` → composer disabled with note, deleting own post works; pause `signups` → sign-up disabled, existing unverified account verifies.

**8. Acceptance criteria:** each switch pauses exactly the decided new actions, nothing else; UI shows "Paused for now"; previews fall back to generic within 60 s.

**9. Dependencies and integration:** prerequisites S02, S05 (flag store — S04 can start server/edge work after S02, web part after S05), R1 feature phases. **Unresolved:** A-8, A-9.

**10. DoD:** global DoD + acceptance criteria; actual LOC recorded.

---

### PP2.1-S05 — Web flag runtime and gating

**1. Identity**
- **Feature:** the web loads flags with the session, refetches on focus, every 60 s and on any `FEATURE_DISABLED` response; `useFlag(key)` and `FlagGate` hide or replace flagged UI; flagged routes show a "not available right now" page, or a banner above a disabled-but-copyable form when the user has unsaved input; nav items use a `flag` instead of the R1 `release` gating.
- **Value:** "the web hides flagged UI" (plan objective); your web refresh decision; UI-01 (released items appear).

**2. Traceability**
- **SRS:** ADM-03, UI-01.
- **Plan tasks:** T4 (web hook and gate).
- **Inherited:** M0.3 A-15 (`CURRENT_RELEASE` replaced by flags), M0.3 `nav-items.ts` contract.

**3. Scope**
- **Included:**
  - `shared/flags/flags-store.ts`: TanStack Query key `['flags']`, initial data from the session, `refetchOnWindowFocus: true`, `refetchInterval: 60_000`; invalidated by the API client on `404 FEATURE_DISABLED` and `503 FEATURE_PAUSED`.
  - `useFlag(key: FlagKey): boolean` (type-checked against the shared registry); `FlagGate` (`flag`, `fallback?`).
  - `FlagRoute` wrapper for router entries: when the flag is off → `FeatureUnavailablePage` ("This feature is not available right now" + link home), unless the page registered unsaved input via `useUnsavedInput()` (a small hook flagged forms call with their dirty state, built on React Hook Form `formState.isDirty`) → `FeatureUnavailableBanner` above the content and the form rendered inside a disabled `fieldset` with `readOnly` inputs so text stays selectable and copyable.
  - `nav-items.ts`: `NavItem.flag?: FlagKey` replaces `release`; `visibleNavItems(placement, flags)`; `CURRENT_RELEASE` removed; R2 items mapped (Messages → `messaging`, Mentors → `mentors`); R3 items keep a placeholder flag declared by their phases (hidden until then — A-10).
  - Strings and a11y: the banner uses `role="status"`; the unavailable page has a heading and focus management.
- **Excluded:** paused (kill-switch) disabled states (S04 uses the same store); admin UI (S06).
- **Behavior after:** flagged UI appears and disappears within about 60 s of an admin change (immediately on focus or on a blocked API call).
- **Edge cases:** offline (M0.3 offline notice) → keep last flags; session expiry → anonymous flags; a flag turning **on** while a page shows the unavailable notice → the page renders normally on refetch.

**4. File plan**

| File | Change type | Purpose | Requirement source |
|---|---|---|---|
| `apps/web/src/shared/flags/{flags-store.ts, useFlag.ts, FlagGate.tsx}` | New | Runtime | Plan file table |
| `apps/web/src/shared/flags/{FlagRoute.tsx, FeatureUnavailablePage.tsx, FeatureUnavailableBanner.tsx, useUnsavedInput.ts}` | New | Off behavior | Your web refresh decision |
| `apps/web/src/app/nav/nav-items.ts`, nav components | Modified | `flag` gating | Plan file table, M0.3 A-15 |
| `apps/web/src/shared/api/client.ts`, router, strings | Modified | Invalidation, wiring | Your decision |

**5. LOC budget (estimate)**

| File | Estimated production LOC |
|---|---|
| Flags store + hook + gate | 80 |
| `FlagRoute` + unavailable page + banner | 120 |
| `useUnsavedInput` | 40 |
| Nav changes | 50 |
| API client invalidation, strings | 50 |
| **Total** | **~340** |

**6. Implementation steps:** component tests → store → hook/gate → `FlagRoute` with both modes → unsaved-input hook → nav migration (update M0.3 nav tests) → client invalidation → E2E.

**7. Testing plan:** unit: `useFlag` from session data; refetch on focus and interval (fake timers); invalidation on 404/503 codes; `FlagRoute` shows page vs banner depending on dirty state; disabled form keeps text selectable (inputs `readOnly`, not removed); nav hides items for off flags. E2E: flag toggled off via helper while a user is on a flagged page with a half-filled form → banner, form disabled, text copyable; without input → full notice; nav item disappears after refetch; axe passes.

**8. Acceptance criteria:** flagged UI follows the server within the decided refresh rules; unsaved input is never removed from view.

**9. Dependencies and integration:** prerequisites S02, M0.3 (nav, layouts). Provides `useFlag`, `FlagGate`, `FlagRoute`, `useUnsavedInput` to S04, S06 and all R2+ UI phases. **Unresolved:** A-10.

**10. DoD:** global DoD + acceptance criteria; actual LOC recorded.

---

### PP2.1-S06 — Admin flags and cohorts UI

**1. Identity**
- **Feature:** an admin "Feature flags" section (within the P1.13 settings area) listing flags by category; toggles with re-authentication, a reason and a confirmation that lists affected children; a mode and audience editor (roles, user search, cohorts); locked flags shown read-only with reason and readiness link; a cohorts page; an export button; a warning on the admin home while any kill switch is off.
- **Value:** ADM-03 for admins; P1.13 boundary ("feature flags added as a settings sub-area using the same audit and re-authentication rules").

**2. Traceability**
- **SRS:** ADM-03, LEG-02, C-4.
- **Plan tasks:** T4 (admin page).
- **Inherited:** P1.13 §8 boundary; P1.2 admin section registry.

**3. Scope**
- **Included:**
  - `FlagsPage`: three groups (Release, Kill switches, Locked); each row shows description, owning phase, state, mode, audience summary ("Everyone" / "3 roles, 2 cohorts, 5 users" / "Targeted — nobody" warning), parents/children, last change.
  - Toggle → `ChangeFlagDialog`: reason field (10–500), reauth via the P1.1 reauth dialog; turning a parent off (or a flag off for everyone) shows the affected children from `preview-off`; enabling a child with a parent off is disabled with "Turn on <parent> first".
  - `AudienceEditor`: mode radio; roles multi-select; user search (P1.2 admin users lookup) with chips; cohort multi-select; warning when targeted and empty ("This flag is on for nobody").
  - Locked rows: lock icon, reason text, link to the readiness doc (opens the repo path via configured docs base URL — A-11), toggle disabled with tooltip.
  - Kill-switch rows: toggle + reason; when off, shows "Paused since <time> by <admin>: <reason>" and a hint to post an announcement banner (link to P1.13 banner editor).
  - `CohortsPage`: list, create, rename, delete (blocked with the list of flags using it), members list with add (user search) and remove; reasons where required.
  - Export button → downloads the config JSON (audited by the API).
  - Admin home (`AdminHomePage`, P1.13): warning card listing paused kill switches (from `GET /admin/flags/paused`) until all are back on.
  - Admin section registry entries; strings.
- **Excluded:** import (a command-line tool on staging, S03).
- **Behavior after:** admins manage all flags and cohorts in the UI under the decided rules.
- **Edge cases:** API 409 `FLAG_PARENT_OFF`/`FLAG_GUARD_FAILED` shown inline with the reason; concurrent change → list refetches after save; long cohort lists paginated.

**4. File plan**

| File | Change type | Purpose | Requirement source |
|---|---|---|---|
| `apps/web/src/features/admin/flags/pages/FlagsPage.tsx`, `CohortsPage.tsx` | New | Pages | Plan file table, your decisions |
| `apps/web/src/features/admin/flags/components/{FlagRow.tsx, ChangeFlagDialog.tsx, AudienceEditor.tsx, CohortMembers.tsx}` | New | Components | Your decisions |
| `apps/web/src/features/admin/flags/api.ts` | New | Hooks | — |
| `apps/web/src/features/admin/home/AdminHomePage.tsx` | Modified | Paused warning card | Your kill-switch decision |
| `apps/web/src/features/admin/sections.ts`, router, strings | Modified | Wiring | P1.2 contract |

**5. LOC budget (estimate)**

| File | Estimated production LOC |
|---|---|
| `FlagsPage` + `FlagRow` | 110 |
| `ChangeFlagDialog` | 80 |
| `AudienceEditor` | 90 |
| `CohortsPage` + `CohortMembers` | 100 |
| API hooks, export download | 40 |
| Admin home warning + wiring + strings | 40 |
| **Total** | **~460** |

**6. Implementation steps:** component tests → API hooks → flags page and rows → change dialog → audience editor → cohorts → export → admin home card → E2E.

**7. Testing plan:** component tests for each dialog rule (reason length, child blocked, children listed, locked disabled, empty targeted warning); E2E: admin creates cohort "pilot-wave-1", adds a member, targets `messaging` to it with a reason + reauth → the member sees the Messages nav item within 60 s and a non-member doesn't; turning `messaging` off lists `message_attachments` as affected; locked `payments` shows reason and disabled toggle; pausing `posting` shows the admin home warning until resumed; deleting an in-use cohort is blocked; export downloads JSON without user IDs; axe passes.

**8. Acceptance criteria:** all flag and cohort operations available in the UI with reason, reauth and confirmations as decided; locked flags can't be changed; paused kill switches are visible on the admin home.

**9. Dependencies and integration:** prerequisites S03, S05, P1.13 (settings area, admin home, banner editor), P1.2 (sections, user lookup), P1.1 (reauth dialog). **Unresolved:** A-11.

**10. DoD:** global DoD + acceptance criteria; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
R1 ──▶ S01 ──▶ S02 ──┬──▶ S03 ──┐
                     ├──▶ S05 ──┼──▶ S06
                     └──▶ S04 (server/edge after S02; web after S05)
```

**Order:** S01 → S02 → S03, S05 and S04-server in parallel → S04-web → S06.
**Critical path:** S01 → S02 → S03 → S06.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| ADM-03 | S01–S06 | `flags.test.ts` (propagation ≤ 15 s, 404, 409, audit, 403), E2E |
| C-4, LEG-02 | S01 (lock + CI check), S03 (409 + audit), S06 | `flags.test.ts` (locked), `check-flag-unlocks` fixtures |
| LEG-07, SUP-06 | S01 (locked `payments`, `investor_intros`) | locked tests |
| UI-01 (part) | S05 | nav tests |
| SEC-01 | S02, S03 (authz entries) | authz matrix |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S02 (+ S04 kill-switch use) |
| T3 | S03 |
| T4 | S05, S06 (+ S04 paused states) |

| Plan test | Slice |
|---|---|
| Toggling takes effect within 15 s | S02 |
| Disabled flag → 404 on its routes | S02 |
| Locked flag → 409 | S03 |
| Audit row written | S03 |
| Non-admin → 403 | S03 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `FLAG_REGISTRY`, `FlagKey`, categories, parents | S01 | API, web, every later phase adding keys (with a migration) |
| Unlock-migration legal reference rule | S01 | P3.7 (`payments`), P4.4 (`investor_intros`) |
| `requireFlag(key)` → 404 `FEATURE_DISABLED` | S02 | All R2+ routes (plan DoD) |
| `requireKillSwitch(key)` → 503 `FEATURE_PAUSED` | S02 | S04; later phases adding routes to an existing switch's scope |
| `EnableGuard` port | S02 | P3.13 (AI eval gate for `ai_mentor`) |
| `GET /flags` + session `flags` | S02 | Web, Vercel edge |
| `useFlag`, `FlagGate`, `FlagRoute`, `useUnsavedInput`, nav `flag` | S05 | All R2+ UI phases |
| `usePaused`, `PausedNote` | S04 | Later controls covered by a switch |
| Flag config export/import | S03 | R2/R3 release rehearsals on staging; P2.12 |
| Pilot cohorts | S03 | P2.12 T5 (enable R2 flags for pilot users) |

**Boundaries with later phases:**
- **Every R2+ phase:** adds its key(s) to the registry with a migration (parity test), uses `requireFlag` on all new routes, gates its nav items and pages with `flag`/`FlagRoute`, and registers flagged forms with `useUnsavedInput`.
- **P2.5:** Google sign-up honours both `google_sign_in` and the `signups` kill switch; Google sign-in of existing users honours only `google_sign_in`.
- **P2.8:** organization opportunity submissions check `org_opportunity_submissions` **and** `opportunity_submissions`.
- **P2.12:** enables R2 flags for pilot users via cohorts; uses export/import to rehearse the production config on staging first.
- **P3.13:** registers an `EnableGuard` for `ai_mentor` (eval report must have passed).
- **P3.7 / P4.4:** unlock migrations must reference the signed legal approval in `docs/legal/`.

---

## 9. LOC summary

| Slice | Estimated LOC | In 300–500? |
|---|---|---|
| S01 | ~360 | Yes |
| S02 | ~420 | Yes |
| S03 | ~460 | Yes |
| S04 | ~380 | Yes |
| S05 | ~340 | Yes |
| S06 | ~460 | Yes |
| **Total** | **~2,420** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-18):**
- D-a: target phase P2.1 (the plan has no P1.15).
- D-b: mode `everyone`/`targeted`; targeted audience of roles, users and cohorts; empty targeted = nobody; all changes audited; unique cohort names; in-use cohort deletion blocked.
- D-c: declared, enforced parent dependencies with combined audiences; registry cycle/unknown test; affected children audited.
- D-d: locked flags read-only with reason and readiness link; 409 + audited attempts; unlock migrations must reference a signed legal approval (CI check); unlocked flags stay off until an admin enables them.
- D-e: off in production, on in dev/staging via a seed that refuses production; tests set flags via a helper.
- D-f: production config export (audited, no user IDs) and staging import with cohort mapping and synthetic members; no production credentials on staging.
- D-g: web refresh on session, focus, 60 s and on blocked calls; full notice page, or a banner over a disabled-but-copyable form when input is unsaved.
- D-h: required reason (10–500) on every change; confirmation listing affected children.
- D-i: code registry; R2 keys + two locked keys + six kill switches (default on everywhere, global, reason required, admin-home warning).
- D-j: kill switches return 503 `FEATURE_PAUSED` with config `Retry-After` (default 300 s); no staff bypass; staff use the announcement banner.
- D-k: `opportunity_submissions` covers curator create/publish and P2.8 organization submissions.
- D-l: `link_previews` covers edge preview tags; edge cache ≤ 60 s; keep last known value on failure; on only if never read.
- D-m: kill switches stop new actions only (as listed); UI controls disabled with "Paused for now"; email verification still completes under `signups` off.

**Assumptions (please confirm or correct):**
- **A-1:** the plan's single `audience` Json is split: roles stay Json; users and cohorts are relation tables with cascading deletes, so P1.12 account deletion removes a user from every audience automatically.
- **A-2:** flag-targeting and cohort-membership rows are classified as personal data links (purpose: feature pilots), deleted with the account, and **not** included in the P1.12 data export (they're internal configuration, not user content).
- **A-3:** "parent off" for blocking a child means the parent's `enabled` is false; if the parent is on but targeted, the child can be enabled and the combined-audience rule applies.
- **A-4:** cohort membership is resolved per actor (cached set lookup) rather than loading every cohort member into the snapshot, so large cohorts don't slow evaluation.
- **A-5:** a reason is required for cohort deletion and membership changes too (same 10–500 rule), since they change who sees a feature.
- **A-6:** the staging import creates missing cohorts with 3 synthetic test users from the P1.14 seed.
- **A-7:** concurrent admin edits use last-write-wins; both changes are audited (no optimistic locking).
- **A-8:** the `posting` switch also covers project updates (P1.6), since they appear in feeds; tell me if it should cover only posts and comments.
- **A-9:** uploads whose signed URL was issued before a `media_uploads` pause may finish and be finalized; only new upload URLs are refused.
- **A-10:** R3 nav items (Lab, Challenges, Mentor) stay hidden until their phases add their flags.
- **A-11:** readiness-doc links open the repository path through a configured docs base URL (`DOCS_BASE_URL`); if unset, the path is shown as text.

**Risks:**
- **R-1:** combined-audience evaluation for children can confuse admins; mitigated by the audience summary and child listing in the UI.
- **R-2:** stale edge flag value up to 60 s for previews; accepted by your decision.
- **R-3:** forgetting `requireFlag` on a new R2 route; mitigated by the plan's DoD and a review-checklist item (and the authz matrix requires each route entry, where reviewers can check flags).

**Gaps:** none within P2.1.

**Unresolved questions:** none block S01–S06; A-1 to A-11 open for your confirmation.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every plan task T1–T4 mapped | Yes (§7) |
| Every plan test mapped | Yes (§7) |
| ADM-03, C-4, LEG-02 covered | Yes |
| Your decisions D-a to D-m reflected | Yes |
| Earlier-phase boundaries honoured (P1.13 settings sub-area, M0.3 nav `release` replacement, P1.2 audit, P1.12 classification, P1.14 authz matrix and staging) | Yes |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; R2 features, percentage rollouts and realtime push excluded |
