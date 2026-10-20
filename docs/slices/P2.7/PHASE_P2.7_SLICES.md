# Phase P2.7 — Opportunity freshness, personalization, deadline alerts: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §6 "P2.7 — Opportunity freshness, personalization, deadline alerts" (tasks T1–T6).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.6/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP2.7-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P2.7 scope summary

**Objective (from the plan, refined by your decisions):** curators are alerted daily about listings not re-checked for 30 days and members can flag outdated information; signed-in users see opportunities pre-filtered by their profile (country, sector, stage) with match reasons, a sort control and a visible "Show all"; saved listings trigger 7-day and 1-day deadline reminders at sensible local times, rescheduled when deadlines change.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| OPP-08 | "When a curator has not re-checked an open opportunity for 30 days, alert curators." | S04, S06 |
| OPP-09 | "Pre-filter opportunities by each user's profile (country, sector, stage) with a visible 'show all' option." | S01, S02, S05 |
| OPP-10 | "When a saved opportunity is 7 days and 1 day from its deadline, notify the user in-app and, if enabled, email or push." | S03, S06 |
| NOT-01 (R2) | Saved-opportunity deadline notifications | S03 |
| UC-04 | Completed end to end with the reminder | S03, S06 (E2E) |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.10 | Deadline/time-zone rules, `daysRemainingLabel`, key-field change detection, stale filter (display only), verified-first ranking, saved list, close job | S02–S04, S06 |
| P1.13 | `opportunities.recheckDays` setting | S04 |
| P2.1 | `opportunity_alerts`, `opportunity_personalization` (parent `opportunity_alerts`) flags | all |
| P2.2 | Notification rows (Opportunities → Deadline reminders: 1-day urgent, email on), `email-eligibility`, `users.timezone`, `OpportunityMatchQuery` replaced, weekly digest | S01, S03 |
| P1.3 / P1.6 | Profile country, sector and interest tags; project stages | S01 |
| P1.11 | Scam/abuse still via the Report action | S04 |

**Your decisions for this phase (2026-10-19):**

- **Stale alerts (OPP-08):** daily job at 08:00 Addis Ababa; one grouped in-app notification per curator and admin with the count and a link to the stale filter, **replacing** yesterday's unread one rather than stacking; curators with no stale items get nothing that day. Email via the P2.2 digest (row "Curation alerts", email on for curators). Threshold from `opportunities.recheckDays` (default 30). Listings past their deadline are closed by the existing P1.10 rule, not labelled stale. Members see "Last verified N days ago. Please confirm details on the official source" next to the source link on listings stale beyond the threshold (not hidden).
- **Report outdated info:** signed-in members only; optional reason (deadline wrong, link broken, program closed, other) and a note ≤ 300 characters (scam-detected); one per user per listing per 30 days and 10 per user per day. Not a moderation report: it adds an "outdated" flag that puts the listing at the top of the curator stale queue with a report count; cleared when a curator marks the listing checked or updated. Reporters see "Thanks, a curator will check this"; when the listing is reviewed they get one grouped in-app notice ("A listing you flagged was reviewed"). Curators see counts and notes, not names; **admins can see reporter IDs only for abuse investigation (audited)**. Flags older than 90 days with no curator action raise a lightweight admin alert. Scam or abuse still goes through the P1.11 Report action.
- **Pre-filter (OPP-09):** country — listing geography is the user's country, `global`, or a region containing it; sectors — any overlap with profile sectors + interest tags; stages — any overlap with stages of the user's projects; an empty profile dimension isn't filtered; listings without sector/stage tags match that dimension; country AND sector AND stage. Empty result → "No matches — showing all". Each listing shows why it matched ("Matches: Ethiopia · Agriculture · Prototype stage"). Past-deadline listings excluded. **Never filter on protected attributes** (gender, age, religion); eligibility such as "women founders" is listing info only. "Edit my preferences" links to the profile fields used.
- **Sorting:** "Recommended" (default) = verified first (P1.10), then soonest deadline, then most recently verified; rolling listings after dated ones in each group by most recent verification; ties by ID for stable pagination. A sort control (Recommended / Closing soon / Recently verified) overrides the order for the current view. "Show all" keeps P1.10 default ordering unless the user picks a sort.
- **"Show all" persistence and chips:** "Show all" is a URL flag (`showAll=1`) **and** a remembered user preference. Chips show the active criteria; each chip can be removed for the current view (URL holds only removed chip keys, never profile values); a shared link applies the recipient's own profile. Removed chips reset when the profile changes. Chips are keyboard accessible with clear screen-reader labels. **The weekly digest always uses the personalized filter**, ignoring "Show all", unless the user turns off personalization in digest settings; it uses the same builder (replacing P2.2's simple `OpportunityMatchQuery`).
- **Reminders (OPP-10):** saved with 3 days left → no 7-day reminder, the 1-day one still comes; saved with < 1 day left → none (save button shows "Closes today"). Deadline changes (P1.10 key-field change) reschedule unsent reminders; already-sent ones may repeat once for the new date with "Deadline changed" wording; **if a deadline moves earlier and now falls within 1 day, one immediate "Deadline changed" reminder** is sent. No reminders for rolling, closed, hidden, under-review or unconfirmed-deadline listings; unsaving cancels pending reminders; date-only deadlines use 23:59 in the listing's zone. Reminders are sent at **about 08:00 in the user's time zone** (profile, or the listing's zone as fallback). **Quiet hours 22:00–07:00 (config)** apply to all opportunity reminders: in-app appears at once; email and push wait until 07:00, unless the deadline is before 07:00, in which case they're sent immediately. Dedupe key (user, listing, reminder type, deadline value). P2.2 settings respected (in-app always, email per settings). Saved listings show the scheduled reminders ("Reminders: 7 days, 1 day before").

**Out of scope:** push delivery (P3.1); application tracker (P3.4); import feeds (P3.5); AI recommendations (P3.11).

**Phase dependants:** P2.8 (organization-submitted listings use the same freshness and reminders), P3.4 (tracker deadlines), P3.5 (imported listings enter the stale/outdated queue), P3.11 (AI uses the personalization builder).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Personalization builder (pure) → personalized search API → reminders → freshness (stale + outdated) → two web slices. TDD with pure unit tests for the builder and reminder scheduling, fake-clock loops for jobs (hourly over 10 days, plan test), DST and quiet-hour cases, `[SEC-01]` on every route.

**LOC methodology:** unchanged — production TS/TSX, `schema.prisma`, translation JSON and email templates count; tests, fixtures, generated SQL and docs excluded. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP2.7-S01 | Data model and personalization builder | P1.3, P1.6, P1.10, P2.2 | ~380 | Migration; pure `buildPersonalFilter` with match reasons and protected-attribute guard; region membership; `OpportunityMatchQuery` replacement; digest personalization setting. |
| PP2.7-S02 | Personalized opportunities API | S01 | ~400 | `personalized` default, remembered "Show all", removed chips, sort modes with stable tie-break, empty fallback, past-deadline exclusion, match reasons in DTOs. |
| PP2.7-S03 | Deadline reminders | P1.10, P2.2 | ~480 | Reminder scheduler (calendar-day boundaries, 08:00 local, quiet hours), dedupe with deadline value, late-save rules, deadline-change handling, cancel on unsave, notification types and templates, scheduled-reminder info. |
| PP2.7-S04 | Stale alerts and outdated flags | P1.10, P1.13, P2.2 | ~470 | Daily stale job with replacing grouped notification, member stale note, "Report outdated info" endpoint with limits, flag queue, reviewed notices, admin reporter view (audited), 90-day admin alert. |
| PP2.7-S05 | Web personalized hub | S02 | ~400 | `PersonalizedFilterBar` (chips), `ShowAllToggle`, sort control, match reasons, empty fallback notice, preferences links, digest toggle. |
| PP2.7-S06 | Web reminders, freshness and curator queue | S03, S04 | ~420 | Saved-list reminder info, stale note, outdated dialog, curator stale queue with flags, admin reporter view. |

---

## 4. Shared definitions

**Data model (`p2_7_opportunity_alerts`):**
- `opportunity_reminders`: `user_id`, `opportunity_id`, `kind` `{ d7, d1, changed }`, `deadline_at` (the deadline value it was computed for), `scheduled_for`, `sent_at?`, `email_deferred_until?`; PK (`user_id`, `opportunity_id`, `kind`, `deadline_at`) — your dedupe key.
- `opportunity_outdated_flags`: `id`, `opportunity_id`, `reporter_id`, `reason` `{ deadline_wrong, link_broken, program_closed, other }`, `note?` (≤ 300), `risk_flags` Json, `created_at`, `resolved_at?`, `resolved_by?`; index (`opportunity_id`, `resolved_at`); unique-ish rule (one per reporter per listing per 30 days) enforced in the service.
- `user_preferences.settings.opportunities = { showAll?: bool }`; `settings.notifications.weeklyDigestPersonalized?: bool` (default true).

**Personal filter:** `{ countries: string[] (country + 'global' + containing regions), sectors: string[], stages: string[], applied: { country, sector, stage }, chips: [{ key: 'country' | 'sector:<code>' | 'stage:<code>', labelKey }] }`. Match reasons per listing: list of satisfied chip keys.

**Sort modes:** `recommended` (verified desc, dated before rolling, deadline asc, lastCheckedAt desc, id), `closing_soon` (deadline asc, rolling last, id), `recently_verified` (lastCheckedAt desc, id).

**Notification types (P1.4/P2.2 registry):** `opportunity.deadline_7d` (non-urgent, row "Deadline reminders"), `opportunity.deadline_1d` (urgent, email on), `opportunity.deadline_changed` (urgent when within 1 day, else non-urgent), `curation.stale_listings` (staff row "Curation alerts", email on for curators, grouped/replacing), `opportunity.flag_reviewed` (new Opportunities row "Listing updates", in-app only, grouped), `admin.outdated_flags_unresolved` (staff alerts).

**Error codes:** `429 RATE_LIMITED` (flags), `409 ALREADY_FLAGGED` (within 30 days), `422 VALIDATION_FAILED`.

---

## 5. Detailed slice specifications

### PP2.7-S01 — Data model and personalization builder

**1. Identity**
- **Feature:** the migration; a pure function that turns a profile (country, sectors, interests, project stages) into a filter with chips and match reasons, never using protected attributes; region containment for countries; the same builder replaces the weekly digest's simple matcher; a digest setting turns personalization off.
- **Value:** OPP-09 core; plan T1, T2.

**2. Traceability:** SRS OPP-09; plan T1 (migration), T2 (pure builder + unit tests); P2.2 `OpportunityMatchQuery` boundary.

**3. Scope**
- **Included:** §4 migration + P1.12 classification; `domain/personalization.ts` (`buildPersonalFilter(profileFacts, removedChips) → PersonalFilter`, `matchReasons(listing, filter)`), input type `ProfileFacts` limited to `countryCode`, `sectors`, `interestSectors`, `projectStages` (type-level guarantee that protected attributes can't be passed — no other fields accepted); `domain/geo-regions.ts` (country → regions map for P1.10 regions, A-1); `ProfileFactsQuery` (profiles + projects modules: current memberships only); `OpportunityMatchQuery` implementation replaced (weekly digest: personalized always unless `weeklyDigestPersonalized=false`, then recent verified listings without filter); `PUT /me/notification-preferences` accepts `weeklyDigestPersonalized` (P2.2 schema extension).
- **Excluded:** API (S02).
- **Edge cases:** no profile data → empty filter (everything); a country in multiple regions (e.g. Egypt in `north_africa` and `middle_east`) → all included; removed chip keys not present in the filter ignored.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration + classification | Modified/new | 70 |
| `personalization.ts` | New | 110 |
| `geo-regions.ts` | New | 70 |
| `ProfileFactsQuery` | New | 50 |
| `OpportunityMatchQuery` replacement + digest setting | Modified | 80 |
| **Total** | | **~380** |

**6. Steps:** builder tests → builder → region map tests → map → facts query → digest integration.

**7. Testing plan:** `[OPP-09]` Ethiopian agritech user → countries {ET, global, africa, east_africa}, sectors {agritech + interests}, stages from projects; empty dimensions unfiltered; untagged listings match; match reasons correct; removed chips drop criteria; protected attributes impossible (type test); weekly digest uses the builder; setting off → unfiltered digest.

**8. Acceptance criteria:** the builder implements the decided rules purely and feeds both search and digest.

**9. Dependencies:** P1.3, P1.6, P1.10, P2.2. **Unresolved:** A-1.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.7-S02 — Personalized opportunities API

**1. Identity**
- **Feature:** signed-in users get personalized results by default (when the flag is on), with chips, match reasons, a remembered "Show all", removable chips via URL, three sort modes with stable pagination, past-deadline exclusion and an empty-result fallback.
- **Value:** OPP-09; plan T3 (query support).

**2. Traceability:** SRS OPP-09; plan T3; `GET /opportunities?personalized=true`.

**3. Scope**
- **Included:** `GET /opportunities` (P1.10) extended: params `personalized` (default true for signed-in users when `opportunity_personalization` is on and `showAll` preference false), `showAll=1` (applies to this view only; never changes the saved preference — A-2, corrected; only `PUT /me/opportunity-preferences` from the user's own toggle saves it), `removed=country,sector:agritech`, `sort=recommended|closing_soon|recently_verified`; personalization applied as SQL conditions (geography IN countries; sector/stage overlap OR untagged); past-deadline listings excluded in personalized mode; response `meta: { personalized, chips, emptyFallback }` and per-item `matchReasons`; empty personalized result → rerun unpersonalized with `emptyFallback: true`; keyset pagination per sort with ID tie-break; `PUT /me/opportunity-preferences` `{ showAll }`; removed chips reset when the profile changes (stored chip fingerprint returned in meta; the web drops removed keys when the fingerprint changes — A-3).
- **Excluded:** UI (S05).
- **Edge cases:** visitors → unpersonalized; flag off → unpersonalized and no chips; P1.10 filters (type, sector, etc.) combine with personalization (AND).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Search query builder extension (personal conditions, sorts, keysets) | Modified | 170 |
| Route params, meta, fallback | Modified | 90 |
| Preferences route | New | 40 |
| DTO match reasons, chip fingerprint | Modified | 60 |
| Indexes (geography, deadline, last_checked) | Modified | 40 |
| **Total** | | **~400** |

**6. Steps:** query tests (fixtures) → builder extension → sort/keyset tests → sorts → route/meta → preferences → indexes + perf check.

**7. Testing plan:** `[OPP-09]` Ethiopian agritech user sees ET/global/Africa agritech listings; "Show all" returns everything and is remembered; removed chip widens results; sorts ordered as defined with stable pagination across pages; past-deadline excluded; empty → fallback flag; visitor unpersonalized; p95 < 500 ms on the P1.14 dataset (load scenario updated).

**8. Acceptance criteria:** personalized search behaves as decided and performs within PERF-02.

**9. Dependencies:** S01, P1.10, P2.1. **Unresolved:** A-2, A-3.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.7-S03 — Deadline reminders

**1. Identity**
- **Feature:** saved, open, dated listings produce 7-day and 1-day reminders at about 08:00 in the user's time zone, respecting quiet hours for email/push; late saves get only the remaining reminder; deadline changes reschedule reminders and may trigger a "Deadline changed" reminder; unsaving cancels; saved listings show scheduled reminders.
- **Value:** OPP-10, NOT-01 (R2), UC-04; plan T4, T6.

**2. Traceability:** SRS OPP-10, NOT-01, NOT-02; plan T4 (reminder job with timezone and dedup), T6 (types, templates, defaults); plan tests (7 d and 1 d exactly once over a 10-day hourly loop; closed → none; email per preference; 1-day urgent).

**3. Scope**
- **Included:**
  - `domain/reminder-schedule.ts` (pure): `scheduleFor(deadlineAt, listingTz, userTz?, savedAt, now, quietHours)` → `{ d7?: Instant, d1?: Instant }` where each fires at 08:00 in the user's zone (fallback listing zone) on the calendar day 7 / 1 days before the deadline's local date; skipped if already in the past at save time; d1 skipped if < 1 day remains at save; `emailSendAt(instant, quietHours, deadlineAt)` (defer to 07:00 unless the deadline is before 07:00).
  - `application/reminder.service.ts`: on save → create reminder rows (`deadline_at`, `scheduled_for`); on unsave → delete unsent rows; on `OpportunityKeyFieldsChanged` with a deadline change → delete unsent rows, create new ones for the new deadline; if the new deadline is earlier and within 1 day → `changed` reminder now (in-app now; email/push via quiet-hours rule); already-sent kinds may be recreated once for the new `deadline_at` with "changed" wording (PK allows it); on close/hide/under-review/rolling/unconfirmed → delete unsent.
  - `jobs/opportunity-deadline-reminders.ts` (every 15 minutes, A-4): picks due rows (`scheduled_for <= now`, `sent_at` null), re-checks eligibility (still saved, open, visible, dated, confirmed), creates notification via `notify` (P2.2 delivery decides email; urgent d1 respects quiet hours by setting `email_deferred_until`), marks sent; idempotent.
  - P2.2 delivery extension: honour `email_deferred_until` for opportunity reminders (deferred urgent email job).
  - Registry types and templates (`opportunity-deadline` single email with listing title, deadline in user zone/calendar via shared formatter, source link; minimal data).
  - Saved list DTO (P1.10) adds `reminders: [{ kind, scheduledFor, sent }]`.
  - Config: `REMINDER_QUIET_START=22:00`, `REMINDER_QUIET_END=07:00`, send hour 08:00.
- **Excluded:** web (S06).
- **Edge cases:** user changes time zone → pending rows recomputed (handler on `TimezoneChanged`); DST transitions; saved exactly 7 days before at 09:00 → d7 already passed today → skipped (A-5).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `reminder-schedule.ts` (pure) | New | 100 |
| `reminder.service.ts` (save/unsave/change/state handlers) | New | 130 |
| Reminder job | New | 80 |
| Delivery deferral extension | Modified | 50 |
| Registry types + email template + strings | New | 70 |
| Saved DTO reminders | Modified | 50 |
| **Total** | | **~480** |

**6. Steps:** schedule unit tests (zones, DST, quiet hours, late saves) → schedule → service tests → service → job with fake clock → delivery deferral → templates → DTO.

**7. Testing plan:** `[OPP-10]` saved listing → exactly one d7 and one d1 over a 10-day hourly fake-clock loop; closed listing → none; email respects preference; d1 urgent (immediate email unless quiet hours); saved with 3 days left → only d1; < 1 day → none; deadline moved later → rescheduled, "changed" wording; moved earlier within 1 day → immediate changed reminder (email deferred in quiet hours unless deadline before 07:00); unsave cancels; rolling/unconfirmed/hidden/under review → none; reminders at 08:00 user zone; time-zone change recomputes; E2E UC-04.

**8. Acceptance criteria:** reminders fire exactly once per kind per deadline value at the decided times.

**9. Dependencies:** P1.10, P2.2, P2.1 (`opportunity_alerts`). **Unresolved:** A-4, A-5.

**10. DoD:** global DoD + criteria; UC-04 passes end to end; actual LOC recorded.

---

### PP2.7-S04 — Stale alerts and outdated flags

**1. Identity**
- **Feature:** curators get one daily grouped stale-listing notification (replacing the previous unread one); members see a stale note on old listings and can flag outdated information, which jumps the listing to the top of the curator queue until a curator marks it checked; reporters are told when it's reviewed; admins can investigate flag abuse; unresolved flags older than 90 days alert admins.
- **Value:** OPP-08; plan T5; your outdated-flag decisions.

**2. Traceability:** SRS OPP-08, TRS-07 (note detection); plan T5 (stale-check job), T6 (curation types); P1.13 setting.

**3. Scope**
- **Included:**
  - `jobs/opportunity-stale-check.ts` (daily 08:00 Addis Ababa): count open listings with `last_checked_at < now - recheckDays`; for each curator/admin with ≥ 1 → delete their unread `curation.stale_listings` and create a new one (count, link `/curation/opportunities?stale=true`); none → nothing.
  - DTO: `lastVerifiedDays` + `staleNote: true` when beyond the threshold (public detail and cards).
  - New registry key `opportunity_outdated_flags` (release, no parent; migration row off; dev/staging seed on) — A-6.
  - `POST /opportunities/:id/outdated-flags` `{ reason?, note? }` (verified + CSRF; `requireFlag('opportunity_outdated_flags')`; the curator queue keeps showing existing flags when the flag is off): one per user per listing per 30 days (409), 10 per user per day (429), note ≤ 300 with the P2.4 detector; returns `{ message: 'thanks' }`.
  - Curation list (P1.10) `stale=true` ordering: listings with unresolved flags first (by flag count, then oldest flag), then by staleness; DTO includes flag count and notes (no reporter ids).
  - Mark checked/updated (P1.10 `markChecked`, edit) **or a curator manually closing or archiving the listing** → resolve open flags (`resolved_at`, `resolved_by`) → notify each reporter with one grouped `opportunity.flag_reviewed` per reporter per day. Automatic closing (deadline passed, P1.10 job) resolves flags silently (A-8, corrected).
  - `POST /curation/opportunities/:id/outdated-flags/:flagId/redact-note` (curator/admin, reason code) → replaces the note with "Note removed by curator" when it contains personal data; audited `opportunity.flag_note_redacted` (A-7).
  - `GET /admin/opportunities/:id/outdated-flags?includeReporters=true` (admin only, reauth with password per D-007, reason required) → reporter ids; audit `opportunity.flag_reporters_viewed`.
  - `jobs/outdated-flags-escalation.ts` (daily): unresolved flags older than 90 days → one `admin.outdated_flags_unresolved` notification to admins with the count.
  - P1.12: flags exported (own flags: listing, reason, date) and erased (reporter id nulled, flag kept for curators — A-7).
- **Excluded:** UI (S06).
- **Edge cases:** listing auto-closed (deadline passed) while flagged → flags resolved silently; manual close/archive by a curator → resolved with reviewed notices (A-8); a curator flagging a listing → allowed like any member.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Stale job + replacing notification | New | 80 |
| DTO stale note | Modified | 30 |
| Outdated flag service + route + limits | New | 120 |
| Curation ordering + flag counts | Modified | 60 |
| Resolve on check + reviewed notices | New | 60 |
| Admin reporter route + audit | New | 50 |
| Escalation job, privacy adapter | New | 70 |
| **Total** | | **~470** |

**6. Steps:** stale job tests (fake clock) → job → flag service tests → service/route → queue ordering → resolution + notices → admin route → escalation → privacy.

**7. Testing plan:** `[OPP-08]` listing last checked 31 days ago → curators notified once per day (replacing), members not; no stale → no notification; member sees stale note text; flag limits (30-day and daily); note scam-detected; flagged listing tops the queue; mark checked resolves flags and notifies reporters once; manual close/archive notifies reporters, auto-close doesn't; curator note redaction audited; curators never see reporter ids; admin view audited and needs reauth; 90-day escalation; export/erase.

**8. Acceptance criteria:** curators are alerted and guided by flags exactly as decided; reporters stay private.

**9. Dependencies:** P1.10, P1.13, P2.2, P2.4 (detector), P1.12. **Unresolved:** A-6, A-7, A-8.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.7-S05 — Web personalized hub

**1. Identity**
- **Feature:** the opportunities hub shows the active pre-filter as accessible removable chips with an "Edit my preferences" link, a visible "Show all" toggle, a sort control, "Matches: …" on each card, and a "No matches — showing all" notice; digest settings get a "Personalize my weekly digest" toggle.
- **Value:** OPP-09 in the UI; plan T3 (UI toggle).

**2. Traceability:** SRS OPP-09, ACC-A-01; plan T3; files `PersonalizedFilterBar`, `ShowAllToggle`.

**3. Scope**
- **Included:** `PersonalizedFilterBar` (chips with remove buttons, `aria-label="Remove filter: Ethiopia"`, list semantics; "Edit my preferences" → profile sections for country/sectors/interests and projects; resets removed chips when the fingerprint changes); `ShowAllToggle` (switch; the user's own toggle updates the URL and saves the preference; a `showAll=1` link opened from elsewhere applies to that view only); `SortSelect` (Recommended / Closing soon / Recently verified, URL `sort=`); card "Matches: Ethiopia · Agriculture · Prototype stage"; empty fallback notice; visitors and flag-off → no bar; digest settings toggle (P2.2 page); strings.
- **Excluded:** reminders and freshness UI (S06).
- **Edge cases:** long chip lists wrap; `en-XA` overflow check.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `PersonalizedFilterBar.tsx` | New | 120 |
| `ShowAllToggle.tsx`, `SortSelect.tsx` | New | 80 |
| Hub page integration (URL state, fallback notice) | Modified | 90 |
| Card match reasons | Modified | 40 |
| Digest toggle, hooks, strings | Modified | 70 |
| **Total** | | **~400** |

**6. Steps:** component tests → bar → toggle/sort → hub integration → card → digest toggle → E2E.

**7. Testing plan:** E2E — Ethiopian agritech user sees chips and matching listings with reasons; removing "Agriculture" widens results; "Show all" toggled by the user persists across a reload and a new visit; a shared `showAll=1` link applies only to that view and leaves the recipient's preference unchanged; shared URL with removed chips applies the recipient's profile; sort control reorders; empty match shows fallback notice; keyboard-only chip removal works; axe passes.

**8. Acceptance criteria:** personalization is visible, explainable and easy to turn off.

**9. Dependencies:** S02, P1.10 web, P2.2 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.7-S06 — Web reminders, freshness and curator queue

**1. Identity**
- **Feature:** saved listings show their scheduled reminders; listing pages show the stale note and a "Report outdated info" dialog; curators see flagged listings at the top of the stale queue with counts and notes; admins can view reporters for abuse investigation.
- **Value:** OPP-08/OPP-10 in the UI; UC-04.

**2. Traceability:** SRS OPP-08, OPP-10; UC-04; plan T5/T6 UI parts.

**3. Scope**
- **Included:** saved list and detail page: "Reminders: 7 days, 1 day before" (or "Closes today — no reminders", "Rolling — no reminders"); stale note next to the source link; `ReportOutdatedDialog` (reason radio, note with P2.4 pre-send notice, limits messages, thanks state); curator `CurationListPage` (P1.10) stale view with flag badge, count, notes drawer (with "Remove note" for notes containing personal data), "Mark checked" resolving flags; admin-only "View reporters" action with reason + password reauth; notification renderers for `opportunity.deadline_7d/1d/changed`, `curation.stale_listings`, `opportunity.flag_reviewed`, `admin.outdated_flags_unresolved`; strings.
- **Excluded:** personalization UI (S05).
- **Edge cases:** reminders hidden for visitors; dialog disabled when already flagged ("You flagged this on 12 Oct").

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Reminder info (saved list, detail) | Modified | 60 |
| Stale note + `ReportOutdatedDialog` | New | 110 |
| Curator stale queue enhancements | Modified | 110 |
| Admin reporter view | New | 50 |
| Notification renderers | Modified | 50 |
| Strings | Modified | 40 |
| **Total** | | **~420** |

**6. Steps:** component tests → reminder info → stale note/dialog → curator queue → admin view → renderers → E2E.

**7. Testing plan:** E2E UC-04 — save a listing → reminders shown → fake clock advances → 7-day and 1-day notifications appear (1-day email in Mailpit); member flags a listing → curator sees it on top → marks checked → member gets "A listing you flagged was reviewed"; stale note visible on a 31-day-old listing; axe passes.

**8. Acceptance criteria:** users and curators see reminders, freshness and flags as decided.

**9. Dependencies:** S03, S04, P1.10 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; UC-04 E2E passes; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S02 ──▶ S05
S03 ──┐
S04 ──┴──▶ S06
```

**Order:** S01, S03, S04 in parallel → S02 → S05 and S06.
**Critical path:** S01 → S02 → S05 (S03 → S06 for UC-04).

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| OPP-08 | S04, S06 | 31-day listing → curators once/day; flags |
| OPP-09 | S01, S02, S05 | Ethiopian agritech; Show all |
| OPP-10 | S03, S06 | 10-day loop; closed none; email preference; 1-day urgent |
| NOT-01 (R2) | S03 | types active |
| UC-04 | S03, S06 | E2E |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01 |
| T3 | S02, S05 |
| T4 | S03 |
| T5 | S04 |
| T6 | S03, S04, S06 |

| Plan test | Slice |
|---|---|
| 31-day stale → curators notified once per day, members not | S04 |
| Ethiopian agritech user; "Show all" returns everything | S02 |
| 7 d and 1 d once each; closed none; email preference; 1-day urgent | S03 |
| E2E UC-04 | S06 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `buildPersonalFilter`, `matchReasons`, `ProfileFactsQuery` | S01 | P2.2 weekly digest; P3.11 AI recommendations |
| Sort modes + keyset pagination | S02 | P2.8 organization listings, P3.5 imports |
| `reminder-schedule.ts`, quiet-hours config | S03 | P3.4 tracker deadlines, P3.x reminders |
| `email_deferred_until` delivery extension | S03 | Later time-sensitive notifications |
| Outdated flags + curator queue ordering | S04 | P2.8 (org listings), P3.5 (imported listings) |

**Boundaries:**
- **P2.8:** organization-submitted listings get the same stale checks, flags and reminders.
- **P3.5:** imported listings enter the same stale/outdated queue.
- **P3.1:** push uses the same reminder rows and quiet hours.

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~380 | Yes |
| S02 | ~400 | Yes |
| S03 | ~480 | Yes |
| S04 | ~470 | Yes |
| S05 | ~400 | Yes |
| S06 | ~420 | Yes |
| **Total** | **~2,550** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: daily replacing curator stale alerts; digest row; member stale note; deadline-passed listings close, not stale.
- D-b: "Report outdated info" with limits, queue priority, reviewed notices, admin-only audited reporter view, 90-day admin alert.
- D-c: pre-filter AND across / OR within, untagged match, empty fallback, match reasons, past-deadline excluded, no protected attributes, edit-preferences link.
- D-d: Recommended sort (verified, deadline, recency, rolling last, ID tie-break) plus a sort control.
- D-e: "Show all" in URL and remembered; removable accessible chips; URL never holds profile values; recipient's profile on shared links; weekly digest always personalized unless turned off.
- D-f: reminder rules for late saves, deadline changes (incl. immediate earlier-within-1-day), exclusions, date-only 23:59, 08:00 local, dedupe with deadline value, P2.2 settings, scheduled-reminder display.
- D-g: quiet hours 22:00–07:00 (config) for all opportunity reminders; email/push deferred unless the deadline is before 07:00.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-013 to D-017.

**Assumptions (please confirm or correct):**
- **A-1:** region membership uses a static country → region map in code (P1.10 regions), reviewed by curators; a country can belong to more than one region.
- **A-2 (corrected):** a shared `showAll=1` link applies only to that view and never changes the recipient's saved preference; only the user's own toggle saves it.
- **A-3 (accepted as written):** removed chips are reset on the web when the server's chip fingerprint changes after a profile edit (implements your "reset when the profile changes" rule).
- **A-4 (confirmed):** the reminder job runs every 15 minutes; quiet hours and the 08:00 send time are checked on each run.
- **A-5 (confirmed):** a reminder whose time has already passed at save is skipped; the next relevant one still sends.
- **A-6 (changed):** new release flag `opportunity_outdated_flags` (no parent) added to the P2.1 registry with a migration; on in staging (dev seed), off in production until the curator queue is tested. Turning it off hides the button, but existing flags stay in the stale queue.
- **A-7 (confirmed, extended):** on account deletion the reporter ID is removed from their flags; flag, reason and note stay for curators; notes stay scam-checked and a curator can redact a note containing personal data (audited).
- **A-8 (corrected):** automatic closing (deadline passed) clears flags silently; a curator manually closing or archiving a listing counts as reviewing it, and reporters get the grouped "A listing you flagged was reviewed" notice.

**Risks:**
- **R-1:** strict AND filtering may hide too much for sparse tags; mitigated by untagged-match and the empty fallback.
- **R-2:** flag abuse to bury listings; mitigated by limits and admin investigation.
- **R-3:** many reminders at 08:00 Addis Ababa; batched delivery (P2.2 queue limits).

**Gaps:** push (P3.1).

**Unresolved questions:** none. A-1 to A-8 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every plan task T1–T6 mapped | Yes (§7) |
| Every plan test mapped | Yes (§7) |
| OPP-08, OPP-09, OPP-10, UC-04 covered | Yes |
| Earlier commitments (P1.10, P1.13, P2.1, P2.2, P1.3/P1.6, P1.11) covered | Yes (§1) |
| Your decisions D-a to D-g reflected | Yes |
| Decision log updated | Yes (D-013 – D-017) |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; push, tracker, imports, AI excluded |
