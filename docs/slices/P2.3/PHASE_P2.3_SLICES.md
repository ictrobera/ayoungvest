# Phase P2.3 — Realtime gateway and direct messaging: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §6 "P2.3 — Realtime gateway and direct messaging" (tasks T1–T8).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/`, `P2.2/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP2.3-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P2.3 scope summary

**Objective (from the plan, refined by your decisions):** verified members exchange 1:1 messages in real time. A message to a non-connection becomes a request that the recipient can accept, ignore or block; the sender can't send again until it's accepted. New requests are limited to 10 per day. Notifications are delivered in real time with a polling fallback. Messages can be reported, deleted by the sender within 15 minutes, and erased on account deletion.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| NET-10 | "A direct message to a connection is delivered in real time; a message to a non-connection arrives as a message request the recipient can accept, ignore or block." + SRS scenario (Hana → Dawit) | S01, S03–S05, S09, S10 |
| NET-11 (part) | "Text, links … and show read status." | S01 (text, safe links), S04 (read pointer stored; display in P2.4). Attachments and read display in P2.4 |
| NET-12 | "Limit new message requests to 10 per member per day." | S01, S04 |
| COM-02 | "Real-time features (messages, notifications) use secure websockets and fall back to polling." | S02, S06, S08 |
| NOT-01 (R2) | Notifications for messages | S06 |
| ACC-03 | Unverified accounts can't act | S03 |
| TRS-01, TRS-02 | Reports; blocks stop messaging | S03, S05, S07, S10 |
| §5.2 / PRIV-02 | Message retention and erasure | S05, S07 |
| MNT-02 | Message bodies never logged | S02, S07 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.4 | Realtime replaces the 60 s polling cadence while connected; `registerNotificationHandler` | S06, S08 |
| P1.5 | `ConnectionQuery`, `BlockQuery`, `socialAction()` guard, `VerifyEmailPrompt`; 90-day silent cooldown pattern | S03, S05, S10 |
| P1.8 | Link sanitizer (`packages/shared/src/content`) | S01, S09 |
| P1.11 | Enable the `message` report target; UC-08 message variant | S07 |
| P1.12 | Retention rule for messages; erase/export adapters (coverage test); holds | S07 |
| M0.2 | Socket.IO Redis adapter; `message` rate-limit policy | S02, S04 |
| M0.3 | Socket proxying (plan: `/socket.io/*` rewrite) — replaced by direct connection with a socket token (your decision) | S02, S08 |
| P2.1 | `messaging` flag on every route; nav item `flag` | S03–S10 |
| P2.2 | Messages rows (requests email on; new messages email off), digest without message text | S06 |
| P1.14 | CSP `connect-src` for the api host; authz matrix entries | S02, S08 |

**Your decisions for this phase (2026-10-18):**

- **Who can message:** the sender must be verified and able to view the recipient's profile (P1.3 visibility, blocks, suspended/deleted excluded). Connections → active conversation; non-connections → request. Recipient setting **"Who can send me message requests: Everyone / Nobody (connections only)"**, default Everyone. Staff have no special DM powers. **Eligibility is re-checked on every send**; a later block, suspension or visibility change makes sending fail with a neutral error. "Nobody" shows the sender the same neutral "can't message this person" message used for blocks. Pending requests already sent stay pending.
- **Messaging flag:** both sides must have `messaging`. The profile API returns `canMessage`, and it's checked on every send. Recipients without the flag get no notifications. If the flag is later removed for someone, their conversations are hidden but not deleted, and the other side sees "This person can't receive messages right now".
- **Eligibility cache:** live checks with a 30 s per-pair cache, cleared immediately by block, suspension, visibility/setting change or flag change events. If an event is missed, the 30 s expiry is the fallback. A block stops sending immediately (test).
- **Ignored requests:** move to an **Ignored** tab, where the recipient can still accept or block for 90 days; then the conversation is deleted. The sender's view is unchanged and they still can't send more. After the 90-day deletion the sender may send one new request (matching the P1.5 90-day silent cooldown), still subject to the daily cap. A duplicate request is rejected while one is pending or ignored. If the two connect, the conversation moves to the recipient's main inbox without a notification. Blocking from the Ignored tab is a normal block.
- **Notifications:** `message.received` is grouped per conversation while unread and isn't created while the recipient has that conversation open. Presence uses a short-TTL heartbeat (30 s), and if presence is unknown the notification is created. Muted, blocked or ended conversations create none. Opening the conversation marks existing message notifications read. `message.request_accepted` goes to the sender in-app (email off), grouped with other message notifications for that conversation, and isn't sent if the sender is blocked or no longer has the flag. Ignore and block are silent. P2.2 rows: "Message requests" (email on) and "New messages" (email off), both non-urgent. Digests show the sender name and conversation link, never message text.
- **Account deletion (supersedes §5.2 wording):** the deleting user's sent message bodies are replaced with "Message deleted" and their name shows as "Former member". The other party's messages remain. Held or reported messages keep their body until the hold ends, then are erased. Conversations are hard-deleted once both sides have deleted them or their accounts. Erasure runs in the account-deletion job (idempotent), also removes attachments of erased messages from storage (P2.4), and clears them from search indexes. **Tasks:** record this in the plan's decision log and update SRS §5.2 to: "On account deletion, the user's sent message bodies are erased and shown as 'Message deleted'; the other party's messages remain; conversations are hard-deleted when both sides have deleted them or their accounts; held or reported messages are kept until the hold ends."
- **Report context:** the case freezes the reported message plus up to 5 messages before and 5 after (both parties) at report time. Messages deleted-for-everyone still inside their 30-day retention are included, marked "deleted by sender"; purged messages are not. The reporter's own "delete conversation for me" doesn't remove messages from the snapshot source. Moderators see only the snapshot, never the live conversation, and every snapshot view is audited. Attachments in the snapshot show file name and type only; opening one is a separate audited action. The snapshot is exempt from account-deletion erasure while the case is open, then follows P1.11 retention. Documented in the Privacy Notice. The reporter can block in the same step.
- **Socket transport:** a short-lived socket token — signed, 60 s expiry, single-use (`jti` stored in Redis), bound to user ID and session ID — fetched from `/api` through Vercel and passed in the handshake to `api.<domain>`. Every reconnect fetches a new token. The handshake enforces a strict Origin allow-list (staging and PR-preview origins via config). Logout, password change, suspension or session revoke disconnects all sockets for that session. Long-polling fallback uses the same host and token. CSP `connect-src` adds the api host (P1.14).
- **Per-message delete:** no editing in R2. Only the sender can delete their own message for everyone within 15 minutes (shown as "Message deleted" to both, pushed in real time). Deleted bodies are hidden from both but kept server-side for 30 days for moderation only, then purged. P2.4 attachments follow the same rule. After 15 minutes, only "delete conversation for me".
- **Content and limits:** plain text up to 5,000 characters; Unicode/Ethiopic and emoji; normalized to NFC; control and format characters (Unicode Cc, Cf — including zero-width) stripped; **422 if empty after cleanup or over 5,000 characters**. URLs become links through the P1.8 sanitizer (https/http only, `rel="nofollow noopener"`, external-link warning), **but in pending or ignored requests URLs render as plain text until the recipient accepts**. No mentions, markdown or link previews in R2. Rate-limit policy `message`: 30 per minute and 500 per day per user (config), on top of NET-12.
- **UI extras:** unread badge on the Messages nav item (conversations with unread messages; requests counted separately on the Requests tab); per-conversation mute (no notifications or badge count; messages still arrive); search conversations by the other person's name (server search; no message-content search). **Typing indicator deferred to the backlog.**

**Out of scope:** attachments, read-status display and scam warnings (P2.4); group conversations; editing; typing indicator (backlog); message-content search; push (P3.1); offline send queue (P3.1 uses `clientId`).

**Phase dependants:** P2.4 (attachments, read display, risk flags on messages, attachment purge follows the 30-day rule), P2.8 (organization messaging, if any), P3.1 (push, offline queue), P2.12 (enable `messaging` for pilot cohorts).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Data and rules → gateway → eligibility → conversation/message API → request lifecycle → notifications and fan-out → moderation/privacy/retention → web realtime → web messaging → web requests and settings. TDD with domain unit tests, integration tests with `socket.io-client` across two API instances (Redis adapter), log-capture tests, and two-browser-context E2E. `[SEC-01]` blocks on every route (member of the conversation, other member, visitor, staff without bypass).

**LOC methodology:** unchanged — production TS/TSX, `schema.prisma`, translation JSON count; tests, fixtures, generated SQL and docs excluded. All numbers are estimates.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP2.3-S01 | Messaging data model and domain rules | P1.5, P1.8, P2.1 | ~400 | Migration; conversation state machine; request rules; content normalization; delete window; eligibility policy (pure). |
| PP2.3-S02 | Realtime gateway and socket tokens | M0.2, P1.1 | ~450 | Socket.IO server + Redis adapter, single-use socket tokens, Origin allow-list, rooms, `RealtimePublisher`, session-revoke disconnects, presence heartbeat, payload redaction. |
| PP2.3-S03 | Messaging eligibility service and request setting | S01, P1.3, P1.5 | ~330 | `MessagingEligibility` with 30 s cache + event invalidation; `canMessage` on profiles; "who can send me requests" setting; neutral errors. |
| PP2.3-S04 | Conversation and message API | S01–S03 | ~480 | Create/send with `clientId` idempotency, NET-12 log, rate limits, lists and folders, pagination, read pointer, delete-for-everyone, delete for me, mute, search by name. |
| PP2.3-S05 | Request lifecycle and conversation retention jobs | S04 | ~360 | Accept/ignore/block, Ignored tab, 90-day purge and re-request, connect → inbox, flag-removal hiding, hard-delete when both deleted, 30-day deleted-body purge. |
| PP2.3-S06 | Message notifications and realtime fan-out | S02, S04, P2.2 | ~380 | `message.received`/`message.request`/`message.request_accepted`, grouping, presence suppression, mute, P2.2 rows; `notification:new`/`count`, `message:new`, `conversation:updated`, unread-conversation count. |
| PP2.3-S07 | Message reports, privacy adapters and log redaction | S04, S05, P1.11, P1.12 | ~420 | Report adapter with frozen ±5 snapshot (incl. deleted-by-sender), audited views, report+block; erasure/export adapters; holds; MNT-02 redaction; SRS §5.2 update task. |
| PP2.3-S08 | Web realtime client and polling fallback | S02, S06 | ~340 | Socket client with token fetch/reconnect, Query cache updates, 30 s polling fallback, realtime bell, Messages nav badge. |
| PP2.3-S09 | Web messages list and thread | S04, S08 | ~480 | `MessagesPage` (split/stacked), `ConversationList` with name search, `Thread`, `MessageBubble`, `Composer`, delete-for-everyone, neutral errors. |
| PP2.3-S10 | Web requests, profile button, settings and reporting | S05, S07, S09 | ~420 | `MessageRequestsPage` (Requests/Ignored), `RequestActions`, profile "Message" button, request setting, mute toggle, report dialog with block. |

---

## 4. Shared definitions

**Data model (`p2_3_messaging`):**
- `conversations`: `id`, `kind` `{ direct }`, `pair_key` UNIQUE (sorted user ids), `status` `{ request, active, ignored }`, `requested_by?`, `ignored_at?`, `created_at`, `last_message_at`.
- `conversation_members`: (`conversation_id`, `user_id`) PK, `last_read_message_id?`, `last_read_at?`, `deleted_at?`, `muted` bool, `hidden_reason?` `{ flag_off }`.
- `messages`: `id`, `conversation_id`, `sender_id` (no FK cascade — erasure handled by adapter), `body` (≤ 5,000), `client_id`, `risk_flags` Json `[]` (P2.4), `moderation_status`, `created_at`, `deleted_for_everyone_at?`, `erased_at?`; UNIQUE (`sender_id`, `client_id`); index (`conversation_id`, `created_at`).
- `message_request_log`: `id`, `sender_id`, `recipient_id`, `created_at`; index (`sender_id`, `created_at`).
- `message_request_cooldowns`: (`sender_id`, `recipient_id`) PK, `purged_at` — records pairs whose ignored request was purged after 90 days, allowing exactly one new request (A-3).
- `user_preferences.settings.messaging = { requestsFrom: 'everyone' | 'nobody' }`.

**Conversation states:** `request` → `active` (accept, or the pair connects) | `ignored` (ignore) → `active` (accept from Ignored, or connect) | deleted (90 days after `ignored_at`). Block from any state → TRS-02 block; conversation hidden for both (A-4).

**Error codes:** `404 NOT_FOUND` (non-member, blocked — neutral), `403 CANNOT_MESSAGE` (neutral: not eligible, "Nobody" setting, flag missing on either side — same message as blocks, A-5), `409 AWAITING_ACCEPTANCE`, `409 REQUEST_ALREADY_PENDING`, `409 DELETE_WINDOW_EXPIRED`, `429 MESSAGE_REQUEST_DAILY_LIMIT`, `429 RATE_LIMITED`, `422 VALIDATION_FAILED` (empty after cleanup, > 5,000), `401 SOCKET_TOKEN_INVALID`.

**Socket events (server → client):** `message:new { conversationId, message }`, `message:deleted { conversationId, messageId }`, `conversation:updated { conversationId, status?, unread? }`, `notification:new`, `notification:count`, `messages:unread-count { count }`. Client → server: `presence:open { conversationId }` / `presence:close`, heartbeat every 15 s (TTL 30 s).

---

## 5. Detailed slice specifications

### PP2.3-S01 — Messaging data model and domain rules

**1. Identity**
- **Feature:** tables for conversations, members, messages and request logs; pure domain rules for conversation states, the single-message request rule, the daily request limit, the ignored/re-request rule, content normalization and the 15-minute delete window; a pure eligibility policy.
- **Value:** NET-10/NET-12 rules testable without I/O (plan T2).

**2. Traceability:** SRS NET-10, NET-11 (text/links), NET-12; plan T1 (migration), T2 (domain rules + unit tests).

**3. Scope**
- **Included:** §4 schema + migration; `domain/conversation.ts` (state transitions, `canSend(conversation, senderId, senderMessageCountInRequest)` → `AWAITING_ACCEPTANCE` when the requester already has 1 message in a `request`/`ignored` conversation); `domain/message-request-rules.ts` (`withinDailyLimit(countLast24h, limit=10)`, `canRequestAgain(existingConversation, cooldownRecord)`); `domain/message-content.ts` (NFC, strip Cc/Cf, length check, link tokens via the P1.8 sanitizer, `linksClickable(conversationStatus)` false for `request`/`ignored`); `domain/message-delete.ts` (sender only, ≤ 15 min); `domain/messaging.policy.ts` (`eligibility({ senderVerified, canViewProfile, blockedEither, recipientStatus, requestsFrom, connected, flags }) → allow-active | allow-request | deny`); data classification entries (P1.12).
- **Excluded:** services, I/O.
- **Edge cases:** two non-connected users messaging each other at the same time → one conversation (`pair_key` unique); the second sender's message accepts the request (A-6).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `schema.prisma` + migration | Modified/new | 80 |
| `modules/messaging/domain/{conversation.ts, message-request-rules.ts}` | New | 110 |
| `domain/message-content.ts` | New | 70 |
| `domain/message-delete.ts`, `messaging.policy.ts` | New | 110 |
| Data classification | Modified | 30 |
| **Total** | | **~400** |

**6. Steps:** rule tests → domain files → schema/migration → classification.

**7. Testing plan:** state transitions; requester second message → `AWAITING_ACCEPTANCE`; 11th request in 24 h → limit; duplicate while pending/ignored rejected; re-request allowed once after purge; NFC + Cc/Cf stripping; empty after cleanup → invalid; 5,001 chars → invalid; links not clickable in request/ignored; delete by non-sender or after 15 min rejected; policy table (unverified, hidden profile, blocked, suspended, "Nobody", flag missing, connected, staff without bypass); MySQL portability.

**8. Acceptance criteria:** all decided rules hold as pure functions; schema migrates.

**9. Dependencies:** P1.5, P1.8 (sanitizer), P1.12 (classification). **Unresolved:** A-3, A-6, A-9.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.3-S02 — Realtime gateway and socket tokens

**1. Identity**
- **Feature:** a Socket.IO server on the API (Redis adapter for multiple instances) that accepts connections only with a valid single-use socket token and an allowed Origin, joins `user:<id>` and `session:<id>` rooms, offers `RealtimePublisher.publishToUser`, tracks conversation presence with a 30 s TTL, disconnects a session's sockets on logout, password change, suspension or session revoke, and never logs payload bodies.
- **Value:** COM-02 foundation; plan T3; your transport decision.

**2. Traceability:** SRS COM-02, MNT-02, SEC-01; plan T3 (gateway, session auth, Redis adapter, two-instance test); files `realtime/{gateway.ts, auth.ts, rooms.ts}`, `RealtimePublisher` port.

**3. Scope**
- **Included:**
  - `POST /realtime/token` (auth + CSRF, via Vercel `/api`): signs `{ sub: userId, sid: sessionId, jti, exp: now+60 }` with `SOCKET_TOKEN_SECRET`; stores `jti` in Redis with 60 s TTL.
  - `realtime/auth.ts`: handshake reads `auth.token`; verifies signature/expiry; atomically consumes `jti` (Redis `GETDEL`; reuse → reject); checks the session is still valid (P1.1 session store) and user status active; Origin must be in `REALTIME_ALLOWED_ORIGINS` (config incl. staging and PR-preview patterns) → else reject.
  - `realtime/gateway.ts`: attaches to the HTTP server in `main.ts`; `@socket.io/redis-adapter`; transports websocket + polling; CORS for allowed origins with credentials off (token-based).
  - `realtime/rooms.ts`: join `user:<id>`, `session:<sid>`; `RealtimePublisher.publishToUser(userId, event, payload)`; `disconnectSession(sid)` and `disconnectUser(userId)`.
  - Session revoke hooks: P1.1 logout, password change, "sign out everywhere", P1.11 suspension/ban, P1.12 deletion → `disconnectSession`/`disconnectUser` (via events).
  - Presence: `presence:open/close` + heartbeat; Redis key `presence:<userId>:<conversationId>` TTL 30 s; `PresenceQuery.isViewing(userId, conversationId)` → `true | false | unknown` (unknown when Redis is unavailable).
  - Logging: socket event logging records event name, sizes and ids only (pino redaction paths for `body`, `message.body`).
  - `vercel.json` unchanged for sockets (no `/socket.io` rewrite); CSP `connect-src` adds `wss://api.<domain>` and `https://api.<domain>` (P1.14 policy + hash check updated); authz matrix entry for the token route.
- **Excluded:** domain events (S06).
- **Edge cases:** token fetched but never used expires; reconnect storms throttled by Socket.IO backoff (client side, S08); API instance restart → clients reconnect with new tokens.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Token route + service | New | 70 |
| `realtime/auth.ts` | New | 90 |
| `realtime/gateway.ts` (server, adapter, wiring in `main.ts`) | New | 80 |
| `realtime/rooms.ts` + `RealtimePublisher` port/impl | New | 70 |
| Session revoke hooks | Modified | 50 |
| Presence | New | 50 |
| Config, redaction, CSP | Modified | 40 |
| **Total** | | **~450** |

**6. Steps:** token tests → token route → handshake auth tests → gateway + adapter → two-instance test → rooms/publisher → revoke hooks → presence → redaction/CSP.

**7. Testing plan:** expired token rejected; reused token rejected; wrong origin rejected; token for a revoked session rejected; two API instances: event published on one reaches a client on the other; logout disconnects that session's sockets (other sessions stay); suspension disconnects all; presence true while heartbeating, false after 30 s, unknown when Redis is down; log capture contains no message bodies; works on staging and a PR preview (P1.14 staging check, manual + E2E against preview).

**8. Acceptance criteria:** only authenticated, allowed-origin clients connect; events cross instances; revoked sessions lose sockets; no bodies in logs.

**9. Dependencies:** M0.2 (Redis, logging), P1.1 (sessions, CSRF), P1.11/P1.12 (status events), P1.14 (CSP, staging). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.3-S03 — Messaging eligibility service and request setting

**1. Identity**
- **Feature:** one service decides whether a sender may message a recipient now (active, request or deny), using blocks, profile visibility, user status, verification, the recipient's request setting, connection and both sides' `messaging` flag, with a 30 s per-pair cache cleared by events; profiles return `canMessage`; users set who can send them message requests.
- **Value:** your eligibility, flag and setting decisions; every send re-checked.

**2. Traceability:** SRS NET-10, TRS-02, ACC-03; plan T2 (block and connection checks).

**3. Scope**
- **Included:**
  - `application/messaging-eligibility.ts`: `check(senderId, recipientId)` → `{ mode: 'active' | 'request' | 'deny' }` using `ConnectionQuery`, `BlockQuery`, `ProfileVisibilityQuery` (P1.3 `canViewProfile`), `UserStatusQuery`, `FlagService.isOn('messaging', …)` for both, preference `requestsFrom`; cache key `msg-elig:<a>:<b>` 30 s.
  - Invalidation handlers: `BlockCreated/Removed`, `ConnectionCreated/Removed`, `UserSuspended/Restored/Deleted`, `ProfileVisibilityChanged`, `MessagingSettingChanged`, `flags:changed` (P2.1 — clears all `msg-elig:*` by version bump).
  - `PUT /me/messaging-settings` `{ requestsFrom }` (auth + CSRF + flag) and inclusion in `GET /me`.
  - Profile API (P1.3) adds `canMessage` (computed for the viewer; `false` for anonymous); counted in the profile response cache key per viewer (A-7).
  - Neutral `403 CANNOT_MESSAGE` mapping for every deny reason.
- **Excluded:** sending (S04).
- **Edge cases:** pending requests stay pending after "Nobody" is chosen (the setting blocks only new ones); recipient deleting their account → deny.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `messaging-eligibility.ts` + cache | New | 120 |
| Invalidation handlers | New | 70 |
| Messaging settings route + preference | New | 50 |
| Profile `canMessage` | Modified | 50 |
| Query ports wiring | Modified | 40 |
| **Total** | | **~330** |

**6. Steps:** eligibility tests → service → invalidation tests → handlers → settings → profile field.

**7. Testing plan:** unverified can't start; blocked or hidden profile can't start; connection → active; non-connection → request; "Nobody" blocks new requests with the neutral error; staff no bypass; flag missing on recipient → neutral deny and no notification; a block stops sending immediately (event invalidation); missed event → expires within 30 s; `canMessage` correct per viewer.

**8. Acceptance criteria:** every decided eligibility rule is enforced with immediate invalidation and a 30 s fallback.

**9. Dependencies:** S01, P1.3, P1.5, P1.11, P2.1. **Unresolved:** A-7.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.3-S04 — Conversation and message API

**1. Identity**
- **Feature:** members start or continue conversations, send messages idempotently, list their inbox/requests/ignored folders and messages, mark read, delete their own message for everyone within 15 minutes, delete a conversation for themselves, mute, and search conversations by name; NET-12 and the `message` rate limits apply.
- **Value:** NET-10, NET-12; plan T4.

**2. Traceability:** SRS NET-10, NET-11 (part), NET-12, ACC-03; plan T4 (services, `clientId` idempotency), API table.

**3. Scope**
- **Included (all routes `requireFlag('messaging')`; mutations verified + CSRF):**
  - `POST /conversations` `{ recipientId, body, clientId }`: eligibility (S03) → find by `pair_key` or create (`active` or `request` + `message_request_log` entry; ≥ 10 in 24 h → 429); request rules (S01); first message saved; returns conversation + message.
  - `POST /conversations/:id/messages` `{ body, clientId }`: member; eligibility re-check; `AWAITING_ACCEPTANCE`; idempotent on (`sender_id`, `client_id`) → returns the existing message; rate limit `message` (30/min, 500/day).
  - `GET /conversations?folder=inbox|requests|ignored|sent_requests&q=&cursor=`: inbox = active (+ outgoing requests shown as "sent" — A-8), requests = incoming `request`, ignored = incoming `ignored`; excludes conversations the member deleted or hidden by `flag_off`; `q` filters by the other person's display name (server search); each item: other member summary (live, "Former member" when deleted), last message preview (text truncated; "Message deleted"), unread flag, muted.
  - `GET /conversations/:id/messages?cursor=`: member only (non-member → 404); newest page first; bodies of deleted/erased messages replaced; `linksClickable` per conversation status.
  - `POST /conversations/:id/read` `{ messageId }`: sets the read pointer (display in P2.4).
  - `DELETE /conversations/:id/messages/:messageId`: sender only, ≤ 15 min → `deleted_for_everyone_at`; else 409 `DELETE_WINDOW_EXPIRED`.
  - `DELETE /conversations/:id`: delete for me (`deleted_at`); a new message from the other side restores it for that member (A-10).
  - `PUT /conversations/:id/mute` `{ muted }`.
  - Domain events: `MessageSent`, `MessageDeleted`, `ConversationRequested`, `ConversationStatusChanged` (outbox) for S06.
  - Authz matrix entries.
- **Excluded:** accept/ignore/block (S05); notifications (S06).
- **Edge cases:** `clientId` reused with different body → returns the original (idempotency wins); messages in a conversation where the other side deleted their account → sending denied (neutral).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `application/conversation.service.ts` | New | 130 |
| `application/message.service.ts` | New | 120 |
| `infrastructure/prisma-*.repository.ts` | New | 110 |
| `http/conversations.routes.ts` + Zod | New | 90 |
| Rate-limit policy attach, events | Modified | 30 |
| **Total** | | **~480** |

**6. Steps:** service tests → repositories → services → routes → limits → events.

**7. Testing plan:** `[NET-10]` connected pair → active immediately; non-connection → request, second message → 409; non-member can't read (404); `[NET-12]` 11th new request in 24 h → 429; idempotent `clientId`; 31st message in a minute → 429; delete-for-everyone within 15 min works, after → 409, non-sender → 403/404; delete for me hides it; mute stored; search by name; flag off → 404 `FEATURE_DISABLED`; `[SEC-01]`.

**8. Acceptance criteria:** messaging API implements the decided rules with idempotency and limits.

**9. Dependencies:** S01–S03, M0.2 (rate limits). **Unresolved:** A-8, A-10.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.3-S05 — Request lifecycle and conversation retention jobs

**1. Identity**
- **Feature:** recipients accept, ignore or block requests (also from the Ignored tab); ignored requests are deleted after 90 days and the sender may then send one new request; connecting moves a conversation to the inbox silently; removing the messaging flag hides conversations; jobs hard-delete conversations both sides deleted and purge deleted-for-everyone bodies after 30 days.
- **Value:** NET-10 request actions; your ignore, flag-removal and per-message delete decisions; §5.2 retention.

**2. Traceability:** SRS NET-10, TRS-02, §5.2; plan API (`accept`, `ignore`), T6 (purge job).

**3. Scope**
- **Included:**
  - `POST /conversations/:id/accept` (recipient; from `request` or `ignored`) → `active`; event `MessageRequestAccepted`.
  - `POST /conversations/:id/ignore` (recipient; from `request`) → `ignored`, `ignored_at`; silent.
  - `POST /conversations/:id/block` → P1.5 block (TRS-02) + conversation hidden for both; silent.
  - Handler on `ConnectionCreated`: any `request`/`ignored` conversation of the pair → `active`, no notification; moves to the recipient's inbox.
  - Flag removal: on `flags:changed`, a job marks `conversation_members.hidden_reason = flag_off` for members who lost `messaging` and clears it for those who regained it; the other side's thread shows "This person can't receive messages right now" (`counterpartUnavailable` in the API response).
  - `jobs/purge-ignored-requests.ts` (nightly): ignored for > 90 days → delete conversation and messages; record the pair in `message_request_cooldowns` allowing exactly one new request.
  - `jobs/purge-deleted-conversations.ts` (nightly): both members `deleted_at` (or account deleted) → hard delete messages (+ attachments in P2.4), respecting holds (P1.12 `HoldQuery`).
  - `jobs/purge-deleted-messages.ts` (nightly): `deleted_for_everyone_at` older than 30 days → hard delete body (and attachments), unless held.
  - P1.12 retention registry entries for the three rules.
- **Excluded:** report snapshot (S07).
- **Edge cases:** accept after the sender was blocked by someone else → normal; accept after the sender lost the flag → conversation active but hidden for the sender; purge job idempotent and batched.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Accept/ignore/block routes + service methods | New | 100 |
| Connection handler, flag-removal job | New | 80 |
| Three purge jobs | New | 130 |
| Retention registry, events | Modified | 50 |
| **Total** | | **~360** |

**6. Steps:** lifecycle tests → routes → handlers → purge tests (fake clock) → jobs → retention entries.

**7. Testing plan:** SRS scenario — Dawit sees Hana's request, ignore → Hana not notified and her view unchanged; accept from Ignored works; block → Hana's send → 404; ignore hides from main list; duplicate request rejected while pending/ignored; purge at 90 days; new request allowed once after purge; connect moves conversation to inbox without notification; flag removal hides and shows the counterpart notice; both-deleted conversation hard-deleted; deleted body purged after 30 days unless held.

**8. Acceptance criteria:** request lifecycle and retention follow the decided rules.

**9. Dependencies:** S04, P1.5 (blocks, connections), P1.12 (holds, retention), P2.1 (flag events). **Unresolved:** A-3, A-4.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.3-S06 — Message notifications and realtime fan-out

**1. Identity**
- **Feature:** message events create grouped `message.received`, `message.request` and `message.request_accepted` notifications (skipped while the recipient views the conversation, when muted, blocked, ended or flag-less); every new notification and count change is pushed over the socket; messages, deletions, status changes and the unread-conversation count are pushed in real time.
- **Value:** NOT-01 (R2), COM-02; plan T5, T8 (server part).

**2. Traceability:** SRS NOT-01, COM-02, NOT-02 (P2.2 rows); plan T5 (notifications + realtime fan-out; presence suppression); `notification.service.ts` change.

**3. Scope**
- **Included:**
  - Registry (P1.4 + P2.2 fields): `message.received` (group by conversation, row "New messages", email off, non-urgent), `message.request` (row "Message requests", email on, non-urgent), `message.request_accepted` (row "New messages", grouped with the conversation's message notifications, email off). Resolver `conversation` → href `/messages/:id`, actor = other member; digest renderer shows sender name + link, never text.
  - Handlers (`messaging/notifications.ts`): `MessageSent` → recipient unless muted, blocked, conversation not active (request → `message.request` only for the first message), recipient lacks flag, or `PresenceQuery.isViewing = true` (unknown → create); `MessageRequestAccepted` → sender unless blocked or no flag; conversation opened (`read`) → `markReadByTarget`.
  - `notification.service.ts`: after create/group/retract/read → `RealtimePublisher.publishToUser('notification:new' | 'notification:count')`.
  - Messaging fan-out: `message:new` to both members (sender's other sessions too), `message:deleted`, `conversation:updated`, `messages:unread-count` (count of conversations with unread messages, excluding muted and requests).
  - `GET /conversations/unread-count` for the polling fallback.
- **Excluded:** web (S08).
- **Edge cases:** recipient viewing on one device but not another → presence is per user + conversation, so suppressed (A-11); grouped notification updates push a count change.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Registry entries, resolver, digest renderer | Modified/new | 90 |
| `messaging/notifications.ts` handlers | New | 110 |
| `notification.service.ts` realtime publish | Modified | 40 |
| Messaging fan-out publisher + unread count | New | 110 |
| Unread-count route | New | 30 |
| **Total** | | **~380** |

**6. Steps:** handler tests → registry → handlers → realtime publish → fan-out → unread count.

**7. Testing plan:** grouping while unread; suppressed when the conversation is open; created when presence expired or unknown; muted creates none; blocked/ended creates none; recipient without flag creates none; accepted notification to sender, not when blocked/flag-less; ignore/block silent; digest contains no message text; email defaults (requests on, new messages off); `[COM-02]` socket client receives `message:new` within 1 s; `notification:new` pushed.

**8. Acceptance criteria:** message notifications and realtime events follow the decided rules.

**9. Dependencies:** S02, S04, S05, P1.4, P2.2. **Unresolved:** A-11.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.3-S07 — Message reports, privacy adapters and log redaction

**1. Identity**
- **Feature:** members report a message (optionally blocking in the same step); the case freezes the message plus up to 5 before and 5 after, including recently deleted-by-sender messages, visible only as an audited snapshot; account deletion erases the user's sent bodies (respecting holds) and export includes their messages; message bodies never reach logs.
- **Value:** TRS-01, PRIV-02, MNT-02; plan T6; UC-08 message variant.

**2. Traceability:** SRS TRS-01, TRS-02, PRIV-02, MNT-02, §5.2; plan T6 (moderation adapter, privacy adapter), UC-08 message variant; P1.11 and P1.12 boundaries.

**3. Scope**
- **Included:**
  - `moderation-adapter.ts`: enables the `message` target (P1.11 `TargetResolver`): eligibility — reporter is a member of the conversation; snapshot builder — reported message + ≤ 5 before + ≤ 5 after by `created_at`, including `deleted_for_everyone_at` within 30 days (marked "deleted by sender"), excluding purged/erased-before-report; the reporter's "delete for me" ignored; attachments as name/type only (P2.4); `ContentModerationPort` — remove message (body hidden for both, "Removed by moderators"); `UserContentRestrictionPort` for suspension cascades (P1.11).
  - Snapshot access: viewing a message case snapshot writes audit `moderation.snapshot_viewed`; opening an attachment writes `moderation.attachment_opened` (P2.4 hook); moderators have no route to live conversations (authz matrix asserts 404/403).
  - `POST /reports` (P1.11) accepts `alsoBlock: true` for message targets → block in the same transaction.
  - `privacy-adapter.ts`: **erase** (account-deletion job, idempotent): for each sent message — if held (open case or legal hold) skip and register for erasure on release; else set `erased_at`, null the body, delete attachments from storage (P2.4), remove from search indexes (none in R2; hook kept); sender shown as "Former member"; then trigger the both-deleted check (S05). **Export:** the user's sent messages and the messages they received in their conversations (A-12, counsel review), with timestamps and conversation ids.
  - Hold release handler: when a case closes → erase pending bodies of deleted accounts.
  - MNT-02: pino redaction paths for `/conversations` request/response bodies, socket payloads (S02), job payloads (`body`); log-capture test.
  - **Docs task:** plan decision log entry + SRS §5.2 text update (your wording) for the founder; Privacy Notice items (report context ±5 incl. deleted-by-sender, 30-day deleted-message retention, erasure rule).
- **Excluded:** UI (S10).
- **Edge cases:** report on an already deleted-for-everyone message → allowed within 30 days (marked) (A-13); snapshot frozen — later deletes/erasure don't change it.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `moderation-adapter.ts` (target, snapshot, ports) | New | 150 |
| Snapshot audit hooks, `alsoBlock` | Modified | 50 |
| `privacy-adapter.ts` (erase, export, hold release) | New | 140 |
| Redaction config | Modified | 30 |
| Registrations | Modified | 50 |
| **Total** | | **~420** |

**6. Steps:** snapshot tests → adapter → audit hooks → erase/export tests → privacy adapter → hold release → redaction + log-capture test → docs items.

**7. Testing plan:** snapshot frozen at report time; max 5 before/5 after; send, delete within 15 min, report a neighbour within 30 days → deleted message shown marked; after purge → not included; moderator can't open the live conversation; every snapshot view audited; report + block in one step; UC-08 message variant (scam report → urgent → suspend → audit) integration; erasure: bodies replaced, sender "Former member", other party's messages intact, held message keeps body until release then erased, hard delete when both gone; export contents; log capture has no message body.

**8. Acceptance criteria:** messages are reportable with the decided context; erasure and export follow your decision; no bodies in logs.

**9. Dependencies:** S04, S05, P1.11, P1.12, P1.5. **Unresolved:** A-12, A-13.

**10. DoD:** global DoD + criteria; decision log/SRS update task handed to the founder; actual LOC recorded.

---

### PP2.3-S08 — Web realtime client and polling fallback

**1. Identity**
- **Feature:** when signed in (and `messaging` or notifications need it), the web fetches a socket token, connects to `api.<domain>`, reconnects with a fresh token, applies events to the TanStack Query cache, and falls back to 30 s polling when disconnected; the bell uses realtime instead of 60 s polling while connected; the Messages nav item shows the unread-conversation badge.
- **Value:** COM-02 in the web; plan T7 (realtime hook), T8.

**2. Traceability:** SRS COM-02, NOT-01; plan T7 (realtime hook + polling fallback), T8 (bell realtime); files `shared/realtime/{socket.ts, useRealtime.ts}`.

**3. Scope**
- **Included:** `socket.ts` (lazy connect after sign-in; `auth` callback fetches `POST /realtime/token` for every (re)connect; backoff with jitter; disconnect on sign-out); `useRealtime()` (`connected` state; event handlers updating query keys `['notifications']`, `['notifications','count']`, `['conversations', folder]`, `['messages', id]`, `['messages','unread']`); presence emit on thread open/close + 15 s heartbeat; fallback: when disconnected, notifications and the open conversation poll every 30 s and the unread count every 30 s; on reconnect → invalidate affected queries; `NotificationBell` (P1.4) switches its 60 s interval off while connected; Messages nav badge (`flag: 'messaging'`, P2.1 nav); `BroadcastChannel` cross-tab de-dup kept (P1.4).
- **Excluded:** messaging screens (S09/S10).
- **Edge cases:** token fetch fails (offline) → polling; tab hidden → socket kept, presence closed (A-14).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `shared/realtime/socket.ts` | New | 90 |
| `useRealtime.ts` (cache updates, presence) | New | 130 |
| Polling fallback hooks | New | 50 |
| Bell + nav badge changes | Modified | 50 |
| Strings/config (`VITE_API_ORIGIN`) | Modified | 20 |
| **Total** | | **~340** |

**6. Steps:** hook tests with a mock socket → socket client → cache updates → fallback → bell/nav → E2E.

**7. Testing plan:** unit — events update caches; disconnected → polling at 30 s; reconnect fetches a new token; bell stops polling while connected. E2E — two browser contexts: message appears within 1 s; with sockets blocked (route interception), polling delivers it; badge updates.

**8. Acceptance criteria:** realtime with a working polling fallback; bell and badge live.

**9. Dependencies:** S02, S06, P1.4 (bell), P2.1 (nav flag). **Unresolved:** A-14.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.3-S09 — Web messages list and thread

**1. Identity**
- **Feature:** a Messages page with the conversation list (search by name) and the thread side by side on desktop and stacked on mobile; message bubbles with safe links (plain text in requests), "Message deleted"/"Removed by moderators" states and "Former member"; a composer with live length check and idempotent sending; delete-for-everyone within 15 minutes; neutral error messages.
- **Value:** NET-10 in the UI; plan T7.

**2. Traceability:** SRS NET-10, NET-11 (part), C-7; plan T7; files `MessagesPage`, `ConversationList`, `Thread`, `Composer`, `MessageBubble`.

**3. Scope**
- **Included:** `MessagesPage` (`/messages`, `/messages/:id`; `FlagRoute('messaging')` with the P2.1 unsaved-input banner for the composer); `ConversationList` (folders Inbox / Requests link; unread dots; muted icon; name search input with debounce; infinite scroll); `Thread` (infinite scroll upwards, date separators with `useFormat`, "This person can't receive messages right now" notice, "awaiting acceptance" notice for the requester with composer disabled); `MessageBubble` (P1.8 link renderer; plain text when not clickable; deleted/removed/erased states; "Delete for everyone" menu within 15 min); `Composer` (5,000-char counter, NFC/strip preview not needed — server enforces; `clientId = uuid` per send; retry keeps the same `clientId`; disabled with `VerifyEmailPrompt` for unverified); optimistic append with rollback; neutral `CANNOT_MESSAGE` text.
- **Excluded:** requests page, profile button, settings, reporting (S10).
- **Edge cases:** long Ethiopic text wraps; `en-XA` no overflow; RTL not needed.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `MessagesPage.tsx` (layout, routing) | New | 70 |
| `ConversationList.tsx` (+ search) | New | 100 |
| `Thread.tsx` | New | 110 |
| `MessageBubble.tsx` | New | 70 |
| `Composer.tsx` | New | 70 |
| `api.ts`, `hooks.ts`, strings | New | 60 |
| **Total** | | **~480** |

**6. Steps:** component tests → hooks → list → thread → bubble → composer → E2E.

**7. Testing plan:** component tests (links not clickable in requests, deleted states, delete menu disappears after 15 min, composer counter, retry same `clientId`); E2E `messaging.spec.ts` — two contexts: connected pair chats in real time; delete for everyone shows "Message deleted" on both; search finds a conversation by name; axe passes.

**8. Acceptance criteria:** members can read and send messages on desktop and mobile with the decided behaviors.

**9. Dependencies:** S04, S08, P1.8 (link renderer), P2.1 (`FlagRoute`). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.3-S10 — Web requests, profile button, settings and reporting

**1. Identity**
- **Feature:** a Message requests page with Requests and Ignored tabs and accept/ignore/block actions; the profile "Message" button shown only when `canMessage`; the "Who can send me message requests" setting; mute toggle; a report dialog for messages with an optional block.
- **Value:** NET-10 request actions, TRS-01/02 in the UI; plan T7 (`RequestActions`, `ProfileHeader`).

**2. Traceability:** SRS NET-10, NET-12, TRS-01, TRS-02; plan T7; E2E `scam-report-message.spec.ts`.

**3. Scope**
- **Included:** `MessageRequestsPage` (`/messages/requests`; tabs Requests / Ignored with counts; preview with plain-text links; `RequestActions` accept / ignore / block with confirmation for block); requester view of a pending request ("Sent — waiting for acceptance"); `ProfileHeader` "Message" button (P1.3) when `canMessage`, opening an existing conversation or a new-message composer; NET-12 limit error shown kindly ("You've reached today's limit for new message requests"); Privacy settings (P1.12/P1.3 settings section) — radio "Who can send me message requests"; thread header menu: Mute/Unmute, Delete conversation for me, Report, Block; `ReportMessageDialog` (P1.11 report form with reasons + "Also block this person" checkbox).
- **Excluded:** moderator UI changes (P1.11 case view renders the snapshot generically; message snapshot renderer added here if needed — A-15).
- **Edge cases:** accepting from Ignored moves it to Inbox immediately; the Message button hidden for visitors.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `MessageRequestsPage.tsx` + `RequestActions.tsx` | New | 130 |
| `ProfileHeader` button + new-message composer entry | Modified/new | 60 |
| Messaging privacy setting | New | 50 |
| Thread header menu (mute, delete for me, block) | New | 60 |
| `ReportMessageDialog.tsx` + moderator snapshot renderer | New | 90 |
| Hooks, strings | Modified | 30 |
| **Total** | | **~420** |

**6. Steps:** component tests → requests page → actions → profile button → setting → menu → report dialog → E2E.

**7. Testing plan:** E2E — SRS scenario Hana → Dawit (two contexts): request appears under Requests; Hana's second message blocked; Dawit ignores → moves to Ignored, Hana sees no change; Dawit accepts from Ignored → chat works; block → Hana gets the neutral error. `scam-report-message.spec.ts`: report a message as scam with "Also block" → urgent case → moderator suspends → audit row. "Nobody" setting hides nothing for the recipient but the sender's Message button disappears. Axe passes.

**8. Acceptance criteria:** requests, profile entry, setting, mute and reporting work as decided.

**9. Dependencies:** S05, S07, S09, P1.3, P1.11. **Unresolved:** A-15.

**10. DoD:** global DoD + criteria; the SRS messaging scenario and the UC-08 message variant pass; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S03 ──▶ S04 ──▶ S05 ──▶ S07
  │              │  └──▶ S06 ◀── S02
S02 ─────────────┘        │
                          ▼
                         S08 ──▶ S09 ──▶ S10 (also needs S05, S07)
```

**Order:** S01 and S02 in parallel → S03 → S04 → S05 and S06 in parallel → S07 and S08 in parallel → S09 → S10.
**Critical path:** S01 → S03 → S04 → S06 → S08 → S09 → S10.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| NET-10 | S01, S03, S04, S05, S09, S10 | SRS scenario integration + E2E |
| NET-11 (text, links, read pointer) | S01, S04, S09 | content tests |
| NET-12 | S01, S04 | 11th request → 429 |
| COM-02 | S02, S06, S08 | `message:new` ≤ 1 s; polling fallback |
| NOT-01 (R2) | S06 | grouping, presence, mute |
| ACC-03 | S03 | unverified can't start |
| TRS-01, TRS-02 | S03, S05, S07, S10 | report snapshot, block |
| §5.2, PRIV-02 | S05, S07 | purge, erasure, export |
| MNT-02 | S02, S07 | log capture |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01, S03 |
| T3 | S02 |
| T4 | S04 |
| T5 | S06 |
| T6 | S05 (purge), S07 |
| T7 | S08, S09, S10 |
| T8 | S06 (server), S08 (bell) |

| Plan test | Slice |
|---|---|
| SRS scenario Hana → Dawit; connected → active; non-member 404 | S04, S05, S10 |
| 11th request → 429 | S04 |
| `message:new` within 1 s; polling fallback | S06, S08 |
| UC-08 message variant | S07, S10 |
| Logs contain no message body | S02, S07 |
| E2E `messaging.spec.ts`, `scam-report-message.spec.ts` | S09, S10 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `RealtimePublisher.publishToUser`, `disconnectSession/User` | S02 | S06; P2.4 (read status), P2.8, P3.x realtime features |
| Socket token endpoint + handshake rules | S02 | Web (S08); P3.1 mobile app |
| `PresenceQuery` | S02 | S06; later features suppressing notifications |
| `MessagingEligibility` | S03 | S04; P2.4 attachments; P2.8 |
| `clientId` idempotency | S04 | P3.1 offline queue |
| Message events (`MessageSent`, `MessageDeleted`, …) | S04 | S06, P2.4 (scam scanning) |
| 30-day hidden-then-purge rule for deleted messages | S05 | P2.4 attachments |
| Message report adapter + snapshot | S07 | P1.11 queue; P2.4 risk flags |
| `useRealtime`, socket client | S08 | P2.4, later realtime UI |

**Boundaries with later phases:**
- **P2.4:** attachments follow the 30-day delete rule and erasure; snapshot shows attachment name/type, opening audited; read status displayed from the stored pointer; risk flags on messages.
- **P3.1:** push for message notifications via `PushSender`; offline queue reuses `clientId`; mobile connects with the same socket token flow.
- **P2.12:** enables `messaging` for pilot cohorts (both sides must be in the audience).
- **Backlog:** typing indicator (ephemeral socket event, never stored).

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~400 | Yes |
| S02 | ~450 | Yes |
| S03 | ~330 | Yes |
| S04 | ~480 | Yes |
| S05 | ~360 | Yes |
| S06 | ~380 | Yes |
| S07 | ~420 | Yes |
| S08 | ~340 | Yes |
| S09 | ~480 | Yes |
| S10 | ~420 | Yes |
| **Total** | **~4,060** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-18):**
- D-a: verified + can view profile; recipient request setting (default Everyone); re-check on every send; neutral errors; staff no bypass.
- D-b: both sides need the `messaging` flag; `canMessage` checked on every send; flag removal hides conversations with a counterpart notice.
- D-c: eligibility cache 30 s with event invalidation; block stops sending immediately.
- D-d: Ignored tab reversible for 90 days, purge then one new request allowed; connect → inbox silently; duplicate requests rejected.
- D-e: grouped `message.received` with presence (30 s TTL; unknown → create), mute, blocked/ended none; `message.request_accepted` in-app grouped, not to blocked/flag-less senders; P2.2 rows and defaults; no message text in digests.
- D-f: erase own bodies on account deletion with holds, attachments and search cleanup; SRS §5.2 update task and decision log entry.
- D-g: ±5 frozen report snapshot incl. deleted-by-sender within 30 days, audited views, attachment name/type only, exempt from erasure while open, report + block.
- D-h: single-use 60 s socket token bound to user + session; Origin allow-list incl. staging/previews; session revoke disconnects; CSP update.
- D-i: delete-for-everyone within 15 min by the sender only, bodies kept 30 days for moderation then purged; no editing; attachments follow the rule.
- D-j: text + safe links (plain text in pending/ignored requests), no previews; NFC; strip Cc/Cf; 422 when empty or > 5,000; rate limits 30/min, 500/day.
- D-k: unread nav badge, mute, name search; typing indicator in the backlog.

**Assumptions (please confirm or correct):**
- **A-3:** after an ignored request is purged, a `message_request_cooldowns` record lets the sender send exactly one new request to that person; if that one is ignored again, the same 90-day cycle repeats.
- **A-4:** blocking from a request or the Ignored tab hides the conversation for both; unblocking later does not restore it.
- **A-5:** every deny reason (block, hidden profile, suspension, "Nobody", missing flag) returns the same `403 CANNOT_MESSAGE` text; for an existing conversation the block case returns 404 per the plan test ("block → Hana's send → 404").
- **A-6:** if two non-connected members message each other at the same time, the first creates the request and the second's message is treated as **accepting** it (both clearly want to talk), making the conversation active. Tell me if the second should get `AWAITING_ACCEPTANCE` instead.
- **A-7:** profile responses that include `canMessage` are cached per viewer (or `canMessage` is fetched separately) so cached profile pages never leak another viewer's value.
- **A-8:** outgoing pending requests appear in the sender's Inbox marked "Sent — waiting for acceptance" (not in a separate folder).
- **A-9:** stripping all Unicode Cf characters also removes the zero-width joiner (U+200D) used in combined emoji (e.g. family or profession emoji), which then display as separate emoji. If you want those to stay intact, I'd allow U+200D only between emoji characters.
- **A-10:** after "delete conversation for me", a new message from the other side brings the conversation back for that member, showing only messages after the deletion.
- **A-11:** presence is per user + conversation across devices, so having the conversation open on any device suppresses the notification.
- **A-12:** the data export includes both the user's sent messages and the messages they received in their conversations — **counsel review item** (the other party's personal data appears in the export).
- **A-13:** a message deleted-for-everyone can itself be reported within its 30-day retention (from the reporter's cached view or by reporting a neighbour); the snapshot marks it.
- **A-14:** when the tab is hidden the socket stays connected but presence is closed, so notifications are created while the user isn't looking.
- **A-15:** the P1.11 case view gets a small message-snapshot renderer (in S10) so moderators see the ±5 messages as a thread.

**Founder / counsel actions:** approve the SRS §5.2 wording change and decision-log entry; Privacy Notice updates (report context, 30-day deleted-message retention, erasure, export contents); counsel on A-12.

**Risks:**
- **R-1:** WebSocket reliability on Render and through mobile networks; long-polling fallback and 30 s polling mitigate.
- **R-2:** Redis outage affects tokens, presence and the adapter; tokens can't be consumed → clients poll; presence unknown → notifications still created.
- **R-3:** neutral errors may confuse senders; copy reviewed in the usability backlog.
- **R-4:** Cc/Cf stripping affects some emoji (A-9).

**Gaps:** attachments, read display, scam warnings (P2.4); typing indicator (backlog); push (P3.1).

**Unresolved questions:** none block S01–S10; A-3 to A-15 open for your confirmation.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every plan task T1–T8 mapped | Yes (§7) |
| Every plan test mapped | Yes (§7) |
| NET-10, NET-12, COM-02, NOT-01 (R2), TRS-01/02, MNT-02 covered | Yes |
| Earlier commitments (P1.4, P1.5, P1.8, P1.11, P1.12, M0.2, M0.3, P2.1, P2.2, P1.14) covered | Yes (§1) |
| Your decisions D-a to D-k reflected | Yes |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; attachments, typing, editing, push excluded |
