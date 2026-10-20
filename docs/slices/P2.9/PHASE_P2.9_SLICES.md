# Phase P2.9 — Mentors and mentorship requests: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §6 "P2.9 — Mentors and mentorship requests" (tasks T1–T7), §13.3 Q-20.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.8/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP2.9-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P2.9 scope summary

**Objective (from the plan, refined by your decisions):** verified members in good standing offer free mentorship with expertise, sectors, languages and monthly hours; builders find mentors in a fair, filterable directory and send requests with a goal and preferred format; mentors accept, decline or propose times; scheduled sessions open a mentorship conversation with an .ics file; both sides close the loop (completed or no-show) and builders can rate privately; capacity, limits, expiry and safety rules protect both sides.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| SUP-01 | "Let a member mark themselves as a mentor with expertise areas, sectors, languages and monthly availability (hours)." | S01, S02, S06 |
| SUP-02 | "When a builder sends a mentorship request with a goal and preferred format, notify the mentor, who can accept, decline or propose a time; a mentor at capacity shall not receive new requests." | S02, S03, S04, S07 |
| UC-06 | Offer mentorship end to end | S07 (E2E) |
| UI-01 | "Mentors" nav item (flag `mentors`) | S06 |
| TRS-01 | Mentor conduct reports (on the profile) | S05 |
| PRIV-01/02 | Retention, export, erasure | S05 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.3 | Vocabularies (`canHelpWith`, sectors, languages, countries), profile tag | S01, S06 |
| P1.4 / P2.2 | `registerNotificationHandler`; rows and channels | S05 |
| P1.5 | `BlockQuery`, `ConnectionQuery` | S02, S03, S04 |
| P1.6 / P1.7 | Project visibility, owner/admin roles, IP notice (info) | S03 |
| P1.9 | Name normalization; protected-attribute rule | S02 |
| P1.11 | Report reasons; moderation signals panel (P2.4) | S04, S05 |
| P1.13 | Admin metrics registry | S05 |
| P2.1 | `mentors` flag; nav item `flag` | all |
| P2.3 | Conversations, realtime, attachment/scam rules in messages | S04 |
| P2.4 | Scam detector; `moderation_signals` | S01, S04 |
| P2.8 | Verified organization affiliation display | S01, S06 |

**Your decisions for this phase (2026-10-19):**

- **Who mentors:** any verified member in good standing (not restricted, account older than 14 days — config) turns on a mentor profile; directory and mentor details are **signed-in members only**; "Mentor" tag on the profile, with the mentor's verified-organization affiliation next to it if they chose to show it (P2.8). Profile: **expertise 1–5 `canHelpWith` codes**, **sectors 0–5 sector codes** (separate field; both filterable and used for matching), languages, monthly hours (1–40), and "How I can help" ≤ 500 characters (scam-detected). Mentors can pause any time (hidden while paused). Admins can remove mentor status (audited, with reason). New P1.11 report reason **"Mentor conduct"**. **Mentorship is free in R2**: mentors may not request payment through the platform; payment or fee requests in mentor messages trigger the scam warning (P2.4). Paid mentoring is a backlog item pending legal review. `canHelpWith` codes live in `packages/shared` with English labels, ready for translation.
- **Capacity (Q-20):** each accepted request reserves `estimated_hours` (default 1, mentor-editable) in the calendar month of `scheduled_at` (or acceptance), computed in the **mentor's time zone**; reserved ≥ `monthlyHours` → at capacity. Open requests (pending + time proposed) are capped at **5 per mentor** (config); at the cap the mentor is also at capacity. At-capacity mentors **stay visible** with "Not accepting requests right now" (button disabled), sorted after available mentors; new requests → 409 `MENTOR_AT_CAPACITY`. Capacity frees on decline, cancel, expiry or month rollover. Mentors see "X of Y hours reserved this month".
- **Request lifecycle:** a builder has at most **3 open requests across all mentors** and sends **5 per 7 days** (config); one open request per builder–mentor pair. Pending/time-proposed requests **expire after 14 days**, freeing capacity, with an in-app notice to both sides. Either side can cancel before the session (optional note); cancelling within 24 hours shows **"Late cancellation"** to the other side. After the session either side can mark it **completed** or mark the other as a **no-show**; if neither marks it within 7 days it closes as **"unconfirmed"**. **3 no-shows in 30 days** create a moderation signal (no automatic action). Builders can give an optional 1–5 helpfulness rating. Blocks end open requests silently; **blocking either person cancels upcoming sessions and closes the mentorship**.
- **Ratings:** never shown publicly or used for ranking in R2. **Mentors never see individual ratings — only an average and count, and only after at least 3 ratings** (config). Admins can see individual ratings (audited). Admin dashboard shows aggregated outcomes (requests, completed, no-shows, average rating) with no individual data shown to partners.
- **Meeting:** accepting/scheduling opens an active P2.3 conversation between the two (even if not connected), with the header "Mentorship: [topic]" and the session time; times shown in both people's time zones; normal attachment and scam rules apply; no video integration. An `.ics` download contains only the title, time and a link back to the AyoungVest conversation (no emails or phone numbers). If messaging is unavailable for either, no contact details are shared by default.
- **Project link:** the builder must be a current team member. The mentor sees a summary snapshot (title, one-line summary, stage, sector) only when the builder ticks "Share a summary with this mentor"; for team-only or private projects **only the project owner or a project admin** can tick it, and doing so shows the P1.6 IP notice (information only). The snapshot is fixed at request time and deleted with the request. No access grant to the project page. Sharing appears in a **team-only "Shared with mentors" panel** visible to all current team members ("Summary shared with <mentor> by <member> on <date>"; "Former member" if the mentor's account is deleted; entries removed when the request is purged; the panel states plainly that shared snapshots can't be revoked), plus an in-app notice to the owner/admins.
- **Directory:** filters expertise, sector, language, country, "available now"; default order = available first, then a **daily shuffle seeded per day and per viewer** (stable pagination within a day), never by rating; optional **"Best match for me"** sort (expertise and sector overlap with the viewer's profile and projects); at-capacity mentors listed after available ones with the label; paused and removed mentors hidden; blocked users hidden both ways; name search with P1.9 normalization; filters and sort remembered per user; no filtering on protected attributes.
- **Retention and privacy:** requests, notes and ratings kept **2 years after closing** (config; **counsel review item**), then deleted; aggregates computed before deletion. Export: requests sent/received with dates, status, goal and own notes; ratings given; the mentor's own aggregate rating. On account deletion: requests anonymized ("Former member"), goals/notes erased, ratings given kept as anonymous numbers in aggregates; project summary snapshots deleted with the request.
- **Not reportable as a target:** mentorship requests aren't a report target (plan T7); abuse is reported on the profile (incl. "Mentor conduct") or messages.

**Out of scope:** paid mentoring (backlog, legal review); video calls; public ratings or reviews; mentor vetting; calendar sync.

**Phase dependants:** P3.10–P3.12 (AI Mentor may suggest human mentors using the directory query), P3.x (paid mentoring if approved).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Mentor profile → capacity and directory → request state machine → session follow-through → notifications/admin/privacy → two web slices. TDD with pure capacity tests at month and time-zone boundaries, state-machine tests, fake-clock expiry tests, `[SEC-01]` (builder, mentor, other member, visitor, admin).

**LOC methodology:** unchanged — production TS/TSX, `schema.prisma`, translation JSON count; tests, fixtures, generated SQL and docs excluded. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP2.9-S01 | Data model and mentor profile | P1.3, P2.1, P2.4, P2.8 | ~420 | Migration; `canHelpWith` vocabulary; mentor profile with eligibility, validation, pause, help text detection, org affiliation; admin removal. |
| PP2.9-S02 | Capacity domain and mentor directory | S01, P1.5, P1.9 | ~450 | Pure capacity (hours + open cap, mentor time zone); directory with filters, available-first, per-viewer daily shuffle, "Best match", at-capacity label, remembered filters. |
| PP2.9-S03 | Mentorship request state machine | S02, P1.6, P1.7 | ~490 | Create with limits and capacity, project summary snapshot rules, accept/decline/propose/confirm, cancel (late), 14-day expiry, blocks. |
| PP2.9-S04 | Session follow-through | S03, P2.3, P2.4 | ~430 | Mentorship conversation, `.ics`, completion/no-show by either side, 7-day unconfirmed close, private ratings with aggregate threshold, no-show signals, block cancellation. |
| PP2.9-S05 | Notifications, admin, moderation and privacy | S01–S04, P1.11, P1.13, P1.12 | ~430 | Notification types, "Mentor conduct" reason, admin metrics and rating access, "Shared with mentors" panel API, 2-year retention, export/erase. |
| PP2.9-S06 | Web directory and mentor profile setup | S01, S02 | ~440 | `MentorsDirectoryPage`, `MentorProfileSetupPage`, profile Mentor tag, nav item. |
| PP2.9-S07 | Web mentorship requests and sessions | S03–S05 | ~480 | `RequestMentorDialog`, `MentorshipRequestsPage`, `ProposeTimeDialog`, follow-through actions, rating, `.ics`, conversation header, team "Shared with mentors" panel. |
| PP2.9-S08 | Coordination channels (full stack) | S03, S04, P2.1, P2.3 | ~420 | Accept gating, per-mentorship messaging exception, private temporary contact sharing (email/phone/Telegram), admin flag-alignment warning. |

---

## 4. Shared definitions

**Data model (`p2_9_mentors`):**
- `mentors`: `user_id` PK, `monthly_hours` (1–40), `accepting` bool (pause = false), `help_text` (≤ 500), `help_text_risk_flags` Json, `show_org_affiliation_id?`, `removed_at?`, `removed_reason?`, timestamps.
- `mentor_tags`: (`user_id`, `kind` `{ expertise, sector, language }`, `code`) PK.
- `mentorship_requests`: `id`, `builder_id`, `mentor_id`, `project_id?`, `project_snapshot` Json? (title, summary, stage, sector), `snapshot_shared_by?`, `goal` (≤ 1,000), `preferred_format` `{ video_call, phone, in_person, chat }`, `status` `{ pending, time_proposed, scheduled, declined, cancelled, expired, completed, no_show, unconfirmed }`, `proposed_times` Json (≤ 3), `scheduled_at?`, `estimated_hours` default 1, `mentor_note?`, `cancel_note?`, `cancelled_by?`, `late_cancellation` bool, `no_show_party?` `{ builder, mentor }`, `conversation_id?`, `closed_at?`, timestamps.
- `mentorship_ratings`: `request_id` PK, `rating` (1–5), `created_at` (rater = builder of the request; anonymized on deletion).
- `mentor_rating_aggregates`: `mentor_id` PK, `count`, `sum` (kept for anonymous aggregates after deletions).
- `user_preferences.settings.mentors = { filters?, sort? }`.

**Request states:** `pending` → `time_proposed` (mentor proposes ≤ 3 times) → `scheduled` (builder confirms one) | `pending` → `scheduled` (mentor accepts with a time) | → `declined` | → `cancelled` (either side before session) | → `expired` (14 days without response/confirmation) | `scheduled` → `completed` / `no_show` (either side, after the session) | → `unconfirmed` (7 days after session without marking).

**Error codes:** `403 MENTOR_NOT_ELIGIBLE`, `409 MENTOR_AT_CAPACITY`, `409 OPEN_REQUEST_LIMIT`, `429 RATE_LIMITED`, `409 REQUEST_ALREADY_OPEN`, `404` (blocked or hidden mentor), `409 INVALID_TRANSITION`, `422 VALIDATION_FAILED`, `403 SNAPSHOT_SHARE_NOT_ALLOWED`.

---

## 5. Detailed slice specifications

### PP2.9-S01 — Data model and mentor profile

**1. Identity**
- **Feature:** the migration; the `canHelpWith` vocabulary in the shared package; eligible members create, edit and pause a mentor profile with validated expertise, sectors, languages, hours and a scam-checked "How I can help"; optional verified-org affiliation display; admins remove mentor status.
- **Value:** SUP-01; plan T1.

**2. Traceability:** SRS SUP-01; plan T1, SUP-01 row (`PUT /me/mentor-profile`); plan test "[SUP-01] the mentor profile is validated and appears in the directory".

**3. Scope**
- **Included:** §4 migration + P1.12 classification; `packages/shared/src/vocab/can-help-with.ts` (codes + English labels; confirm list with PM0.4-S12); `domain/mentor.ts` (validation: expertise 1–5, sectors 0–5, languages ≥ 1, hours 1–40, help text ≤ 500); `mentor.service.ts`: `upsertProfile` (`requireFlag('mentors')`, verified, good standing: not restricted, account ≥ `MENTOR_MIN_ACCOUNT_DAYS` (14) → else 403 `MENTOR_NOT_ELIGIBLE`; P2.4 detector on help text), `pause/resume`, `showOrgAffiliation(orgId)` (must be an active member of a verified org who chose to show it); `GET /me/mentor-profile`; profile DTO (P1.3) adds `mentor: { tag, orgAffiliation? }` for members; `POST /admin/mentors/:userId/remove { reason, reasonType: 'conduct' | 'other', cancelOpen = true }` / `restore` (admin, audited) — removal hides from directory, blocks new requests and **by default cancels open requests and upcoming sessions**; the admin may untick `cancelOpen` only when `reasonType = other` (e.g. the mentor asked to be removed); affected builders get a neutral notice "This mentorship is no longer available" with no reason (A-1, corrected).
- **Excluded:** directory (S02).
- **Edge cases:** member becomes restricted → mentor hidden automatically (directory filter) and new requests blocked; org verification revoked → affiliation hidden.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration + classification | Modified/new | 80 |
| `can-help-with.ts` vocab + strings | New | 60 |
| `mentor.ts` domain | New | 60 |
| `mentor.service.ts` + repository | New | 120 |
| Routes (me, admin remove/restore) + Zod | New | 70 |
| Profile DTO extension | Modified | 30 |
| **Total** | | **~420** |

**6. Steps:** validation tests → domain → service tests (eligibility, detector) → service → routes → DTO.

**7. Testing plan:** `[SUP-01]` valid profile saved and listed (with S02); 0 or 6 expertise → 422; 6 sectors → 422; account younger than 14 days → 403; restricted → 403; help text flagged; pause hides; admin removal audited; org affiliation only for verified orgs the mentor belongs to; `[SEC-01]`.

**8. Acceptance criteria:** eligible members manage valid mentor profiles; admins can remove mentor status.

**9. Dependencies:** P1.3, P1.11 (restriction status), P2.1, P2.4, P2.8. **Unresolved:** A-1.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.9-S02 — Capacity domain and mentor directory

**1. Identity**
- **Feature:** a pure capacity calculation (reserved hours in the mentor's local month plus an open-request cap) and the members-only directory with filters, available-first ordering, a per-viewer daily shuffle, an optional "Best match for me" sort, at-capacity labels, block rules, name search and remembered filters.
- **Value:** SUP-01 directory, SUP-02 capacity; plan T2, T4; Q-20.

**2. Traceability:** SRS SUP-01, SUP-02; plan T2 (pure capacity, boundary tests), T4 (directory query); plan test "a mentor at capacity → 409 and hidden" (changed by your decision: listed with a label).

**3. Scope**
- **Included:**
  - `domain/capacity.ts`: `reservedHours(requests, month, mentorTz)`, `openCount(requests)`, `capacityState({ monthlyHours, reserved, open, openCap }) → available | at_capacity`; month boundary in the mentor's zone.
  - `CapacityQuery` (cached per mentor, invalidated on request events).
  - `GET /mentors?expertise=&sector=&language=&country=&available=&q=&sort=default|best_match&cursor=` (signed-in, `mentors` flag): excludes paused, removed, restricted, deleted, pending-legal users and blocked pairs; available first; within groups: `default` = deterministic shuffle by `hash(mentorId, day, viewerId)`; `best_match` = overlap score (expertise vs viewer's `lookingFor`/project needs, sectors vs viewer + project sectors — A-2), ties by shuffle; items include `capacityState`, `hoursReserved/monthlyHours` only for the mentor themself; name search with P1.9 normalization; no protected-attribute filters; `PUT /me/mentor-directory-preferences` remembers filters and sort.
  - `GET /mentors/:userId` (signed-in): mentor card details; 404 if hidden/blocked.
- **Excluded:** requests (S03).
- **Edge cases:** mentor in UTC+3 at 23:30 on the 31st → current month by mentor zone; month rollover frees hours; open cap counts pending + time_proposed only.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `capacity.ts` + `CapacityQuery` | New | 110 |
| Directory query (filters, ordering, shuffle, best match) | New | 170 |
| Routes + DTO | New | 80 |
| Preferences route | New | 40 |
| Indexes | Modified | 50 |
| **Total** | | **~450** |

**6. Steps:** capacity boundary tests → capacity → directory tests (fixtures) → query → routes → preferences.

**7. Testing plan:** capacity at the month boundary in the mentor's zone; open cap 5 → at capacity; at-capacity mentor listed after available with label; filters; shuffle stable for a viewer within a day and different across viewers/days; best match orders by overlap; blocked both ways hidden; paused hidden; visitors → 401; remembered filters.

**8. Acceptance criteria:** capacity and the directory behave as decided.

**9. Dependencies:** S01, P1.5, P1.9. **Unresolved:** A-2.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.9-S03 — Mentorship request state machine

**1. Identity**
- **Feature:** builders send requests with a goal, format and optional project (with an optional, rule-bound summary snapshot); limits and capacity are enforced; mentors accept with a time, decline with a note or propose up to 3 times; builders confirm one; either side cancels (late cancellation flagged); unanswered requests expire after 14 days; blocks end open requests.
- **Value:** SUP-02; plan T3.

**2. Traceability:** SRS SUP-02; plan T3 (services + state machine), SUP-02 row; plan tests ("request → notified → propose time → confirms → scheduled; at capacity → 409; blocked builder → 404").

**3. Scope**
- **Included:**
  - `domain/request-state.ts` (transitions §4, who may perform each, `isLateCancellation(scheduledAt, now)` < 24 h).
  - `mentorship-request.service.ts`:
    - `create({ mentorId, goal, preferredFormat, projectId?, shareSummary? })` (verified; mentor visible and not blocked → else 404; not self; capacity available → else 409 `MENTOR_AT_CAPACITY`; builder open requests < 3 → else 409 `OPEN_REQUEST_LIMIT`; 5 per 7 days → 429; no open request for the pair → else 409 `REQUEST_ALREADY_OPEN`; goal ≤ 1,000 scam-detected); project: builder is a current team member; `shareSummary` on a team-only/private project requires owner/admin role (else 403 `SNAPSHOT_SHARE_NOT_ALLOWED`); snapshot fixed at creation; records a `project_mentor_shares` entry (S05 panel) and notifies owner/admins.
    - `accept({ scheduledAt, estimatedHours? })` (mentor; capacity re-check including the new reservation) → `scheduled`; `decline({ note? })`; `proposeTimes({ times ≤ 3 })` → `time_proposed`; `confirmTime({ time })` (builder; must be one of the proposed; capacity re-check) → `scheduled`; `cancel({ note? })` (either side before `scheduled_at`; sets `late_cancellation`).
    - Expiry job (daily): pending/time_proposed older than 14 days → `expired`, in-app notice to both.
    - Block handler (P1.5 `BlockCreated`): open requests → `cancelled` silently; scheduled sessions → `cancelled`, mentorship closed (S04 closes the conversation context).
    - Events for S04/S05: `MentorshipRequested`, `TimeProposed`, `Scheduled`, `Declined`, `Cancelled`, `Expired`.
  - Routes: `POST /mentorship-requests`, `GET /mentorship-requests?role=builder|mentor&status=&cursor=`, `GET /mentorship-requests/:id`, `POST /mentorship-requests/:id/{accept,decline,propose-times,confirm-time,cancel}`.
- **Excluded:** conversation/ics/completion (S04).
- **Edge cases:** proposed time in the past → 422; mentor pauses with open requests → open ones remain actionable (A-3); request goal shows to the mentor only.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `request-state.ts` | New | 70 |
| `mentorship-request.service.ts` + repository | New | 200 |
| Project snapshot + share recording | New | 60 |
| Expiry job, block handler | New | 60 |
| Routes + Zod | New | 100 |
| **Total** | | **~490** |

**6. Steps:** state tests → domain → service tests (limits, capacity, snapshot rules) → service → routes → expiry → block handler.

**7. Testing plan:** `[SUP-02]` request → mentor notified (S05) → propose time → builder confirms → scheduled; at capacity → 409; blocked builder → 404; 4th open request → 409; 6th in 7 days → 429; pair duplicate → 409; snapshot on a private project by an editor → 403, by owner → stored and fixed; late cancellation flagged; expiry after 14 days frees capacity; block cancels open and scheduled; `[SEC-01]` other member can't act on a request.

**8. Acceptance criteria:** the request lifecycle enforces every decided rule.

**9. Dependencies:** S02, P1.5, P1.6, P1.7, P2.4. **Unresolved:** A-3.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.9-S04 — Session follow-through

**1. Identity**
- **Feature:** scheduling opens a "Mentorship: [topic]" conversation between builder and mentor and offers a privacy-safe `.ics`; after the session either side marks it completed or the other as a no-show, with automatic "unconfirmed" closure after 7 days; builders rate privately; mentors see only an aggregate after 3 ratings; repeated no-shows raise a moderation signal.
- **Value:** your meeting and lifecycle decisions; SUP-02 completion.

**2. Traceability:** SRS SUP-02; plan status `completed`; P2.3 conversations; P2.4 signals.

**3. Scope**
- **Included:**
  - On `Scheduled`: open (or reuse) an `active` P2.3 conversation between the two regardless of connection (bypassing the request state) when both have the `messaging` flag and each either accepts message requests or granted the per-mentorship exception (S08); otherwise scheduling relies on the shared contact from S08 (scheduling is blocked by S08 until one channel exists — A-4); conversation metadata `context = { type: 'mentorship', requestId, topic, scheduledAt }` → header "Mentorship: <topic>" with time in both zones (DTO provides both zones); system message "Session scheduled for …".
  - `GET /mentorship-requests/:id/ics` → title "AyoungVest mentorship: <topic>", start/end (estimated hours), URL to the conversation; no emails or phones.
  - `POST /mentorship-requests/:id/complete` (either side, after `scheduled_at`) → `completed`; `POST …/no-show { party }` (either side marks the other) → `no_show`; job: 7 days after `scheduled_at` with no mark → `unconfirmed`.
  - No-show signal: 3 `no_show` against the same user in 30 days → P2.4 `moderation_signals` kind `mentorship_no_show` (no action).
  - Ratings: `POST /mentorship-requests/:id/rating { rating 1–5 }` (builder, after `completed`, once) → `mentorship_ratings` + aggregate update; `GET /me/mentor-rating` → `{ average, count }` only when `count ≥ MENTOR_RATING_MIN` (3), else `{ count: '<3' }`; no rating fields in public/member DTOs.
  - Blocks (S03 handler) cancel silently; the mentorship conversation follows P2.3 block rules (hidden for both).
- **Excluded:** UI (S07).
- **Edge cases:** reschedule = cancel + new request (no reschedule action in R2 — A-5); conversation already exists from earlier messaging → reused, context added.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Conversation opening + context (messaging integration) | Modified/new | 110 |
| `.ics` generator + route | New | 60 |
| Completion/no-show routes + unconfirmed job | New | 100 |
| No-show signal handler | New | 40 |
| Ratings + aggregates + threshold route | New | 120 |
| **Total** | | **~430** |

**6. Steps:** conversation tests → integration → ics tests → ics → completion tests (fake clock) → routes/job → signals → ratings.

**7. Testing plan:** scheduling opens an active conversation with the mentorship header even between non-connections; no conversation if either lacks the messaging flag; `.ics` contains no email/phone and links to the conversation; either side marks completed or no-show; 7 days later → unconfirmed; 3 no-shows in 30 days → signal; rating once after completion; mentor sees aggregate only after 3 ratings; ratings absent from public DTOs.

**8. Acceptance criteria:** sessions are arranged and closed as decided with private ratings.

**9. Dependencies:** S03, P2.3, P2.4. **Unresolved:** A-4, A-5.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.9-S05 — Notifications, admin, moderation and privacy

**1. Identity**
- **Feature:** mentorship notifications in P2.2 rows; the "Mentor conduct" report reason; admin metrics (aggregated outcomes) and audited access to individual ratings; the team-only "Shared with mentors" panel API; 2-year retention; export and erasure.
- **Value:** plan T5, T7; your admin, privacy and sharing decisions.

**2. Traceability:** SRS SUP-02, TRS-01, PRIV-01/02, ADM-02 (metrics); plan T5, T7.

**3. Scope**
- **Included:**
  - Registry types (Mentorship category rows "Mentorship requests" (email on for mentors) and "Mentorship updates"): `mentorship.requested`, `.time_proposed`, `.scheduled`, `.declined`, `.cancelled` (with late flag), `.expired` (both sides), `.completion_due` (after the session), `.project_summary_shared` (owner/admins); non-urgent; resolver `mentorship_request`.
  - P1.11 vocab: report reason `mentor_conduct` on profile targets → moderators.
  - Admin: P1.13 metrics `mentorship.requests`, `.completed`, `.no_shows`, `.average_rating` (aggregates only, "<5" suppression); `GET /admin/mentorship/ratings?mentorId=` (admin, audited `mentorship.ratings_viewed`).
  - `project_mentor_shares` (`project_id`, `request_id`, `shared_by`, `mentor_id`, `created_at`): `GET /projects/:id/mentor-shares` (current team members; mentor shown as "Former member" if deleted; note "Shared summaries can't be revoked").
  - Retention job: closed requests older than `MENTORSHIP_RETENTION_DAYS` (730) → delete request, rating (aggregate already counted), snapshot and share entry; counsel review item recorded.
  - Privacy adapters: export (requests sent/received with dates, status, goal, own notes; ratings given; own aggregate rating); erase (requests anonymized to "Former member", goals/notes erased, snapshots deleted, ratings given kept as anonymous numbers, mentor profile and tags deleted).
- **Excluded:** UI (S06/S07).
- **Edge cases:** metrics for small counts suppressed; deleted builder's rating still counts in the mentor's aggregate.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Notification types, handlers, resolver | New | 130 |
| Report reason, metrics entries, admin ratings route | Modified/new | 80 |
| Mentor shares panel API | New | 60 |
| Retention job | New | 60 |
| Privacy adapter | New | 100 |
| **Total** | | **~430** |

**6. Steps:** handler tests → types → metrics → shares API → retention (fake clock) → privacy.

**7. Testing plan:** each transition notifies the right side once; expiry notifies both; project owner/admins notified on summary sharing; "Mentor conduct" reports reach moderators; metrics aggregated with suppression; admin ratings view audited; shares panel visible to all team members only; purge after 2 years; export/erase contents; DMMF coverage.

**8. Acceptance criteria:** notifications, admin views and privacy follow the decided rules.

**9. Dependencies:** S01–S04, P1.11, P1.12, P1.13, P2.2. **Unresolved:** none.

**10. DoD:** global DoD + criteria; counsel item recorded; actual LOC recorded.

---

### PP2.9-S06 — Web directory and mentor profile setup

**1. Identity**
- **Feature:** a "Mentors" nav item; the directory with filters, sort (default fair shuffle or "Best match for me"), available/at-capacity states and mentor cards; the mentor profile setup page (expertise, sectors, languages, hours, help text with pre-send notice, org affiliation toggle, pause) with "X of Y hours reserved this month"; the Mentor tag on profiles.
- **Value:** SUP-01 and UI-01 in the UI; plan T6.

**2. Traceability:** SRS SUP-01, UI-01; plan T6; files `MentorsDirectoryPage`, `MentorProfileSetupPage`.

**3. Scope**
- **Included:** nav item (`flag: 'mentors'`); `MentorsDirectoryPage` (filter chips/selects, "Available now", sort select, remembered; cards with avatar, name, headline, Mentor tag + org affiliation, expertise and sectors, languages, help text excerpt, "Request mentorship" or disabled "Not accepting requests right now"); `MentorProfileSetupPage` (`/me/mentor`; eligibility message if not eligible; pickers; hours slider; help text with P2.4 pre-send notice; "Show my organization" selector; pause/resume; capacity meter); profile header Mentor tag; strings.
- **Excluded:** request flows (S07).
- **Edge cases:** no mentors match → empty state with "Clear filters"; long expertise lists wrap.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `MentorsDirectoryPage.tsx` + `MentorCard` | New | 170 |
| Filters/sort components | New | 70 |
| `MentorProfileSetupPage.tsx` | New | 130 |
| Profile tag, nav, hooks, strings | Modified | 70 |
| **Total** | | **~440** |

**6. Steps:** component tests → directory → setup page → profile tag → E2E.

**7. Testing plan:** E2E — eligible member sets up a mentor profile → appears in the directory; at-capacity mentor shows the disabled label after available ones; filters remembered; ineligible (new) account sees the eligibility message; axe passes.

**8. Acceptance criteria:** members find mentors and mentors manage profiles as decided.

**9. Dependencies:** S01, S02, P2.1 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.9-S07 — Web mentorship requests and sessions

**1. Identity**
- **Feature:** builders send requests (goal, format, optional project with "Share a summary" and the IP notice); mentors and builders manage requests in incoming/outgoing tabs; mentors propose times or accept with a time (both time zones shown); builders confirm; either side cancels (late warning); after the session either side marks completed or no-show; builders rate; `.ics` download; mentorship conversation header; the project's team-only "Shared with mentors" panel.
- **Value:** SUP-02 and UC-06 in the UI; plan T6.

**2. Traceability:** SRS SUP-02, UC-06; plan T6; files `RequestMentorDialog`, `ProposeTimeDialog`, `RequestCard`, `MentorshipRequestsPage`.

**3. Scope**
- **Included:** `RequestMentorDialog` (goal ≤ 1,000 with pre-send notice, format radio, project picker (own team projects), "Share a summary with this mentor" checkbox (disabled with explanation for non-owner/admin on private projects; shows the IP notice), limit messages); `MentorshipRequestsPage` (`/mentorship`; tabs Incoming (mentors) / Outgoing; `RequestCard` with status, goal, snapshot, times in both zones, actions per state, expiry countdown, "Late cancellation" badge); `ProposeTimeDialog` (up to 3 date-times, mentor zone with builder-zone preview), accept-with-time; confirm time; cancel dialog (late warning < 24 h); post-session actions (Completed / Mark no-show) and rating (1–5, private note "Only visible to admins"); `.ics` download; conversation header component for `context.type = mentorship` (P2.3 thread); project team page "Shared with mentors" panel; notification renderers; strings.
- **Excluded:** admin UI (metrics appear via P1.13 page automatically).
- **Edge cases:** builder without projects → project picker hidden; times in the past disabled in pickers.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `RequestMentorDialog.tsx` | New | 100 |
| `MentorshipRequestsPage.tsx` + `RequestCard.tsx` | New | 150 |
| `ProposeTimeDialog.tsx`, confirm/cancel dialogs | New | 90 |
| Post-session actions + rating + ics | New | 60 |
| Conversation header, shares panel, renderers, strings | New/modified | 80 |
| **Total** | | **~480** |

**6. Steps:** component tests → request dialog → requests page → time dialogs → follow-through → header/panel → E2E.

**7. Testing plan:** E2E UC-06 — mentor sets up profile → builder requests with a project summary → mentor proposes times → builder confirms → conversation "Mentorship: …" opens for both → `.ics` downloads → after the session (fake clock) mentor marks completed → builder rates → mentor sees "fewer than 3 ratings"; project team sees the share entry; late cancellation badge shown; axe passes.

**8. Acceptance criteria:** UC-06 passes end to end with the decided rules visible in the UI.

**9. Dependencies:** S03–S05, P2.3 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; UC-06 E2E passes; actual LOC recorded.

---

### PP2.9-S08 — Coordination channels (added 2026-10-19, A-4)

**1. Identity**
- **Feature:** a mentorship can be scheduled only when the two people have a way to coordinate: a mentorship conversation (possibly through a per-mentorship messaging exception) or a shared contact (email, phone or Telegram username) visible only to the other party and erased when the mentorship ends; admins are warned when the `mentors` flag reaches a cohort that lacks `messaging`.
- **Value:** your A-4 correction; SUP-02 "propose a time" made actionable safely.

**2. Traceability:** SRS SUP-02, PRIV-01; P2.1 flags, P2.3 request setting.

**3. Scope**
- **Included:**
  - `domain/channel.ts`: `channelState(request, builder, mentor)` → `conversation` | `contact` | `none` — conversation possible when both have the `messaging` flag and each either accepts requests from this person (P2.3 `requestsFrom`/connection rules) or has granted the exception; contact when either party has shared one.
  - Accept/confirm gating (S03 hooks): `accept` and `confirmTime` → 409 `COORDINATION_CHANNEL_REQUIRED` with `{ options: ['allow_messaging', 'share_contact'] }` while `channelState = none`.
  - **Messaging exception:** `POST /mentorship-requests/:id/messaging-exception` (either party) → recorded on the conversation (`conversation_members.exception_request_id`), overrides only that user's "Nobody" request setting for this conversation; `DELETE` withdraws it at any time; it ends when the mentorship closes — the conversation stays readable, new messages follow normal settings; the user's general setting is unchanged.
  - **Contact sharing:** `mentorship_contacts` (`request_id`, `user_id`, `type` `{ email, phone, telegram }`, `value` (email = account email only; phone E.164 validated; Telegram username `^[A-Za-z][A-Za-z0-9_]{4,31}$`), `shared_at`, `withdrawn_at?`); `POST /mentorship-requests/:id/contact` (after showing "Only <name> will see this, and it will be removed when the mentorship ends" — client confirms with `acknowledged: true`); `DELETE` withdraws before close; visible only to the other party via `GET /mentorship-requests/:id` (never in notifications, emails, `.ics`, exports of the other party, or logs); erased (row deleted) when the request closes (completed, cancelled, expired, no-show, unconfirmed, declined) or on block; audited `mentorship.contact_shared` / `withdrawn` (no value in the audit).
  - **Admin flag warning:** P2.1 admin flags API adds a computed warning when `mentors` is enabled for an audience (everyone/cohort/role) that doesn't also have `messaging`; S06 of P2.1's Flags page shows it (small UI addition here).
  - Web: accept/confirm dialog step "How will you coordinate?" (allow messaging for this mentorship / share a contact with type picker and notice); request page shows the other party's shared contact and a withdraw button for your own; conversation banner "Messaging allowed for this mentorship" with "Withdraw".
  - Privacy: contacts never exported to the other party; the sharer's export includes contacts they shared while active (normally none after closing); erasure deletes rows.
- **Excluded:** reusable profile contacts (not built).
- **Edge cases:** contact withdrawn after scheduling → if no other channel remains, both see "No way to coordinate — add a channel or cancel"; exception granted then the other person blocks → block wins.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `channel.ts` + gating hooks | New | 70 |
| Messaging exception (API + P2.3 integration) | New/modified | 80 |
| Contact sharing service + routes + erase-on-close | New | 110 |
| Admin flag warning (API + UI) | Modified | 50 |
| Web coordination step, contact display, banner, strings | New | 110 |
| **Total** | | **~420** |

**6. Steps:** channel tests → gating → exception tests → exception → contact tests (validation, visibility, erase) → contacts → flag warning → web → E2E.

**7. Testing plan:** accept blocked with `COORDINATION_CHANNEL_REQUIRED` when neither channel exists; exception overrides "Nobody" for that conversation only and ends at close (old messages readable, new ones follow settings); exception can't override a missing `messaging` flag; contact types validated (phone E.164, Telegram format, email = account email); contact visible only to the other party; never in notifications/emails/.ics; withdrawn and erased at close/block; audit has no value; admin flags page warns on misaligned cohorts; E2E: mentor with "Nobody" accepts by sharing a Telegram username → builder sees it → session completes → contact gone.

**8. Acceptance criteria:** no session is scheduled without a coordination channel, and shared contacts stay private and temporary.

**9. Dependencies:** S03, S04, P2.1, P2.3. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S02 ──▶ S03 ──▶ S04 ──▶ S05
  └──▶ S06 (after S02)        └──▶ S07 (after S05)
```

**Order:** S01 → S02 → S03 and S06 in parallel → S04 → S05 and S08 in parallel → S07 (UC-06 E2E needs S08 when a party uses "Nobody").
**Critical path:** S01 → S02 → S03 → S04 → S05 → S07.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| SUP-01 | S01, S02, S06 | profile validation; directory listing |
| SUP-02 | S02, S03, S04, S07 | request → propose → confirm → scheduled; capacity; blocks |
| UC-06 | S07 | E2E |
| UI-01 | S06 | nav flag |
| TRS-01 | S05 | mentor conduct reason |
| PRIV-01/02 | S05 | retention, export, erase |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S02 |
| T3 | S03, S04 |
| T4 | S02 |
| T5 | S05 |
| T6 | S06, S07 |
| T7 | S05 |

| Plan test | Slice |
|---|---|
| Mentor profile validated and in the directory | S01, S02 |
| Request → notified → propose → confirm → scheduled | S03, S05 |
| At capacity → 409 (listed with label instead of hidden — your decision) | S02, S03 |
| Blocked builder → 404 | S03 |
| E2E UC-06 | S07 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `canHelpWith` vocabulary | S01 | P1.3 profile tags (same list), P3.11 AI |
| `capacity.ts`, `CapacityQuery` | S02 | P3.x AI Mentor human-mentor suggestions |
| Directory query (fair shuffle, best match) | S02 | P3.11/P3.12 AI suggestions |
| Conversation `context` (mentorship) | S04 | Later contextual conversations |
| `.ics` generator | S04 | P3.3 challenge deadlines, P3.4 tracker |
| Rating aggregates with threshold | S04 | — |

**Boundaries / backlog:**
- **Backlog:** paid mentoring (legal review); reschedule action; public reviews (not planned).
- **Counsel review list:** 2-year retention of mentorship records.
- **P3.11/P3.12:** AI may suggest human mentors only via the directory query (same exclusions and fairness rules).

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~420 | Yes |
| S02 | ~450 | Yes |
| S03 | ~490 | Yes |
| S04 | ~430 | Yes |
| S05 | ~430 | Yes |
| S06 | ~440 | Yes |
| S07 | ~480 | Yes |
| S08 | ~420 | Yes |
| **Total** | **~3,560** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: self-declared mentors (verified, good standing, 14-day account), members-only directory, profile fields and limits, pause, admin removal, "Mentor conduct" reason, free mentorship (paid backlog), org affiliation display.
- D-b: capacity by hours in the mentor's month + open cap 5; at-capacity listed with label; 14-day expiry; builder open cap 3.
- D-c: mentorship conversation with header and dual time zones; privacy-safe `.ics`; block cancels sessions.
- D-d: limits (3 open, 5 per 7 days, one per pair), cancellation incl. late label, completion/no-show by either side, 7-day unconfirmed, no-show signals, private ratings not used for ranking, aggregated admin outcomes.
- D-e: expertise = 1–5 `canHelpWith`, sectors = 0–5 sector codes.
- D-f: project summary snapshot rules (owner/admin for private projects, IP notice, fixed, deleted with request) and the team-only "Shared with mentors" panel.
- D-g: directory filters, fair per-viewer daily shuffle, "Best match", remembered filters, no protected attributes.
- D-h: ratings visible to mentors only as an aggregate after 3; admins see individual (audited); 2-year retention (counsel), export/erase rules.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-025 to D-030.

**Assumptions (please confirm or correct):**
- **A-1 (corrected):** removing a mentor cancels their open requests and upcoming sessions by default; the admin can untick "Cancel open requests" only for non-conduct reasons; affected builders get a neutral "This mentorship is no longer available" notice with no reason.
- **A-2 (confirmed):** "Best match for me" scores expertise against the viewer's interests and their projects' needs, and sectors against the viewer's and their projects' sectors; ties use the daily shuffle.
- **A-3 (confirmed):** pausing hides the profile and stops new requests; existing requests and sessions continue.
- **A-4 (corrected):** a session can't be scheduled without a way to coordinate. If either person can't be messaged (their "Nobody" request setting) and hasn't shared a contact, the accept/confirm step asks them to allow messaging for this mentorship only or share a contact; accepting is blocked until one channel exists. The exception overrides only the request setting, never the `messaging` feature flag (without the flag, a shared contact is the only channel). Details in PP2.9-S08.
- **A-5 (confirmed):** no reschedule action in R2; cancel and send a new request (late-cancellation label within 24 hours). "Reschedule" added to the backlog.

**Founder / counsel actions (added to the M0.4 legal readiness list, needed by P2.9):** confirm the `canHelpWith` list (PM0.4-S12); counsel review of the 2-year retention (PM0.4-S15); legal review before any paid mentoring (PM0.4-S16, "not before legal approval").

**Risks:**
- **R-1:** mentor supply may be low in the pilot; the fair shuffle spreads requests.
- **R-2:** off-platform payment requests by bad actors; mitigated by the scam detector, "Mentor conduct" reports and signals.
- **R-3:** no-show marking disputes; signals only, no automatic action.

**Gaps:** paid mentoring (backlog); reschedule (backlog); calendar sync.

**Unresolved questions:** none. A-1 to A-5 resolved on 2026-10-19 (A-4 added slice S08).

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every plan task T1–T7 mapped | Yes (§7) |
| Every plan test mapped | Yes (§7; capacity visibility changed by your decision) |
| SUP-01, SUP-02, UC-06, UI-01 covered | Yes |
| Earlier commitments (P1.3–P1.13, P2.1–P2.4, P2.8) covered | Yes (§1) |
| Your decisions D-a to D-h reflected | Yes |
| Decision log updated | Yes (D-025 – D-030) |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; paid mentoring, video, public ratings excluded |
