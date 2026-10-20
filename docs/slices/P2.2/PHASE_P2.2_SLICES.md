# Phase P2.2 — Notification preferences, email notifications, digests: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §6 "P2.2 — Notification preferences, email notifications, digests" (tasks T1–T7).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP2.2-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P2.2 scope summary

**Objective (from the plan, refined by your decisions):** users choose, per notification type, between in-app, email, push (when the mobile app arrives) and off, plus an opt-in weekly digest; non-urgent emails are grouped into at most one digest per user per day at 08:00 local time; urgent ones send immediately (capped); every non-essential email has an RFC 8058 one-click unsubscribe; bounces and complaints suppress optional email.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| NOT-02 | "Users choose, per notification type, between in-app, email, push (mobile) and off, plus a weekly email digest option." | S01, S02, S03, S05, S08 |
| NOT-03 | "No more than 1 non-urgent email per user per day, grouping notifications into a digest." | S03, S04, S05 |
| COM-03 | "Emails are sent from an authenticated domain (SPF, DKIM, DMARC) and include an unsubscribe link for non-essential messages." | S06 (domain set up in PM0.4-S06) |
| NOT-01 (rest) | Notification channels for existing R1 types | S01–S03 |
| PRIV-01, PRIV-02 | Minimization, export/erasure | S07 |
| TRS-05 | Moderation notices always reach the owner | S01 (mandatory in-app, email default on) |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.4 | Email/push use `user_preferences.settings`; payloads built at send time from the same resolvers with minimal personal data | S01, S03, S04 |
| P1.8 | "Mentions from non-connections" notification setting | S02, S08 |
| P1.11 | Moderation notification types reach email channels | S01, S03 |
| P1.1 | Settings section registry: add "Notifications" | S08 |
| M0.2 | Unsubscribe links, `List-Unsubscribe` headers, digests (G-7) | S04–S06 |
| P2.1 | `email_notifications`, `push_notifications` flags | S03, S08 |

**Your decisions for this phase (2026-10-18):**

- **Granularity:** per user-facing type, grouped into categories (Network, Projects, Content, Messages, Opportunities, Safety, Account, Staff), each with a "set all" row; related internal types share a row (~15 rows for R1). The **Staff** category is shown only to curators, moderators and admins. Categories collapse on mobile. The row mapping lives in the shared registry; **a test fails if any type has no row**.
- **Mandatory in-app** (only email is configurable; "off" disabled with a short explanation): moderation notices (TRS-05), staff work alerts, account/security notices (deletion scheduled/cancelled, data export ready, sign-in from a new device if added later), and ownership-transfer requests (14-day deadline). Report outcomes and all other types can be fully off. **"Off" = no in-app row** (plan [PROPOSED], confirmed).
- **Timezone:** `users.timezone` defaults to `Africa/Addis_Ababa`; on sign-in the web sends the browser's IANA zone, saved only if the user hasn't set one by hand; editable in Preferences (searchable list); invalid zones rejected.
- **Daily digest:** includes non-urgent notifications with email enabled that are still unread in the app and not yet emailed (items read in-app are skipped and marked so they're never emailed); none sent if nothing qualifies; up to 20 items grouped by category plus "and N more" linking to `/notifications`. Content built at send time with minimal personal data (actor display name, target title; no message bodies). **At send time each item is re-checked:** skipped if the target was hidden, deleted or made private, or if the user and actor have blocked each other since; deleted actors show as "Former member". Every digest has a one-click unsubscribe link and a settings link.
- **Unsubscribe (COM-03):** RFC 8058 — `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers; the setting changes **only via POST**; a GET on the link shows a confirmation page with an "Unsubscribe" button, so link scanners never unsubscribe anyone. Scope is the email's category: a daily digest unsubscribes from daily digest email (email off for all non-urgent types), a weekly digest from the weekly digest, an urgent single email from that category's email. The page confirms the change, offers Undo and "Unsubscribe from all optional emails", and links to settings. Tokens carry a per-user version that the user or an admin can rotate; password change and "sign out everywhere" don't affect it. Mandatory account and moderation emails are never affected.
- **Urgent (immediate) emails:** moderation notices, ownership-transfer offers, and the 1-day deadline reminder (P2.7). Everything else goes to the digest. **Cap: 5 urgent emails per user per 24 h**; over the cap → next digest (nothing lost). **Moderation notices are exempt from the cap** and always send immediately. Account/security emails (deletion scheduled/cancelled, export ready) are transactional, outside this system and the cap.
- **Bounces and complaints:** a Resend webhook (signature verified, idempotent by stored event ID) records hard bounces and spam complaints in `email_suppressions`; optional emails stop for that address; verification/reset/security emails still try. Notification settings show "We couldn't deliver email to you" with "Try again": for bounces it clears after the user confirms the address; **for complaints it also requires an explicit opt-in checkbox** ("I want to receive optional emails again"). Soft bounces are left to the provider. Admin metrics (P1.13) show a suppression count.
- **Flags:** `email_notifications` off → email column hidden, no notification emails or digests, preferences kept; account/security emails never flag-gated; the preferences API itself isn't flag-gated (in-app choices work for everyone). **Push column hidden entirely until `push_notifications` is on.** **Unsubscribe links and their endpoint keep working even when `email_notifications` is off.**
- **Weekly digest:** opt-in (off by default), Monday 08:00 local, **replaces that day's daily digest and therefore includes the unread, un-emailed items the daily would have sent** (same rules and cap). Sections: up to 5 new verified, open opportunities from the last 7 days matching the profile's sectors or country (simple rule now; P2.7 replaces it), each with "Matched because: <sector/country>", a link to the official source, the deadline and the last-verified date; saved opportunities with deadlines in the next 14 days; activity counts (new connections, comments, likes on your content). Skipped if every section is empty.
- **Email defaults:** on for connection requests, join requests, ownership offers, **moderation notices**, message requests (P2.3) and the 1-day deadline (P2.7); off for everything else; weekly digest off. Defaults live in the registry; stored preferences hold only the user's changes. When `email_notifications` turns on, existing users get an in-app notice ("You may now get email digests — manage settings") and the first digest has a settings link at the top. **No promotional content in digests** without a separate marketing opt-in (not in scope).
- **Mentions from non-connections:** a Content toggle "Notify me when people I'm not connected to mention me", default on; when off, mention notifications from non-connections are not created (in-app or email); the mention link still renders. Blocked users' mentions never notify regardless. The setting is checked **when the notification is created**, not at send time for already-created ones.
- **Retention and deletion:** `email_log` rows purged after 90 days and deleted on account deletion. Preferences and the email log (dates and kinds) are in the data export. Suppressions store a **peppered email hash** (server-side secret pepper, not in the DB; same normalization as login email — lowercase, trimmed); after account deletion only the hash + reason survives, and it still blocks optional email to a re-registered address; hashes are purged after 2 years. A scheduled BullMQ job does both purges. Data inventory and Privacy Notice updated.

**Out of scope:** push delivery (P3.1 — `PushSender` no-op port here); message and deadline notification types (P2.3, P2.7 add rows using this registry); marketing email; SMS.

**Phase dependants:** P2.3 (message request/received rows and email defaults), P2.7 (deadline reminder urgent email; replaces the weekly matching rule), P2.8 (organization notification types), P3.1 (push adapter), P1.13 metrics (suppression count — added here as a metric).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Registry and data → preference API → delivery (urgent) → daily digest → weekly digest → unsubscribe and suppressions → privacy and retention → web. TDD with fake clocks for timezone and caps; Mailpit assertions in integration tests (plan DoD "digests verified in Mailpit"); `[SEC-01]` on every route.

**LOC methodology:** unchanged — production TS/TSX, `schema.prisma`, translation JSON and email templates count; tests, fixtures, generated SQL, docs excluded. All numbers are estimates.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP2.2-S01 | Channel registry, data model and preference resolution | P1.4, P2.1 | ~370 | Registry rows/categories, urgency, mandatory, defaults; migration (timezone, email_log, suppressions, webhook events, notification columns); `resolveChannels`. |
| PP2.2-S02 | Preferences and timezone API, creation-time rules | S01 | ~340 | `GET/PUT /me/notification-preferences`, timezone endpoints, "off = no row", non-connection mention rule. |
| PP2.2-S03 | Delivery service and urgent emails | S02, M0.2 | ~400 | `DeliveryService`, urgent single emails with cap and moderation exemption, flag gating, suppression check, `PushSender` no-op, `email_log`. |
| PP2.2-S04 | Daily digest | S03 | ~420 | Hourly timezone-aware job, selection and re-checks, idempotency, template with headers, "first digest" settings link. |
| PP2.2-S05 | Weekly digest | S04 | ~380 | Monday job, daily items included, simple opportunity matching, saved deadlines, activity counts, template. |
| PP2.2-S06 | One-click unsubscribe and bounce suppression | S03 | ~440 | Versioned tokens, RFC 8058 headers, POST endpoint, undo/all, Resend webhook, suppression table, try-again rules, admin metric. |
| PP2.2-S07 | Privacy, retention and rollout notice | S01, S06, P1.12 | ~300 | Export/erasure adapters, purge job, peppered hash survival, data inventory, Privacy Notice items, existing-user heads-up when email turns on. |
| PP2.2-S08 | Web notification settings, unsubscribe page and timezone | S02, S06 | ~480 | Settings matrix, mentions toggle, suppression notice, unsubscribe confirmation page, timezone picker and browser detection. |

---

## 4. Shared definitions

**Registry additions (`packages/shared/src/notifications/types.ts` + `channels.ts`):** each type declares `row`, `urgent`, `mandatoryInApp`, `emailDefault`, `capExempt?`. Each row declares `category`, `labelKey`, `staffOnly?`.

| Category | Row | Types (internal) | Mandatory in-app | Email default | Urgent |
|---|---|---|---|---|---|
| Network | Connection requests | `connection.requested` | — | on | — |
| Network | Connection accepted | `connection.accepted` | — | off | — |
| Projects | Join requests to my projects | `project.join_requested`, `project.join_request_expiring` | — | on | — |
| Projects | Join request updates | `project.join_accepted`, `project.join_declined`, `project.join_request_closed`, `project.join_request_expired` | — | off | — |
| Projects | Invitations and team changes | `project.invited`, `project.invitation_expired`, `project.member_removed`, `project.role_changed` | — | off | — |
| Projects | Ownership transfers | `project.ownership_offered`, `…_accepted`, `…_declined`, `…_offer_expired` | yes | on | `ownership_offered` only |
| Projects | Project status | `project.archived`, `project.deleted`, `project.restored` | — | off | — |
| Content | Comments and replies | `comment.created` | — | off | — |
| Content | Likes | `like.created` | — | off | — |
| Content | Mentions (+ non-connection toggle) | `mention.created` | — | off | — |
| Content | Content removed by others | `content.removed_by_owner` | — | off | — |
| Safety | Moderation notices | `moderation.*` | yes | on | yes (cap-exempt) |
| Safety | Report outcomes | `report.reviewed_*` | — | off | — |
| Account | Account and data notices | P1.12 in-app account types (A-1) | yes | n/a (transactional emails elsewhere) | — |
| Staff (staff only) | Staff work alerts | `opportunity.source_not_permitted` and other staff types | yes | off | — |
| Messages (P2.3) | Message requests / new messages | added by P2.3 | — | requests on | — |
| Opportunities (P2.7) | Deadline reminders | added by P2.7 | — | 1-day on | 1-day |

**Stored preferences (`user_preferences.settings.notifications`):** `{ rows: { [rowId]: { inApp?: bool, email?: bool, push?: bool } }, weeklyDigest?: bool, mentionsFromNonConnections?: bool, firstDigestSent?: bool }` — only user changes; resolution = registry defaults ⊕ user changes; mandatory rows force `inApp = true`.

**Email kinds (`email_log.kind`):** `urgent`, `digest_daily`, `digest_weekly`. Non-urgent cap: ≤ 1 of `digest_daily | digest_weekly` per user per rolling 24 h. Urgent cap: ≤ 5 `urgent` (excluding cap-exempt) per rolling 24 h.

**Error codes:** `422 VALIDATION_FAILED` (unknown row, mandatory row set off, invalid timezone), `400 UNSUBSCRIBE_TOKEN_INVALID`, `401` webhook signature failure, `409 SUPPRESSION_OPT_IN_REQUIRED`.

---

## 5. Detailed slice specifications

### PP2.2-S01 — Channel registry, data model and preference resolution

**1. Identity**
- **Feature:** the registry knows, for every notification type, its settings row and category, urgency, whether in-app is mandatory, its email default and cap exemption; the database gains the timezone, email log, suppression and webhook-event tables and notification delivery columns; a pure function resolves each user's effective channels.
- **Value:** NOT-02/NOT-03 foundation; the P1.4 boundary.

**2. Traceability:** SRS NOT-02, NOT-03, TRS-05; plan T1 (migration, registry urgency and defaults); files `domain/{channels.ts, preferences.ts, urgency.ts}`.

**3. Scope**
- **Included:**
  - Registry extensions (§4); row/category definitions with i18n keys; `staffOnly` on the Staff category.
  - Registry tests: every type has a row (fails otherwise — your decision); mandatory rows exist for moderation, account, staff, ownership; urgent list exactly as decided; moderation `capExempt`.
  - Migration `p2_2_notification_prefs`:
    - `users.timezone` (IANA string, default `Africa/Addis_Ababa`), `users.timezone_source` enum `{ default, browser, manual }`.
    - `notifications.emailed_at?`, `notifications.pushed_at?`, `notifications.email_skipped_at?` (read in-app before digest or filtered at send — never emailed later).
    - `email_log`: `id`, `user_id` (FK cascade), `kind`, `notification_ids` Json, `sent_at`; index (`user_id`, `sent_at`).
    - `email_suppressions`: `id`, `email_hash` (unique, peppered), `user_id?` (FK set null), `reason` enum `{ hard_bounce, complaint }`, `created_at`, `cleared_at?`.
    - `email_webhook_events`: `event_id` PK, `received_at` (idempotency; purged after 30 days, A-2).
    - `unsubscribe_token_version` int default 1 on `user_preferences`.
  - `domain/preferences.ts`: `resolveChannels(registry, stored, actorRoles) → { [rowId]: { inApp, email, push } }` + `weeklyDigest`, `mentionsFromNonConnections`; mandatory forces in-app; staff rows omitted for non-staff (treated as in-app on, email default — staff types only reach staff anyway).
  - `domain/urgency.ts`: `isUrgent(type)`, `isCapExempt(type)`.
  - P1.12 data classification for new columns/tables.
- **Excluded:** API (S02), delivery (S03).
- **Edge cases:** a stored row id that no longer exists is ignored at resolution and dropped on next write; registry default changes apply to users who haven't changed that row.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `packages/shared/src/notifications/{types.ts, channels.ts}` | Modified/new | 120 |
| `apps/api/prisma/schema.prisma` + migration | Modified/new | 70 |
| `modules/notifications/domain/{channels.ts, preferences.ts, urgency.ts}` | New | 140 |
| Data classification entries | Modified | 25 |
| Strings (row and category labels) | Modified | 15 |
| **Total** | | **~370** |

**6. Steps:** registry tests → registry → schema/migration → resolution tests (defaults, overrides, mandatory, staff) → domain → classification.

**7. Testing plan:** registry completeness test; resolution table tests; migration applies on PostgreSQL and passes the MySQL portability check (P1.14); DMMF coverage test passes.

**8. Acceptance criteria:** every type has a row, urgency and defaults as decided; effective channels resolve correctly for any stored preferences.

**9. Dependencies:** P1.4 (registry, `user_preferences`), P1.12 (classification), P2.1 (flag keys). **Unresolved:** A-1, A-2.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.2-S02 — Preferences and timezone API, creation-time rules

**1. Identity**
- **Feature:** users read and update their notification matrix, weekly digest and mention setting; the web reports the browser timezone and users set it by hand; the notification engine stops creating in-app rows for rows turned off and for non-connection mentions when that toggle is off.
- **Value:** NOT-02; P1.8 commitment; plan test "'off' means no in-app row".

**2. Traceability:** SRS NOT-02, NOT-01; plan T2 (preference service + API with Zod validation).

**3. Scope**
- **Included:**
  - `application/preference.service.ts`: `get(userId)` (resolved + registry metadata for the UI: rows, categories, mandatory, staff-only filtered by role, flags `emailEnabled`, `pushEnabled`); `update(userId, patch)` (Zod: known rows only, booleans, mandatory rows can't set `inApp=false` → 422; push changes ignored while `push_notifications` is off; stores only differences from defaults).
  - `GET /me/notification-preferences`, `PUT /me/notification-preferences` (auth + CSRF; not flag-gated).
  - Timezone: `PUT /me/timezone` `{ timezone, source: 'browser' | 'manual' }` — validated against `Intl.supportedValuesOf('timeZone')`; `browser` writes only if `timezone_source ≠ manual`; included in `GET /me` (P1.3 preferences payload).
  - **Creation-time rules** in `NotificationService.notify` (P1.4) via a `PreferenceQuery` port: if the resolved row has `inApp=false` and `email=false` and `push=false` → no row; if `inApp=false` but email on → row created with `hidden_in_app` (A-3) so the digest can include it while the bell/list don't show it; `mention.created` from a non-connection when `mentionsFromNonConnections=false` → no row; blocked pairs already skipped (P1.4).
  - Authz matrix entries.
- **Excluded:** delivery (S03); UI (S08).
- **Edge cases:** concurrent updates merge per key (JSON patch on the row object); mandatory row in a "set all off" request → other rows updated, mandatory left on, response lists ignored rows.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `application/preference.service.ts`, `PreferenceQuery` | New | 120 |
| `http/preferences.routes.ts` + Zod schemas | New | 80 |
| Timezone route + service (users module) | New/modified | 50 |
| `notification.service.ts` creation rules + `hidden_in_app` column usage | Modified | 60 |
| List/badge queries exclude `hidden_in_app` | Modified | 30 |
| **Total** | | **~340** |

**6. Steps:** service tests → service → routes → timezone → creation-rule tests → engine changes → list/badge exclusion.

**7. Testing plan:** `[NOT-02]` off → no in-app row and no email ever; mandatory row off → 422; staff rows hidden from members; push ignored while flag off; timezone: invalid → 422, browser doesn't override manual; mentions toggle off suppresses in-app and email for non-connection mentions; connections' mentions still notify; mention link still renders in the post; blocked users' mentions never notify; setting checked at creation (toggling later doesn't remove existing rows); `[SEC-01]`.

**8. Acceptance criteria:** preferences and timezone are stored and honoured at creation time exactly as decided.

**9. Dependencies:** S01, P1.4, P1.5 (connections, blocks), P1.3 (`GET /me`). **Unresolved:** A-3.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.2-S03 — Delivery service and urgent emails

**1. Identity**
- **Feature:** after a notification is created, a delivery service decides its channels: urgent types with email enabled send an immediate email (capped at 5 per 24 h, moderation exempt; overflow goes to the digest); non-urgent wait for the digest; push goes to a no-op `PushSender` until P3.1. Sends are skipped when `email_notifications` is off or the address is suppressed; every send is logged.
- **Value:** NOT-03 urgent path; plan T3.

**2. Traceability:** SRS NOT-02, NOT-03; plan T3 (delivery service + urgent immediate email + `email_log`); P1.4 minimal-data boundary.

**3. Scope**
- **Included:**
  - `application/delivery.service.ts`: outbox handler on `NotificationCreated` (emitted by P1.4 `notify` — added if missing, A-4) → resolve channels → urgent + email → enqueue `notifications.email-urgent` job; push → `PushSender.send` (no-op adapter, logs at debug).
  - Urgent job: re-load notification; skip if read already, target gone or blocked (same re-check helper as S04, built here); flag check; suppression check (S06 table, hash lookup); cap check from `email_log` (`urgent`, non-exempt, rolling 24 h) → over cap: leave `emailed_at` null so the digest picks it up; else render `single` template via M0.2 `Mailer` (built from live data: actor display name, target title, link; no bodies), headers from S06 (`List-Unsubscribe` for non-essential — moderation notices are service notices: unsubscribe link present for the category, A-5), set `emailed_at`, insert `email_log`.
  - `email/single.ts` template (en; other locales via P2.11), using user `locale`.
  - Shared `email-eligibility.ts` (flag, suppression, re-checks) reused by S04/S05.
- **Excluded:** digests (S04/S05); unsubscribe tokens (S06 supplies the header builder; S03 calls it).
- **Edge cases:** retries are idempotent (`jobId = urgent:<notificationId>`); a moderation notice when the user is suppressed → not emailed (in-app only), recorded as skipped.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `application/delivery.service.ts` | New | 110 |
| `jobs/email-urgent.ts` | New | 90 |
| `application/email-eligibility.ts` (re-checks, flag, suppression, caps) | New | 100 |
| `email/single.ts` + strings | New | 60 |
| `PushSender` port + no-op adapter, registration | New | 40 |
| **Total** | | **~400** |

**6. Steps:** eligibility tests → eligibility → delivery tests → delivery → job → template → push port.

**7. Testing plan:** urgent type + email on → one email in Mailpit; email off → none; 6th urgent in 24 h → not sent, later included in digest (S04 test); moderation notice exempt from cap; `email_notifications` off → none; suppressed address → none; read before job runs → not sent; payload contains no message bodies; `[NOT-02]` email off for a type → never emailed.

**8. Acceptance criteria:** urgent emails follow channels, cap, exemption, flag and suppression rules; every send logged.

**9. Dependencies:** S02, M0.2 (`Mailer`, jobs), P2.1 (flags), S06 (header builder; can stub until S06). **Unresolved:** A-4, A-5.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.2-S04 — Daily digest

**1. Identity**
- **Feature:** every hour a job finds users whose local time is 08:00 and who have qualifying non-urgent (or over-cap urgent) notifications, re-checks each item, and sends at most one digest per 24 h with up to 20 items grouped by category.
- **Value:** NOT-03; plan T4 (daily part).

**2. Traceability:** SRS NOT-03; plan T4 (timezone aware, idempotent `jobId = digest:<user>:<date>`); plan test "5 non-urgent in a day → exactly one digest; urgent still immediate"; timezone test.

**3. Scope**
- **Included:**
  - `jobs/email-daily-digest.ts` (hourly repeatable): computes the set of IANA zones where it's now 08:00–08:59; selects users in those zones with candidate notifications (`emailed_at` null, `email_skipped_at` null, resolved row email on, non-urgent or over-cap urgent) in batches; skips Mondays for users with `weeklyDigest=true` (S05 handles them); enqueues `digest:<userId>:<localDate>`.
  - `application/digest.service.ts`: per user — eligibility (flag, suppression); rolling 24 h non-urgent cap from `email_log`; candidate items; items already read in-app → `email_skipped_at`; per-item re-check (target hidden/deleted/private, blocks) → skipped items marked; deleted actors → "Former member"; up to 20 items grouped by category + "and N more"; nothing left → no email; send; set `emailed_at` on included items; `email_log` `digest_daily`.
  - `email/digest-daily.ts` template: settings link at top for the first digest (`firstDigestSent`), items, "and N more" → `/notifications`, footer with one-click unsubscribe (S06) and settings link; no promotional content.
- **Excluded:** weekly (S05).
- **Edge cases:** DST zones handled by IANA computation; users with zones at half-hour offsets are picked in the hour containing 08:00 (A-6); a user changing timezone the same day can't get two digests (rolling cap).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `jobs/email-daily-digest.ts` (zone selection, batching) | New | 110 |
| `application/digest.service.ts` (selection, re-check, cap, marking) | New | 170 |
| `email/digest-daily.ts` + strings | New | 110 |
| Repository queries | Modified | 30 |
| **Total** | | **~420** |

**6. Steps:** zone-selection tests (fake clock) → job → digest service tests → service → template → Mailpit integration.

**7. Testing plan:** `[NOT-03]` 5 non-urgent in a day → exactly one digest in Mailpit; urgent still immediate; user in UTC+3 receives at 08:00 local (fake clock); items read in-app skipped and never emailed later; hidden/deleted/private target or new block → item skipped; deleted actor → "Former member"; > 20 items → 20 + "and N more"; empty → no email; idempotent rerun → no second email; flag off → none; suppressed → none.

**8. Acceptance criteria:** at most one non-urgent email per user per 24 h, at 08:00 local, with re-checked, minimal content.

**9. Dependencies:** S03. **Unresolved:** A-6.

**10. DoD:** global DoD + criteria; digests verified in Mailpit; actual LOC recorded.

---

### PP2.2-S05 — Weekly digest

**1. Identity**
- **Feature:** users who opt in get a Monday 08:00 local weekly digest that replaces that day's daily digest, so it includes the items the daily would have sent, plus matched new opportunities, saved deadlines and activity counts.
- **Value:** NOT-02 weekly option; plan "Weekly digest" row.

**2. Traceability:** SRS NOT-02, NOT-03; plan T4 (weekly part); plan test "a weekly digest day sends no additional daily digest".

**3. Scope**
- **Included:**
  - `jobs/email-weekly-digest.ts` (hourly on Mondays, same zone selection) → `digest-weekly:<userId>:<localDate>`.
  - `application/weekly-digest.service.ts`: daily-digest items via `digest.service` (same rules, re-checks and 20-item cap); **matches:** up to 5 opportunities verified and open, published in the last 7 days, matching profile sectors or country (`OpportunityMatchQuery` port, simple implementation in the opportunities module; P2.7 replaces it), each with "Matched because: <sector/country>", official source link, deadline (user timezone, P1.10 display rules), last-verified date; **saved deadlines** in the next 14 days (P1.10 saves); **activity counts** for the past 7 days (new connections, comments and likes on the user's content, from notifications/connections tables, blocked users excluded); skipped if every section is empty; `email_log` `digest_weekly` (counts as that day's non-urgent email).
  - `email/digest-weekly.ts` template with the same footer and settings link.
- **Excluded:** P2.7 personalization.
- **Edge cases:** user opts in on a Monday after 08:00 → first weekly next Monday; user with no profile sectors/country → no matches section.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `jobs/email-weekly-digest.ts` | New | 50 |
| `application/weekly-digest.service.ts` | New | 130 |
| `OpportunityMatchQuery` + simple implementation (opportunities module) | New | 70 |
| Activity counts query | New | 40 |
| `email/digest-weekly.ts` + strings | New | 90 |
| **Total** | | **~380** |

**6. Steps:** match/count query tests → queries → service tests → service → job → template → Mailpit.

**7. Testing plan:** weekly user on Monday → one weekly email, no daily; weekly includes the unread un-emailed items; matches only verified/open/last-7-days with correct "Matched because"; saved deadlines within 14 days; counts exclude blocked users; all empty → nothing sent; opt-out → normal daily on Monday.

**8. Acceptance criteria:** opted-in users get one Monday email with the decided sections and nothing lost from the daily.

**9. Dependencies:** S04, P1.10 (opportunities, saves), P1.3 (profile sectors/country). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.2-S06 — One-click unsubscribe and bounce suppression

**1. Identity**
- **Feature:** every non-essential email carries RFC 8058 headers and a footer link; a GET on the link shows a confirmation page, and only a POST changes the setting; the page supports undo and unsubscribe-from-all; tokens are versioned and rotatable. A signed, idempotent Resend webhook suppresses optional email after hard bounces or complaints; users can try again (complaints need an explicit opt-in); admins see a suppression count.
- **Value:** COM-03; your unsubscribe and bounce decisions.

**2. Traceability:** SRS COM-03, NOT-02; plan T5 (headers + endpoint + page); plan test "headers present on non-essential, absent on verification/reset; token for A can't modify B".

**3. Scope**
- **Included:**
  - `application/unsubscribe-token.ts`: HMAC-SHA256 over `{ userId, category, version }` with `UNSUBSCRIBE_SECRET`; categories `digest_daily`, `digest_weekly`, `row:<rowId>`; no expiry; version from `user_preferences.unsubscribe_token_version`.
  - `buildUnsubscribeHeaders(user, category)`: `List-Unsubscribe: <https://…/api/v1/email/unsubscribe?t=…>, <mailto:…>` (A-7) and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`; footer link to the web `/email/unsubscribe?t=…`. Used by S03–S05; never added to verification, reset or account/security emails (M0.2 templates unchanged).
  - `GET /email/unsubscribe/preview?t=` (public) → what would change (category label), no side effects; `POST /email/unsubscribe` `{ t }` or form body `List-Unsubscribe=One-Click` (RFC 8058) → applies: `digest_daily` → email off for all non-urgent rows; `digest_weekly` → `weeklyDigest=false`; `row:<id>` → that row's email off; mandatory in-app untouched; returns an undo token (short-lived, 24 h); `POST /email/unsubscribe/undo`; `POST /email/unsubscribe/all` (all optional email off). Rate limited (IP). **Never flag-gated.**
  - `POST /me/unsubscribe-token/rotate` (auth + CSRF) and admin rotation via `POST /admin/users/:id/unsubscribe-token/rotate` (admin + reauth, audited).
  - **Resend webhook** `POST /webhooks/email` (public): verify signature (Svix headers, `RESEND_WEBHOOK_SECRET`); ignore duplicate `event_id` (`email_webhook_events`); `email.bounced` (hard) → suppression `hard_bounce`; `email.complained` → `complaint`; soft bounces ignored; email hashed with the pepper (`EMAIL_HASH_PEPPER`, login normalization).
  - `GET /me/email-status` → `{ suppressed, reason }`; `POST /me/email-status/retry` `{ confirmEmail, optIn? }` → bounce: clears when `confirmEmail` matches; complaint: requires `optIn=true` else 409 `SUPPRESSION_OPT_IN_REQUIRED`; sets `cleared_at`.
  - P1.13 metrics: `emailSuppressions` (active count by reason) added to the metrics registry.
- **Excluded:** UI pages (S08).
- **Edge cases:** token with an old version → 400 (link from before rotation); tampered token → 400 and no change; user deleted → token invalid (generic page); repeated POST is idempotent.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Token + header builder | New | 70 |
| `http/unsubscribe.routes.ts` (preview, POST, undo, all) + service | New | 120 |
| Rotation routes | New | 35 |
| Webhook route + verification + idempotency | New | 90 |
| Suppression service + email-status routes | New | 90 |
| Metric entry | Modified | 15 |
| Config (`UNSUBSCRIBE_SECRET`, `RESEND_WEBHOOK_SECRET`, `EMAIL_HASH_PEPPER`) | Modified | 20 |
| **Total** | | **~440** |

**6. Steps:** token tests → token/headers → unsubscribe service tests → routes → webhook tests (signature, duplicates) → webhook → suppression + retry → metric.

**7. Testing plan:** `[COM-03]` headers on digests and urgent emails, absent on verification/reset; token for user A can't modify user B; GET preview changes nothing; POST with `List-Unsubscribe=One-Click` body works; undo restores; "all" turns off all optional email but mandatory in-app stays; rotated version invalidates old links; endpoint works with `email_notifications` off; webhook bad signature → 401; duplicate event → no-op; hard bounce/complaint → suppression → optional email stops (S03/S04 tests), verification email still sent; complaint retry without opt-in → 409; metric counts.

**8. Acceptance criteria:** RFC 8058 one-click works only via POST; suppressions follow the decided rules; admins see the count.

**9. Dependencies:** S03 (callers), M0.2 (`Mailer`), P1.13 (metrics), PM0.4-S06 (domain). **Unresolved:** A-7.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.2-S07 — Privacy, retention and rollout notice

**1. Identity**
- **Feature:** preferences and the email log are exported; email logs are erased on deletion while the peppered suppression hash survives; a scheduled job purges email logs after 90 days and suppression hashes after 2 years; data inventory and Privacy Notice are updated; existing users get an in-app heads-up when the email channel is first turned on.
- **Value:** PRIV-01/PRIV-02; plan T7; your retention and defaults decisions.

**2. Traceability:** SRS PRIV-01, PRIV-02, NOT-02; plan T7 (export prefs, erase the email log).

**3. Scope**
- **Included:**
  - P1.12 export adapter `notifications-prefs`: resolved preferences, timezone, weekly digest, email log as `[{ kind, sentAt }]` (no notification ids).
  - P1.12 erasure adapter: delete `email_log`, `email_webhook_events` untouched (no personal data), `email_suppressions.user_id` → null (hash + reason kept).
  - Re-registration: S03/S04 suppression check uses the hash, so a re-registered address that complained stays suppressed until the user opts in (S06 retry).
  - `jobs/email-retention.ts` (BullMQ repeatable, nightly): delete `email_log` older than `EMAIL_LOG_RETENTION_DAYS` (90); delete suppressions older than `EMAIL_SUPPRESSION_RETENTION_DAYS` (730) by `created_at`; delete webhook events older than 30 days; batched.
  - **Rollout notice:** on the P2.1 `flag.update` event for `email_notifications` turning on for the first time (or for a user entering its audience — A-8), a job creates an in-app notification `system.email_channel_enabled` (Account row, non-mandatory, A-8) for existing users in the audience, in batches; the first digest's settings link is handled in S04.
  - Docs: `docs/privacy/data-inventory.md` rows (timezone, email log, suppression hash, webhook events) and Privacy Notice checklist items (digest emails, 90-day email log, 2-year suppression hash, timezone detection) for founder/counsel.
- **Excluded:** UI.
- **Edge cases:** purge in batches of 1,000; flag toggled off and on again → no second notice (stored marker per user `emailChannelNoticeSent`).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Export + erasure adapters | New | 80 |
| Retention job | New | 70 |
| Rollout notice handler + job + type registration | New | 100 |
| Config + strings | Modified | 30 |
| Registry entries (new type) | Modified | 20 |
| **Total** | | **~300** |

**6. Steps:** adapter tests → adapters → retention tests (fake clock) → job → rollout tests → handler → docs.

**7. Testing plan:** purge after 90 days; rows deleted on account deletion; suppression hash survives deletion and blocks optional email to a re-registered address; export includes preferences and email log dates/kinds; rollout notice sent once per user; DMMF coverage passes.

**8. Acceptance criteria:** retention, export and erasure behave as decided; existing users are told once when email digests start.

**9. Dependencies:** S01, S06, P1.12 (adapters), P2.1 (flag events). **Unresolved:** A-8.

**10. DoD:** global DoD + criteria; inventory and Privacy Notice items handed to founder; actual LOC recorded.

---

### PP2.2-S08 — Web notification settings, unsubscribe page and timezone

**1. Identity**
- **Feature:** a Notifications settings page with the type × channel matrix grouped in collapsible categories (Staff only for staff), mandatory rows explained, the weekly digest and non-connection mention toggles, and the delivery-problem notice with "Try again"; an unsubscribe confirmation page; a timezone picker in Preferences and silent browser-zone reporting on sign-in.
- **Value:** NOT-02 in the UI; COM-03 page; plan T6.

**2. Traceability:** SRS NOT-02, COM-03; plan T6 (web settings page and the unsubscribe page); P1.1 settings registry.

**3. Scope**
- **Included:**
  - `NotificationSettingsPage` (`/settings/notifications`, settings registry entry): rows by category with "set all"; columns In-app, Email (hidden when `email_notifications` is off for the user), Push (hidden until `push_notifications` is on), plus an "Off" shortcut per row; mandatory rows: in-app checkbox disabled + "Required: you'll always see these in the app" note; Staff category only for staff roles; categories collapsible on small screens; weekly digest switch (hidden with the email column); mentions toggle under Content; optimistic saves with error rollback.
  - `EmailStatusNotice`: shown when suppressed; "Try again" dialog asking to confirm the address and, for complaints, the opt-in checkbox.
  - `UnsubscribePage` (`/email/unsubscribe?t=`, public, no sign-in): calls preview; shows what will change and an "Unsubscribe" button (POST); success state with Undo, "Unsubscribe from all optional emails", settings link; invalid token → generic message with settings link.
  - Timezone: Preferences page (P1.3) gains a searchable timezone select; `useBrowserTimezone` sends `Intl.DateTimeFormat().resolvedOptions().timeZone` once per session after sign-in (`source: 'browser'`).
  - Strings, a11y (matrix as a table with row/column headers; switches labelled per row and channel).
- **Excluded:** admin UI changes beyond the metric (shown automatically by P1.13's metrics page).
- **Edge cases:** offline → save disabled with the M0.3 offline notice; long labels in `en-XA` don't overflow (P1.14 check).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `features/settings/pages/NotificationSettingsPage.tsx` + `PreferenceMatrix.tsx` | New | 190 |
| `EmailStatusNotice.tsx` + retry dialog | New | 70 |
| `features/email/pages/UnsubscribePage.tsx` | New | 90 |
| Timezone select + `useBrowserTimezone` | New/modified | 60 |
| API hooks, settings registry, router, strings | Modified | 70 |
| **Total** | | **~480** |

**6. Steps:** component tests → hooks → matrix → page → status notice → unsubscribe page → timezone → E2E.

**7. Testing plan:** component tests (mandatory disabled, staff hidden for members, push hidden while flag off, email column hidden while flag off, set-all skips mandatory); E2E: member turns comments email on → receives it in the next digest (Mailpit); turns likes fully off → no in-app like notification; opens an unsubscribe link → nothing changes until "Unsubscribe" clicked → undo works; suppressed complaint user can't retry without opt-in; timezone auto-set from browser, manual choice not overridden; axe passes.

**8. Acceptance criteria:** users manage every decided setting on web and mobile widths; unsubscribe only via the button.

**9. Dependencies:** S02, S06, P1.1 (settings registry), P1.3 (Preferences page), P2.1 (`useFlag`). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
P1.4, P2.1 ──▶ S01 ──▶ S02 ──▶ S03 ──┬──▶ S04 ──▶ S05
                        │            └──▶ S06 ──▶ S07
                        └──────────────────────┴──▶ S08 (needs S02 + S06)
```

**Order:** S01 → S02 → S03 → S04 and S06 in parallel → S05, S07, S08 in parallel.
**Critical path:** S01 → S02 → S03 → S04 → S05.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| NOT-02 | S01, S02, S03, S05, S08 | off → no row/no email; matrix validation; E2E |
| NOT-03 | S03, S04, S05 | 5 non-urgent → 1 digest; urgent immediate; weekly replaces daily; timezone 08:00 |
| COM-03 | S06 | headers presence/absence; token A≠B; POST-only |
| TRS-05 | S01, S03 | moderation mandatory in-app, email default on, cap-exempt |
| PRIV-01, PRIV-02 | S07 | export, erasure, purge, hash survival |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S02 |
| T3 | S03 |
| T4 | S04, S05 |
| T5 | S06 |
| T6 | S08 |
| T7 | S07 |

| Plan test | Slice |
|---|---|
| Email off → never emailed; off → no in-app row | S02, S03 |
| 5 non-urgent → one digest; urgent immediate; weekly day no daily | S03, S04, S05 |
| Headers present/absent; token A can't modify B | S06 |
| UTC+3 user gets digest at 08:00 local | S04 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Registry fields `row`, `urgent`, `mandatoryInApp`, `emailDefault`, `capExempt`; row/category definitions; completeness test | S01 | Every phase adding notification types (P2.3, P2.7, P2.8, P3.x) |
| `resolveChannels`, `PreferenceQuery` | S01, S02 | Notification engine, delivery, digests |
| `DeliveryService`, `PushSender` port | S03 | P3.1 (real push adapter) |
| `email-eligibility` (flag, suppression, re-checks, caps) | S03 | S04, S05, P2.7 urgent deadline emails |
| `buildUnsubscribeHeaders`, unsubscribe categories | S06 | Every non-essential email added later |
| `OpportunityMatchQuery` (simple) | S05 | P2.7 replaces the implementation |
| `users.timezone` | S01/S02 | P2.7 (days remaining, reminders), P3.x |
| Suppression check | S06 | All optional email senders |

**Boundaries with later phases:**
- **P2.3:** adds the Messages rows (`message.request` email default on, non-urgent); realtime delivery is separate from channels.
- **P2.7:** adds the deadline reminder types (1-day urgent, email default on), replaces `OpportunityMatchQuery`, and uses `users.timezone`.
- **P3.1:** implements `PushSender` and the push column appears when `push_notifications` turns on.

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~370 | Yes |
| S02 | ~340 | Yes |
| S03 | ~400 | Yes |
| S04 | ~420 | Yes |
| S05 | ~380 | Yes |
| S06 | ~440 | Yes |
| S07 | ~300 | Yes (lower bound) |
| S08 | ~480 | Yes |
| **Total** | **~3,130** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-18):**
- D-a: per-type rows grouped by category; Staff for staff only; collapsible; registry row mapping with completeness test.
- D-b: mandatory in-app for moderation, staff alerts, account/security, ownership transfers; report outcomes optional; off = no in-app row.
- D-c: timezone default Addis Ababa, browser-detected unless set by hand, editable.
- D-d: daily digest of unread un-emailed items, 20-item cap, send-time re-checks, "Former member", unsubscribe + settings links.
- D-e: RFC 8058 one-click, POST-only, GET confirmation page, category scope, undo/all, versioned rotatable tokens.
- D-f: urgent list (moderation, ownership offers, 1-day deadline), cap 5/24 h with moderation exempt, overflow to digest; transactional emails outside the system.
- D-g: signed idempotent Resend webhook, suppression table, try-again with opt-in for complaints, admin suppression metric.
- D-h: `email_notifications` gates email and digests; push column hidden until `push_notifications`; unsubscribe always works.
- D-i: weekly digest opt-in with daily items included, simple matching with "Matched because", source link, deadline, last-verified; saved deadlines; activity counts.
- D-j: email defaults incl. moderation notices; in-app heads-up for existing users; no promotional content.
- D-k: non-connection mentions toggle (default on), checked at creation, blocked users never notify.
- D-l: email log 90 days, peppered suppression hash surviving deletion for 2 years, BullMQ purge job, export of preferences and email log.

**Assumptions (please confirm or correct):**
- **A-1:** the "Account and data notices" row covers in-app account notices created by P1.12 (deletion scheduled/cancelled, export ready); if P1.12 only sends emails for these, the row starts empty and is used by later account types.
- **A-2:** webhook event IDs are kept 30 days for idempotency, then purged (they hold no personal data).
- **A-3:** when a row has in-app off but email on, a notification row is still stored with a `hidden_in_app` marker so the digest can include it, but it never shows in the bell or list.
- **A-4:** P1.4 `notify` publishes a `NotificationCreated` outbox event (added in S03 if P1.4 didn't).
- **A-5:** moderation notice emails include an unsubscribe link for that category's email (in-app stays mandatory); tell me if they should be treated as essential with no unsubscribe link.
- **A-6:** zones with half-hour offsets get the digest in the hourly run that contains their 08:00 (e.g. 08:30 local).
- **A-7:** the `List-Unsubscribe` header includes both the HTTPS URL and a `mailto:` address that the provider routes to the same action; if no inbound mail is set up, only the HTTPS URL is sent.
- **A-8:** the rollout notice is a non-mandatory Account-row notification sent once per existing user when they first gain access to `email_notifications`.

**Risks:**
- **R-1:** digest volume at 08:00 in one zone (most users in Addis Ababa) → batch processing and provider rate limits; mitigated by queue concurrency limits.
- **R-2:** email deliverability depends on PM0.4 domain authentication (plan blocker).
- **R-3:** simple opportunity matching may feel noisy until P2.7.

**Gaps:** push delivery (P3.1); message and deadline types (P2.3, P2.7).

**Unresolved questions:** none block S01–S08; A-1 to A-8 open for your confirmation.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every plan task T1–T7 mapped | Yes (§7) |
| Every plan test mapped | Yes (§7) |
| NOT-02, NOT-03, COM-03 covered | Yes |
| Earlier commitments (P1.4, P1.8, P1.11, P1.1, M0.2, P2.1) covered | Yes (§1) |
| Your decisions D-a to D-l reflected | Yes |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; push delivery, marketing and later types excluded |
