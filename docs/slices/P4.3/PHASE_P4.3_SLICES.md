# Phase P4.3 — External tool connectors: implementation and readiness slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §8 "P4.3 — External tool connectors" (tasks T1–T6).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026), AI-28, AI-19.
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.16/`, `P4.1/`, `P4.2/` (planned, **not built**).
**Slice ID format:** `PP4.3-Sxx`.
**Format:** mixed — code slices use the normal template; the go-live slice uses the adapted readiness template; slices S07–S09 are **planned, not built**, with build triggers (as in P3.7).
**Status:** planning only. No code has been written.

---

## 1. Phase P4.3 scope summary

**Objective (from the plan, refined by your decisions):** a connector framework with a secure token vault, and a first connector — **Google Calendar, write-only** — that creates private, neutrally titled events in a dedicated "AyoungVest" calendar, either from the user's own "Add to my Google Calendar" taps or from Mentor proposals approved through the P3.14 card. Changes in AyoungVest are never pushed silently: the user is asked before an event is updated or deleted. GitHub, Figma and calendar free/busy reads are planned, not built.

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P3.14 | Tool registry, per-item approval cards with nonce, activity log and undo, AI labels; property test "no visible action without approval" | S03 |
| P2.5 | Google sign-in stays minimal-scope; calendar consent separate | S02 |
| P2.9 | Mentorship sessions, privacy-safe `.ics` for the other party | S03, S04 |
| P3.13 | Check-in cadence, Journey Plan steps | S03, S04 |
| P2.7 / P1.10 | Saved opportunities and deadlines | S03, S04 |
| P2.2 | Notification registry, quiet hours | S04 |
| P1.12 | Export and erasure adapters | S01 |
| P2.1 | Flags, cohorts, kill switches | S01, S06 |

**Requirements covered:** AI-28 (Google Calendar), AI-19 (approvals for external writes), PRIV-01/02, SEC-01/03 (tokens).

**Your decisions for this phase (2026-10-19):**

- **Providers:** **Google Calendar only** in the first release; framework ready for GitHub and Figma as planned-not-built slices with build triggers. **Calendar access is a separate, optional consent (incremental authorization)**, never piggybacking on Google sign-in (stays minimal per P2.5). **Narrowest scope possible — preferably creating events only in a dedicated "AyoungVest" calendar; never read the user's other events.** **Google OAuth app verification** (weeks) on the M0.4 list with lead time. **Refresh tokens encrypted at rest, separate from sign-in data, revoked on disconnect or account deletion.**
- **Reads:** **write-only** in this release. **Planned-not-built item:** opt-in "Let the Mentor see when I'm busy" (free/busy only, no titles or attendees, untrusted input, never stored in memory), built only if users ask, with a separate consent and scope review.
- **Approvals:** every external write (create, update, delete) by the Mentor needs a per-item P3.14 approval card; undo from the activity log where possible. **A recurring event (e.g. weekly check-ins) is one item: one approval creates the series; changing or deleting the series needs a new approval.** **Events never include attendees in the first release** — the other mentorship party uses their own `.ics` or their own connection. **The card shows the exact calendar, title, time and time zone.**
- **Tokens and lifecycle:** AES-256-GCM with a key from the secret manager (separate from other keys); least-privilege scopes at connect time; refresh tokens rotated; revoke at the provider and delete on disconnect, account deletion or 6 months unused; never in logs, prompts, exports or error reports. **Notify the user 14 days before an inactivity revoke.** **Settings shows each connection's scopes, connection date and last use, with Disconnect.** **Key rotation re-encrypts stored tokens in the background.** **A failed refresh marks the connection "Needs reconnecting" and never retries in a loop.**
- **Who writes:** the Mentor via approval cards (check-ins, plan steps, mentorship sessions, opportunity deadlines) and users via **"Add to my Google Calendar"** on a check-in schedule, mentorship session or saved opportunity deadline (confirmation instead of an AI card). **The buttons work for users who haven't consented to the AI Mentor.** **User-created events carry no AI label; Mentor-proposed events note "Created via AI Mentor" in the description.** **Duplicate protection: the same session or deadline isn't added twice; the button changes to "In your calendar".**
- **Content:** neutral titles — "AyoungVest check-in", "AyoungVest mentorship session", **"AyoungVest deadline"**; the opportunity name or topic only if the user ticks **"Show details in the title"**; description holds only a link back to AyoungVest that **requires sign-in to see details**; **events marked "private" visibility by default**; reminders use the calendar's default.
- **Changes:** AyoungVest tracks the events it created; a change shows **"Update your calendar event?"** (approval for Mentor-originated, confirmation for user-created); never updated or deleted silently; events the user deleted in Google stay deleted. **Pending update cards also appear as in-app notifications (time-sensitive ones like a moved session go out right away, respecting quiet hours for push and email).** **An update card stays valid until the event's time, then is dropped.** **A cancelled session's card defaults to "Delete event" with "Keep it".** **Ignored updates show "Your calendar may be out of date" on that item.**
- **Rollout:** flag **`connectors`** (not `ai_connectors`) for consenting pilot cohorts, then public after Google verification and 30 days without a security or approval incident; per-provider switch `connector_google_calendar`; web and apps; **Mentor-proposed events also stay behind the AI flags**; kill switch disables all connector actions instantly — **it doesn't delete existing events or tokens; users can still disconnect in Settings**; each go-live in the decision log; external security review of the OAuth flow and token vault in the R4 pen-test scope. **Keep the pilot under Google's test-user limit while verification is pending, and explain the "unverified app" screen to pilot users beforehand.**

**Out of scope:** reads of any external data; GitHub, Figma (planned, not built); attendees/invitations.

---

## 2. Decomposition principles and methodology

**Code slices (S01–S05):** one cohesive capability each at 300–500 production LOC. Provider calls tested against a fake Google Calendar server; property tests extended from P3.14.

**Readiness slice (S06):** verification, security review and go-live.

**Planned, not built (S07–S09):** scope, build trigger and dependencies only.

**Owner roles:** Founder; Technical lead; Developer; Counsel; External security tester; Designer/UX lead.

---

## 3. Slice overview

| Slice ID | Type | Feature / deliverable | Dependencies | Estimate | Main deliverable |
|---|---|---|---|---|---|
| PP4.3-S01 | Code | Connector framework and token vault | P1.12, P2.1 | ~450 LOC | `Connector` port, `connector_accounts`, separate encryption key and rotation, refresh handling, revoke on disconnect/erasure/inactivity with 14-day notice, redaction, privacy adapters, flags. |
| PP4.3-S02 | Code | Google Calendar OAuth and adapter | S01, P2.5 | ~420 LOC | Incremental consent, narrowest scope, dedicated "AyoungVest" calendar, private events without attendees, recurring series, create/update/delete, event tracking, user-deleted detection. |
| PP4.3-S03 | Code | Calendar actions: user buttons and Mentor tool | S02, P3.14 | ~450 LOC | Neutral event builder, details opt-in, sign-in link, AI note, duplicate protection, user confirmation, `calendar.create_event` with approval, series as one item, activity log and undo. |
| PP4.3-S04 | Code | Change detection and update cards | S03, P2.2 | ~380 LOC | Source change listeners, update/delete cards (approval or confirmation), validity until event time, notifications with quiet hours, cancel defaults, out-of-date note. |
| PP4.3-S05 | Code | Web connections, buttons and cards | S01–S04 | ~420 LOC | Connections settings, connect explainer (incl. unverified-app note), "Add to my Google Calendar"/"In your calendar", confirmation sheet, card details, update cards, out-of-date note. |
| PP4.3-S06 | Readiness | Verification, security review and go-live | S01–S05 | ~3–4 pd + external | Google verification (PM0.4-S39), security review (PM0.4-S40), pilot under test-user limit, 30-day log, go-live records. |
| PP4.3-S07 | Planned, not built | "Let the Mentor see when I'm busy" (free/busy) | S02 | ~350 LOC (est.) | Build trigger only. |
| PP4.3-S08 | Planned, not built | GitHub connector (issues from the MVP backlog) | S01, P3.14 | ~450 LOC (est.) | Build trigger only. |
| PP4.3-S09 | Planned, not built | Figma connector (read-only file links) | S01 | ~300 LOC (est.) | Build trigger only. |

---

## 4. Shared definitions

- `connector_accounts`: `id`, `user_id`, `provider`, `scopes` text[], `access_token_enc`, `refresh_token_enc`, `key_version`, `status` `{ active, needs_reconnect, revoked }`, `external_calendar_id?`, `connected_at`, `last_used_at`, `inactivity_notice_sent_at?`, `revoked_at?`. Separate table and key from sign-in (`oauth_identities`, P2.5).
- `connector_events`: `id`, `account_id`, `source_type` `{ checkin_series, mentorship_session, opportunity_deadline, plan_step }`, `source_id`, `provider_event_id`, `origin` `{ user, mentor }`, `show_details` bool, `recurring` bool, `snapshot` Json (title, start, end, tz, rrule), `status` `{ active, deleted_by_user, deleted }`, `out_of_date` bool, timestamps; UNIQUE (`account_id`, `source_type`, `source_id`).
- Effect class `external_write` added to the P3.14 registry: always requires an approval card.
- Flags: `connectors` (pilot cohorts) and `connectors_public` (A-3); provider switch `connector_google_calendar`; Mentor tool also requires `ai_mentor` + `ai_agent`.

---

## 5. Code slices

### PP4.3-S01 — Connector framework and token vault

**1. Identity**
- **Feature:** a provider-neutral `Connector` port and a token vault that stores encrypted tokens separately from sign-in data with its own key and background re-encryption on rotation; refreshes tokens without loops; revokes at the provider and deletes on disconnect, account deletion or 6 months unused (with a 14-day notice); keeps tokens out of logs, prompts, exports and error reports.
- **Value:** AI-28 foundation; plan T1, T5, T6.

**2. Traceability:** SRS AI-28, SEC-01/03, PRIV-01; plan T1, T5, T6; test "tokens absent from logs and prompts".

**3. Scope**
- **Included:** `modules/connectors/{domain,application,infrastructure,http}`; `Connector` interface (`authorizeUrl`, `exchangeCode`, `refresh`, `revoke`, provider-specific actions); `TokenVault` (AES-256-GCM, `CONNECTOR_TOKEN_KEY_<v>` from the secret manager, `key_version` per row; rotation job re-encrypts rows in batches); `getAccessToken(accountId)` (refresh when expired; refresh rotation stored; failure → `needs_reconnect`, notify once, no retry loop); `DELETE /me/connectors/:id { removeEvents?: boolean }` (default false; if true, AyoungVest deletes the events it created via the provider **using the token before it's revoked** — best effort, failures listed to the user; then revoke at provider, delete tokens and event mappings — A-5; remaining events stay in Google and the user is told); inactivity job: 6 months since `last_used_at` → notice at day −14 ("Your Google Calendar connection will be removed; reconnect any time") → revoke and delete; account deletion (P1.12 erasure) revokes and deletes; export: provider, scopes, dates — never tokens; log/Sentry redaction for token fields and `Authorization` headers; tokens never passed to the agent runtime (tools receive an opaque account id); flags (§4) + kill switch (disables actions, keeps tokens/events).
- **Excluded:** Google specifics (S02).
- **Edge cases:** provider revoke call fails → tokens still deleted locally, retry revoke later (bounded, 3 attempts).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Port + migration + classification | New | 80 |
| `TokenVault` + key rotation job | New | 120 |
| Refresh/needs-reconnect logic | New | 70 |
| Disconnect, inactivity job, erasure/export adapters | New | 130 |
| Redaction + flags | New/modified | 50 |
| **Total** | | **~450** |

**6. Steps:** vault tests (encrypt/decrypt, rotation) → refresh → disconnect/revoke → inactivity → privacy → redaction.

**7. Testing plan:** tokens encrypted at rest and decryptable only with the right key version; rotation re-encrypts all rows; refresh failure → `needs_reconnect`, no second attempt until reconnect; disconnect revokes and deletes; disconnect with `removeEvents` deletes created events before revoking (fake server sees deletes, then revoke), default leaves them; inactivity notice at day −14 then revoke; erasure revokes; export has no tokens; log and Sentry fixtures contain no token strings; kill switch → actions refused, tokens kept.

**8. Acceptance criteria:** connector tokens are protected, short-lived in use and removed when no longer needed.

**9. Dependencies:** P1.12, P2.1, P1.2. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP4.3-S02 — Google Calendar OAuth and adapter

**1. Identity**
- **Feature:** a separate, optional Google Calendar consent (incremental authorization) with the narrowest scope; on connect, a dedicated "AyoungVest" calendar is created; the adapter creates, updates and deletes private events without attendees (single or recurring) only in that calendar and tracks them; events deleted by the user in Google are detected and not recreated.
- **Value:** plan T2.

**2. Traceability:** plan T2; P2.5 Google sign-in boundary; PM0.4-S39.

**3. Scope**
- **Included:** `GET /me/connectors/google-calendar/connect` → OAuth with PKCE, `state` bound to session, `include_granted_scopes=false`, separate OAuth client config from sign-in, scope `calendar.app.created` (A-1; if Google doesn't accept it, fallback `calendar.events` only after founder approval, recorded in the decision log, with writes restricted in code to the AyoungVest calendar); callback → `exchangeCode` → vault; create secondary calendar "AyoungVest" (store `external_calendar_id`); adapter: `createEvent({ title, description, start, end, timeZone, rrule?, visibility: 'private' })` (no attendees accepted — type-level), `updateEvent`, `deleteEvent`; 404/410 on update/delete → `deleted_by_user` (never recreate); calendar deleted by user → recreate only on the next user-initiated add after explaining (A-7); `last_used_at` updated on each call; rate-limit/backoff on 429/5xx (bounded); fake Google server for tests.
- **Excluded:** event content rules (S03).
- **Edge cases:** user denies consent → back to settings with "Not connected"; scope narrower than requested → connection refused with explanation.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| OAuth connect/callback (PKCE, state) | New | 120 |
| Calendar creation + adapter CRUD | New | 170 |
| Deleted-by-user detection + backoff | New | 70 |
| Fake Google server helpers (tooling, excl.) | — | — |
| Config/strings | Modified | 60 |
| **Total** | | **~420** |

**6. Steps:** fake server → OAuth tests → calendar creation → CRUD → deletion detection.

**7. Testing plan:** consent is separate from sign-in (sign-in scopes unchanged); state mismatch → 400; calendar created once; events private with no attendees (attempt to add attendees fails at type/test level); recurring rrule stored; 404 on update → `deleted_by_user`, not recreated; 429 backoff bounded.

**8. Acceptance criteria:** AyoungVest can only write to its own calendar, and only privately.

**9. Dependencies:** S01, P2.5. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP4.3-S03 — Calendar actions: user buttons and Mentor tool

**1. Identity**
- **Feature:** an event builder produces neutral titles ("AyoungVest check-in", "AyoungVest mentorship session", "AyoungVest deadline"), optional details in the title, a sign-in-protected link and — for Mentor-proposed events — "Created via AI Mentor"; users add events with a confirmation; the Mentor's `calendar.create_event` tool always needs an approval card showing calendar, title, time and zone; a recurring series is one item; duplicates are prevented; activity log and undo.
- **Value:** AI-28, AI-19; plan T3.

**2. Traceability:** plan T3; P3.14 registry and approvals; test "approval required for every external write (property test extended)".

**3. Scope**
- **Included:** `CalendarEventBuilder` (source → title/description/start/end/tz/rrule; time zone from the user's profile — A-6; deadline events convert from the listing's own time zone, and the card/confirmation shows both when they differ; description: link `https://…/c/<opaque>` resolving after sign-in only, plus "Created via AI Mentor" when `origin = mentor`); user path: `POST /me/calendar-events { sourceType, sourceId, showDetails }` → preview → confirm → create (flag `connectors` only; no AI consent needed); Mentor path: tool `calendar.create_event` (effect `external_write`; card shows calendar "AyoungVest", title, start/end, time zone, recurrence; "Show details in the title" toggle; P3.14 nonce; requires AI flags); recurring check-in series = one item; duplicate guard via UNIQUE (`account_id`, `source_type`, `source_id`) → "In your calendar"; activity log entries for both paths; undo = delete the created event (pressing Undo is the user's own explicit action, so no extra card within the P3.14 undo window; logged — A-8); property test extended: no `external_write` without an approval event; mentorship sessions: only the requesting user's own calendar — the other party gets `.ics` (P2.9) or adds via their own connection.
- **Excluded:** change sync (S04).
- **Edge cases:** connection `needs_reconnect` → card/button shows "Reconnect Google Calendar" instead.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `CalendarEventBuilder` + sign-in link resolver | New | 120 |
| User add flow (preview/confirm/dup guard) | New | 100 |
| Mentor tool + approval card payload | New | 110 |
| Activity log + undo | Modified | 60 |
| Property test extension helpers (tests excl.) | — | — |
| Strings | Modified | 60 |
| **Total** | | **~450** |

**6. Steps:** builder tests → user flow → tool → property test → undo.

**7. Testing plan:** titles neutral by default; details only with toggle; description contains only the sign-in link (+ AI note for Mentor); link without sign-in shows nothing; second add of the same session → "In your calendar"; user without AI consent can add via button; Mentor tool without approval → never executes (property test); recurring series created once per approval; undo deletes the event without a card and is logged; deadline in a listing time zone different from the user's → card shows both.

**8. Acceptance criteria:** events are private, minimal and created only by the user's action or approval.

**9. Dependencies:** S02, P3.14, P2.9, P3.13, P1.10. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP4.3-S04 — Change detection and update cards

**1. Identity**
- **Feature:** when a tracked source changes (session moved or cancelled, deadline changed, check-in cadence changed), AyoungVest proposes "Update your calendar event?" — an approval card for Mentor-originated events, a confirmation for user-created ones — valid until the event's time, delivered as an in-app notification (time-sensitive ones sent right away within quiet-hours rules); cancelled sessions default to "Delete event" with "Keep it"; ignored updates mark the item "Your calendar may be out of date".
- **Value:** AI-28 with no silent writes.

**2. Traceability:** P2.2 notifications/quiet hours; P3.14 approvals; P2.9, P3.13, P2.7 source events.

**3. Scope**
- **Included:** outbox listeners: `mentorship.session_rescheduled|cancelled`, `opportunity.deadline_changed`, `checkin.schedule_changed`, `plan.step_due_changed` → for each `connector_events` row (status active) create `calendar_update_proposals` (`id`, `connector_event_id`, `kind` `{ update, delete }`, `new_snapshot`, `expires_at` = event start, `status`); notification type `calendar.update_pending` (in-app always; push/email immediately for sessions within 48 h, respecting quiet hours; others in digest); accept → update/delete via adapter (approval with nonce for `origin = mentor`; confirmation for user); cancelled session → default action delete, alternative keep; expiry → dropped and `out_of_date = true`; ignored/declined → `out_of_date = true` shown on the source item; later proposals supersede earlier pending ones for the same event; `deleted_by_user` events never get proposals.
- **Excluded:** UI (S05).
- **Edge cases:** source changes twice quickly → only the latest proposal pending.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Listeners + proposal model | New | 120 |
| Accept/decline/expiry flows | New | 110 |
| Notification type + routing | Modified | 70 |
| Out-of-date marking + supersede | New | 50 |
| Strings | Modified | 30 |
| **Total** | | **~380** |

**6. Steps:** listener tests → proposals → flows → notifications → expiry.

**7. Testing plan:** moved session → proposal + immediate push outside quiet hours, deferred inside; Mentor-origin proposal requires approval nonce; user-origin requires confirmation only; cancel → default delete, keep works; expiry at event start → dropped + out-of-date; user-deleted event → no proposal; two changes → one pending.

**8. Acceptance criteria:** calendars change only when the user says so, and stale events are flagged.

**9. Dependencies:** S03, P2.2, P2.9, P3.13, P2.7. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP4.3-S05 — Web connections, buttons and cards

**1. Identity**
- **Feature:** a Connections section in Settings (scopes, connection date, last use, status, Disconnect, Reconnect); a connect explainer (what AyoungVest can and can't do, unverified-app note during the pilot); "Add to my Google Calendar" / "In your calendar" buttons with a confirmation sheet and details toggle; approval card details; update cards; "Your calendar may be out of date" note.
- **Value:** plan T4.

**2. Traceability:** plan T4; S01–S04 contracts.

**3. Scope**
- **Included:** `ConnectionsSettings` (per connection: provider, scopes in plain words, connected on, last used, status badge "Needs reconnecting", Disconnect with confirmation offering "Also remove AyoungVest events from my Google Calendar" (default off) and explaining that otherwise events stay in Google); `ConnectGoogleCalendarSheet` (write-only, own "AyoungVest" calendar, private events, no reading other events; pilot-only note explaining Google's "unverified app" screen); `AddToCalendarButton` on check-in schedule, mentorship session and saved opportunity deadline (states: connect, add, in your calendar, reconnect); `CalendarConfirmSheet` (calendar, title, time, zone, recurrence, "Show details in the title"); approval card renderer for `calendar.create_event` (P3.14 card extension); `CalendarUpdateCard` (update/delete, defaults, keep); `OutOfDateNote`; strings (en/am/om); a11y.
- **Excluded:** API.
- **Edge cases:** flag off → buttons hidden; kill switch → buttons disabled with "Temporarily unavailable".

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `ConnectionsSettings` + connect sheet | New | 140 |
| `AddToCalendarButton` + confirm sheet | New | 120 |
| Approval and update card renderers | New | 100 |
| Out-of-date note + strings | New/modified | 60 |
| **Total** | | **~420** |

**6. Steps:** component tests → settings → buttons → cards → E2E with fake Google.

**7. Testing plan:** E2E: connect (fake OAuth) → add a mentorship session → event private with neutral title → button shows "In your calendar"; Mentor proposes weekly check-ins → card shows details → approve → series created; session moved → update card → accept; ignore → out-of-date note; disconnect → status gone, explanation shown; axe passes.

**8. Acceptance criteria:** users can see, control and remove connections and every calendar write.

**9. Dependencies:** S01–S04, P3.14 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Readiness slice

### PP4.3-S06 — Verification, security review and go-live

- **Deliverables:** Google OAuth app verification submitted and approved for the chosen scope (PM0.4-S39), privacy policy and homepage requirements met; external security review of the OAuth flow, token vault, key rotation and redaction (PM0.4-S40); pilot cohort kept under Google's test-user limit while verification is pending, with a pre-pilot explanation of the "unverified app" screen; Privacy Notice section on connectors (counsel); kill switch tested (actions off, tokens and events kept, disconnect still works); 30-day incident log (security or approval incidents); go-live records (pilot, public) as decision-log rows.
- **Owner:** Founder; Technical lead; Counsel; External security tester.
- **Effort:** ~3–4 pd + verification lead time + external review.
- **Pass/fail:** public = verification approved, security review with no open critical/high, 30 days without a security or approval incident. Not waivable for security and privacy items.
- **Evidence:** `docs/launch/r4/connectors.md`.

---

## 7. Planned, not built

### PP4.3-S07 — "Let the Mentor see when I'm busy" (free/busy)
- **Scope:** opt-in, separate consent and scope review; free/busy only (no titles, attendees or details); result treated as untrusted input; never stored in Mentor memory; used only to suggest times.
- **Build trigger:** ≥ 30 distinct users ask through in-app feedback, or a partner organization asks in writing (e.g. for its cohort), and the founder approves (A-2); scope review and Google verification update done.
- **Dependencies:** S02; PM0.4-S39 (scope change).

### PP4.3-S08 — GitHub connector
- **Scope:** create issues from the MVP backlog in a repo the user picks; effect `external_write` (visible to others) → approval per item; least-privilege scopes.
- **Build trigger:** A-2.
- **Dependencies:** S01, P3.14.

### PP4.3-S09 — Figma connector
- **Scope:** read-only file links attached to Lab documents; no file content to the LLM without a separate consent.
- **Build trigger:** A-2.
- **Dependencies:** S01.

---

## 8. Dependency graph and parallel order

```
S01 ──▶ S02 ──▶ S03 ──▶ S04 ──▶ S05 ──▶ S06
(S07–S09 planned, not built)
```

**Order:** S01 → S02 → S03 → S04 → S05 → S06 (Google verification submitted as early as S02 is testable).

---

## 9. Requirement-to-slice traceability matrix

| Requirement / test | Slice(s) |
|---|---|
| AI-28 connector framework | S01 |
| AI-28 Google Calendar | S02, S03 |
| AI-19 approval for every external write (property test extended) | S03, S04 |
| Revoked connector → tools unavailable | S01, S03 |
| Tokens absent from logs and prompts | S01 |
| PRIV erasure of tokens | S01 |
| Flag | S01, S06 |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S02 |
| T3 | S03, S04 |
| T4 | S05 |
| T5 | S01 |
| T6 | S01, S06 |

---

## 10. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `Connector` port + `TokenVault` | S01 | S07–S09, future connectors |
| `external_write` effect class | S03 | All future connector tools |
| Calendar update proposals | S04 | Future sync features |

---

## 11. LOC and effort summary

| Slice | Estimate | In 300–500? |
|---|---|---|
| S01 | ~450 LOC | Yes |
| S02 | ~420 LOC | Yes |
| S03 | ~450 LOC | Yes |
| S04 | ~380 LOC | Yes |
| S05 | ~420 LOC | Yes |
| S06 | ~3–4 pd + external | Readiness |
| **Total code (built)** | **~2,120 LOC** | |

---

## 12. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: Google Calendar only; separate incremental consent; narrowest scope in a dedicated calendar; verification on M0.4; tokens separate and revoked.
- D-b: write-only; free/busy planned, not built.
- D-c: approval for every Mentor external write; series as one item; no attendees; card details.
- D-d: token lifecycle with 14-day notice, settings details, key rotation, no refresh loops.
- D-e: Mentor proposals + user buttons (no AI consent needed for buttons), AI note only on Mentor events, duplicate protection.
- D-f: neutral titles incl. "AyoungVest deadline", details opt-in, sign-in link, private visibility.
- D-g: ask before updating; notifications; validity until event time; cancel defaults; out-of-date note.
- D-h: `connectors` flag, per-provider switch, AI flags for Mentor events, test-user limit and unverified-app explanation, kill switch keeps data.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-128 to D-136.

**M0.4 list:** new PM0.4-S39 (Google OAuth app verification for calendar scopes) and PM0.4-S40 (R4 external security review of connectors).

**Assumptions — answered by you (2026-10-19):**
- **A-1 (confirmed):** scope `calendar.app.created`; fallback `calendar.events` only after your approval, writes restricted to the AyoungVest calendar; **the fallback decision is recorded in the decision log if it happens.**
- **A-2 (confirmed, extended):** build trigger for S07–S09: ≥ 30 distinct users ask through in-app feedback, **or a written request from a partner organization (e.g. an incubator asking for GitHub for its cohort)**, plus your approval.
- **A-3 (confirmed):** `connectors` (pilot cohorts) and `connectors_public`.
- **A-4 (confirmed):** Mentor creation cards keep the P3.14 24 h validity; update cards last until the event's time.
- **A-5 (confirmed, extended):** on disconnect, event mappings are deleted and update cards stop; **before disconnecting, the user is offered "Also remove AyoungVest events from my Google Calendar" (default off), done with the token before it's revoked**; otherwise events stay (user told).
- **A-6 (confirmed, extended):** events use the user's profile time zone; **deadline events convert from the listing's own time zone, and the card shows both when they differ.**
- **A-7 (confirmed):** a deleted "AyoungVest" calendar is recreated only on the next add, after a notice.
- **A-8 (confirmed):** pressing Undo is the user's own explicit action, so no extra card is needed; it's logged.

**Risks:**
- **R-1:** Google verification delay; pilot under the test-user limit.
- **R-2:** token leakage; separate key, rotation, redaction and external review.
- **R-3:** stale events; update cards and out-of-date note.

**Unresolved questions:** none.

---

## 13. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T6 mapped | Yes (§9) |
| Plan tests mapped | Yes (S01, S03) |
| AI-28 covered (first provider) | Yes |
| Provider decision resolved | Yes (Google Calendar; others planned) |
| Your decisions D-a to D-h reflected | Yes |
| Decision log updated | Yes (D-128 – D-136) |
| M0.4 list updated | Yes (S39, S40) |
| Code slices 300–500 LOC | Yes (§11) |
| Valid dependency order | Yes (§8) |
| No scope leakage | Yes; reads, GitHub, Figma planned only |
