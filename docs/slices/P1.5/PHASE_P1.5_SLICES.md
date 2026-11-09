# Phase P1.5 — Connections, follows and blocks: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.5 — Connections, follows and blocks" (tasks T1–T8), with §1.4, §2.1, §2.2, §2.4 (rate limits), §2.6, §2.7, §12, §13.3 (Q-8, Q-9).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.4/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP1.5-Sxx`. **Sizing rule:** 300–500 production LOC per slice.
**Status:** planning only. No code has been written.

---

## 1. Phase P1.5 scope summary

**Objective (from the plan, refined by your decisions):** verified members send connection requests with an optional note under limits, recipients accept or decline silently, requests expire after 30 days, accepted connections make both members follow each other, members follow and unfollow people (projects once P1.6 exists; organizations in R2), and members block others, which removes all visibility and interaction both ways. The real `BlockQuery` replaces the P1.3/P1.4 stubs.

**What P1.5 inherits:** `req.actor`, `requireVerified`, CSRF (P1.1); profiles, `canViewProfile`, `BlockQuery` port + stub, `ProfileHeader` (P1.3); notification engine, `registerNotificationHandler`, `registerTargetResolver`, `markReadByTarget`, `retract` (P1.4); `RateLimiter`, `connectionRequest` policy (30/h/user), `Cache` port (M0.2, P1.3); `QueryBoundary`, `useFormat`, settings registry (M0.3, P1.1).

**Requirements in scope:**

| SRS ID | Text (Edited SRS) | P1.5 part |
|---|---|---|
| NET-01 | "When a member sends a connection request with an optional note (up to 300 characters), the system shall notify the recipient and show the request as pending." | Requests with notes, notification, pending state |
| NET-02 | "When the recipient accepts, the system shall create a two-way connection; when they decline, the system shall close the request without notifying the sender." | Accept (one row per pair), silent decline (indistinguishable from no answer) |
| NET-03 | "The system shall limit each member to 50 pending outgoing connection requests and 20 new requests per day." | Pending and rolling-24 h limits from stored timestamps |
| NET-04 | "The system shall let members follow and unfollow people, projects and organizations without approval." | Follows for people now; projects when P1.6 merges; organizations in P2.8 (422 until then, Q-9) |
| TRS-02 | "When a member blocks another, the system shall stop all visibility, messaging, connection requests and mentions between them, without notifying the blocked member." | Blocks with cascade cleanup; `BlockQuery` used by profiles, notifications and (later) feed, search, mentions, messaging |
| ACC-03 | "While an account is unverified, the system shall block posting, connecting, messaging and publishing projects." | One shared `requireVerified` rule for all social actions (your decision) |

**Your decisions for this phase (2026-10-17):**

- **Decline is silent and requests expire.** The requester sees "Pending", then "Expired" 30 days after sending, whether the recipient declined or never answered — same status, timing and API response at every point. After expiry the requester may send again. If the recipient declined, a request re-sent within 90 days is accepted silently but **held**: the recipient gets no notification and does not see it. After 90 days requests behave normally. A block removes all pending requests between the pair. The 30-day expiry and 90-day cooldown are config values.
- **Daily limit: rolling 24 hours**, counted on the server from stored request timestamps (portable; no in-memory counters). The translated error shows when the next request is possible in the user's local time. Limit (20) and window (24 h) are config values, admins are not exempt, and withdrawn requests still count.
- **Lists privacy.** Anyone who can see the profile sees connection and follower counts; the full connections list is visible only to the member and their connections; signed-in members see mutual connections (names) on any profile they can view. Lists are paginated and rate-limited. Blocked users never appear in lists, counts or mutuals (both directions), and counts don't reveal blocks. Visitors see neither counts nor lists on members-only profiles. A later-phase setting placeholder lets members hide their connections list even from connections.
- **Mutual requests auto-accept.** If B has a pending request to A, A's button on B's profile shows "Accept request". If A sends anyway, the request auto-accepts in one transaction on the single pair row (also when B's request was held under the cooldown). The auto-accept does not count against A's daily limit, and both get the normal "connected" notification. Blocks always win.
- **Verification required for all social actions** (follow, connect, message, post, comment, like, publish) as one shared rule, with the same "Verify your email to continue" prompt and resend link.
- **Unblock gives a clean slate** (plan): visibility and the ability to request or follow return; the old connection, follows and requests are not restored; nobody is notified; the decline cooldown does not apply.
- **Remove connection is silent; re-request is allowed.** A confirmation ("Remove Hana from your connections?") is shown; connection-created follows are removed, but follows the user added themselves are kept; re-requests follow the normal rules (daily limit; 90-day cooldown if the other side declines); lists, counts and mutuals update immediately.
- **Followers lists:** members see their own followers (paginated, newest first, with "Connect" / "Follow back" per row) and can remove a follower silently or block them; blocked users never appear; project followers are visible to the project owner and project admins only, under the same rules.
- **Accepting a connection makes both follow each other** (`source: connection`). An existing manual follow stays manual. If a user unfollows a connection, the follow is never re-created automatically. No separate "followed you" notification (only "connected"). Follower counts include connection-based follows.

**Phase dependants:** P1.6 (project follow branch, `ProjectVisibilityQuery`), P1.7 (block cascade for invitations and join requests; project followers list), P1.8 (feed via `FollowQuery`, mentions via `BlockQuery`/`ConnectionQuery`), P1.9 (search filters blocks), P1.11 (Report menu item), P2.3 (messaging uses `ConnectionQuery` and `BlockQuery`), P2.8 (organization follows), P3.11.

**Out of scope:** reporting (P1.11; the menu item is a placeholder), messaging (P2.3), people suggestions (NET-13, R3), the "hide my connections list" setting itself (placeholder only), project followers UI (P1.6/P1.7), organization follows (P2.8).

---

## 2. Decomposition principles and LOC methodology

**Principles:** one cohesive feature per slice at 300–500 LOC; blocks first because every other slice and earlier phases' stubs depend on `BlockQuery`; connection requests (write side, with limits, expiry and cooldown) separate from the read side (lists, counts, mutuals, status) and follows; two web slices split by surface (profile actions vs Network page). TDD: unit tests for the state machine, limits and derived statuses (fake clock); integration tests per endpoint with the `[SEC-01] authorization` block (owner, other member, blocked member, visitor, unverified); E2E on the full-stack harness.

**LOC methodology** (unchanged): counted — TS/TSX under `apps/api/src`, `apps/web/src`, `packages/shared/src`; `schema.prisma`; translation JSON; config and `package.json` changes. Excluded — tests, generated SQL, docs, comments. All numbers are **estimates**; measure actual LOC with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=test,e2e <changed paths>`.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PP1.5-S01 | Blocking and the shared block query | P1.3, P1.4 | ~320 | Migration `p1_5_network`, block/unblock with cascade, cached `BlockQuery` wired into profiles and notifications, shared `socialAction` guard. |
| PP1.5-S02 | Connection request writes | S01 | ~480 | Send (with auto-accept), accept, decline, withdraw; limits; derived expiry; silent hold after a decline; mutual auto-follow (D-282). |
| PP1.5-S03 | Request lists, notifications, remove and status | S01, S02 | ~350 | `GET /connections/requests`, request notifications and resolver, remove connection, `connection-status` (D-282). |
| PP1.5-S04 | Connections, follows and counts | S01–S03 | ~350 | Connections list (privacy), counts, mutuals, follow/unfollow, followers list with remove, `ConnectionQuery`/`FollowQuery` (D-282). |
| PP1.5-S05 | Profile connect and follow actions | S01–S04 | ~450 | Connect button in every state, connect dialog with limit messages, remove connection, follow button, shared verify-email prompt (D-288). |
| PP1.5-S06 | Profile More menu, counts and mutuals | S01–S05 | ~300 | More menu with Block and its confirmation; network counts and mutual connections on profiles (D-288). |
| PP1.5-S07 | Network page: connections and requests | S01–S06 | ~400 | `/network` with Connections and Requests tabs; request cards with accept, decline, withdraw, send again; remove; the bell-to-connected E2E (D-291). |
| PP1.5-S08 | Following, followers and blocked members | S01–S07 | ~350 | Following and Followers tabs (follow back, remove follower, block); Settings → Blocked members with Unblock (D-291). |
| | **Total** | | **~1,935** | All five in range. |

---

## 4. Detailed slice specifications

### PP1.5-S01 — Blocking and the shared block query

**1. Identity**
- **Feature:** members block and unblock other members. Blocking, in one transaction, deletes any connection or pending request between the pair and all follows both ways, and from then on every module that asks `BlockQuery` hides the two from each other. Nobody is notified. Unblocking restores visibility and the ability to interact, but nothing that was deleted. The phase migration (connections, request log, follows, blocks) and the shared `socialAction` guard (auth + verified) also land here.
- **Value:** TRS-02; replaces the P1.3/P1.4 `BlockQuery` stubs; ACC-03 shared rule.

**2. Traceability**
- **SRS:** TRS-02, ACC-03, C-1.
- **Plan tasks:** T1 (migration), T3 (`BlockQuery` cached in Redis `blocks:<userId>`, `BlockService` with cascade), T7 (wire `BlockQuery` into `ProfileService.getProfile` and `NotificationService`). API rows `PUT /blocks/:userId`, `DELETE /blocks/:userId`, `GET /me/blocks`.
- **Inherited acceptance:** "[TRS-02] after a block: profile → 404 both ways; connection removed; follows removed; a new request → 404; no notification to the blocked user; unblock restores the ability to request but not the old connection."

**3. Scope**
- **Included:**
  - **Migration `p1_5_network`:**
    - `connections`: `id`, `requesterId`, `addresseeId`, `pairKey` UNIQUE (`min:max` of the two IDs), `note?`, `status ConnectionStatus { pending, accepted, declined, withdrawn, removed }`, `held` (bool, default false — silently held re-send during the cooldown), `requesterFollowOptOut`, `addresseeFollowOptOut` (bools, "don't re-create auto-follow"), `createdAt` (reset on re-request), `respondedAt?`, `declinedAt?` (cooldown baseline). Indexes (`requesterId`, `status`, `createdAt`), (`addresseeId`, `status`, `createdAt`).
    - `connection_request_log`: `id`, `requesterId`, `createdAt`; index (`requesterId`, `createdAt`).
    - `follows`: `id`, `followerId`, `targetType FollowTarget { user, project, organization }`, `targetId`, `source FollowSource { manual, connection }`, `createdAt`; UNIQUE (`followerId`, `targetType`, `targetId`); index (`targetType`, `targetId`, `createdAt`).
    - `blocks`: (`blockerId`, `blockedId`) PK, `createdAt`; index (`blockedId`).
  - **`BlockService.block(actor, userId)`** (`socialAction`): self → 422; target must exist (hidden targets are still blockable, so a user can block someone whose profile they can no longer see, A-1); one transaction: insert block (idempotent), delete the pair's `connections` row (any status — clean slate later), delete follows both ways (any source); publish `UserBlocked { blockerId, blockedId }` (consumers: P1.7 deletes invitations/join requests between the pair; P1.4 notifications are filtered at read time). **`unblock`**: delete the row; publish `UserUnblocked`. No notifications in either direction.
  - **`BlockQuery`** (exported from `modules/network/index.ts`): `isBlockedEither(a, b)`, `blockedIdsFor(userId)` (both directions). Cached as a Redis set `blocks:<userId>` holding the IDs of everyone in a block relationship with the user (both directions), built on miss from the DB, invalidated for both users on block/unblock (plan T3). If Redis is unavailable, falls back to the DB (never fails open on blocks, A-2).
  - **Wiring (T7):** the composition root injects the real `BlockQuery` into `ProfileService` (P1.3) and `NotificationService` / notification queries (P1.4), replacing the stubs.
  - **Shared guard `socialAction()`** (`shared/http/middleware/social-action.ts`) = `requireAuth` + `requireVerified` (CSRF applies globally); used by every social mutation from now on (follow, connect, block, and later post, comment, like, message, publish — your decision).
  - Routes: `PUT /blocks/:userId` → 204; `DELETE /blocks/:userId` → 204; `GET /me/blocks?cursor=` → `{ id, displayName, avatarUrl, blockedAt }` (blocked by me only).
  - Shared contracts `packages/shared/src/schemas/network.ts` (blocks part); events in `DomainEventMap`.
- **Excluded:** connection and follow features (S02, S03); web (S04, S05).
- **Behavior after:** blocks work through the API; profiles and notifications respect them.
- **Edge cases:** blocking twice → idempotent 204; unblocking someone not blocked → 204; A blocks B and B blocks A → two rows; unblocking one leaves the other in force (`isBlockedEither` still true); blocking deletes connection-created and manual follows alike.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/prisma/schema.prisma` + migration | Existing / new (generated) | Four tables | T1 |
| `apps/api/src/modules/network/domain/block.ts` | New | Block rules | Plan file table |
| `apps/api/src/modules/network/application/ports.ts` | New | Repositories | Layering |
| `apps/api/src/modules/network/application/block.service.ts` | New | Block/unblock with cascade | T3 |
| `apps/api/src/modules/network/application/block-query.ts` | New | Cached `BlockQuery` | T3 |
| `apps/api/src/modules/network/infrastructure/prisma-block.repository.ts` | New | Persistence and cascade deletes | T3 |
| `apps/api/src/modules/network/http/blocks.routes.ts` | New | Three routes | Plan API |
| `apps/api/src/modules/network/index.ts`, `src/modules/index.ts`, `src/container.ts` | New/existing | Exports; replace stubs | T7 |
| `apps/api/src/shared/http/middleware/social-action.ts` | New | Shared rule | Your decision |
| `packages/shared/src/schemas/network.ts` | New | Contracts | Plan |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `schema.prisma` | Modified | 60 |
| `domain/block.ts` | New | 12 |
| `application/ports.ts` | New | 25 |
| `block.service.ts` | New | 55 |
| `block-query.ts` | New | 45 |
| `prisma-block.repository.ts` | New | 45 |
| `blocks.routes.ts` | New | 30 |
| `index.ts`, `modules/index.ts`, `container.ts` | New/modified | 18 |
| `social-action.ts` | New | 10 |
| `schemas/network.ts` | New | 20 |
| **Total** | | **~320** |

**6. Implementation steps:** integration tests first (`network.blocks.test.ts`, cases in §7) → migration → repository, service, query with cache → routes → wire into profiles and notifications (update P1.3/P1.4 tests that used stubs) → `socialAction` guard with a unit test.

**7. Testing plan**
- **Integration:** [TRS-02] after A blocks B: `GET /profiles/A` as B → 404 and `GET /profiles/B` as A → 404; connection row deleted (accepted or pending); follows both ways deleted; B's notifications from A hidden in A's list and vice versa; no notification created for B; unblock → profiles visible again, no connection or follows restored; cache: `isBlockedEither` true immediately after block for both users (cache invalidated), false after unblock; Redis down → DB fallback still blocks.
- **`[SEC-01] authorization`:** visitor → 401; unverified → 403 `EMAIL_NOT_VERIFIED`; `GET /me/blocks` returns only my blocks; self-block → 422.
- **Regression risk:** a module bypassing `BlockQuery`; P1.8/P1.9 tests include block cases (contract noted in §8).

**8. Acceptance criteria**
- Blocking removes the pair's connection, requests and follows, hides each from the other wherever `BlockQuery` is used, and notifies nobody (TRS-02).
- Unblocking restores visibility but not what was removed.
- Profiles and notifications use the real `BlockQuery`.

**9. Dependencies and integration**
- **Prerequisites:** P1.3 (profiles, port), P1.4 (notifications); M0.2 (Redis via `Cache`).
- **Contracts provided:** `BlockQuery`; `UserBlocked`/`UserUnblocked` events; `socialAction()`; network tables.
- **Downstream:** S02–S05; P1.7, P1.8, P1.9, P2.3, P3.11.
- **Parallel:** no; first slice.
- **Unresolved:** A-1, A-2.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S01 notes (2026-11-08):**
- **Built:** migration `0005_p1_5_network` (`connections`, `connection_request_log`, `follows`, `blocks`); `PUT` and `DELETE /blocks/:userId` (204, idempotent) and `GET /me/blocks` (people I blocked, newest first, 20 per page); blocking deletes the pair's connection row and follows both ways in one transaction, publishes `UserBlocked`/`UserUnblocked`, notifies nobody; `blockQuery(container)` (`blockedEither`, `blockedIdsFor`) now used by profiles and notifications in place of the stubs; `socialAction` (signed in with a confirmed email) for every social write.
- **Changes from the plan, for review:**
  - **Cache:** each member's block list is cached for **60 seconds** (not longer) and dropped for both people on every change: a read that overlaps a block could otherwise re-cache the old list. The cache fails open, so a Redis outage reads the database (A-2).
  - **Self-block** answers 422 `VALIDATION_FAILED` (field `userId`: `SELF`); an unknown account 404 `PROFILE_NOT_FOUND` (no new strings).
  - The block check is one shared object per container exported from the network module, rather than set up in `container.ts`.
- **Tests:** `network.blocks.test.ts` (6): profiles 404 both ways, connection and follows deleted, no notification created, unblock restores the profile only; two blocks; a hidden (banned) account can be blocked, an unknown one cannot; Redis down still blocks; my blocks only; [SEC-01] visitor 401, unverified 403, self 422, CSRF.
- **Approved (D-281).**
- **Actual LOC:** about 375 production lines (262 in new files without comments or blank lines, 114 in changed files including the schema).

---

### PP1.5-S02 — Connection requests

**1. Identity**
- **Feature:** verified members send connection requests with an optional note (≤ 300). The recipient accepts (creating the two-way connection on the single pair row, both auto-follow each other, the requester is notified) or declines silently. Requests expire 30 days after sending, and to the requester an unanswered request and a declined one look identical until then. A request re-sent within 90 days of a decline is held silently. Crossing requests auto-accept. Limits: 50 non-expired pending outgoing, and 20 new requests per rolling 24 hours counted from stored timestamps (withdrawn included). Requesters can withdraw.
- **Value:** NET-01, NET-02, NET-03, ACC-03.

**2. Traceability**
- **SRS:** NET-01, NET-02, NET-03, ACC-03, TRS-02 (blocks win), SEC-05 (`connectionRequest` policy).
- **Plan tasks:** T2 (state machine, `evaluateLimits`, tests at 49/50 and 19/20), T4 (`request`, `accept`, `decline`, `withdraw`; `RateLimiter` for the hourly policy; DB counts for NET-03; race-safe re-count with the users-row lock trick), T6 (routes and notification handlers). API rows `POST /connections/requests`, `GET /connections/requests`, `POST …/:id/accept`, `POST …/:id/decline`, `DELETE /connections/requests/:id`. File `modules/network/notifications.ts`.
- **Inherited acceptance:** "[NET-01] note of 301 chars → 422; recipient gets a notification; status pending for both"; "[NET-02] accept creates a mutual connection visible in both lists and notifies the requester; decline creates no notification and the requester still sees pending"; "[NET-03] the 51st pending → 429; the 21st request in 24 h → 429 (fake clock: at 24 h + 1 s allowed again); concurrency test with 5 parallel requests at count 49 allows exactly 1"; "[ACC-03] unverified → 403"; "Second user cannot accept another's request (404)".

**3. Scope**
- **Included:**
  - **Domain** (`connection.ts`, `connection-limits.ts`): transitions `pending → accepted | declined | withdrawn`; `declined | withdrawn | removed | (expired pending) → pending` on re-request; derived views:
    - `requesterView(row, now)` → `pending` while `createdAt + expiry > now` and status ∈ {pending, declined} (incl. held); `expired` after; never `declined` (your decision).
    - `addresseeVisible(row, now)` → status `pending`, not `held`, not expired.
    - `isCoolingDown(row, now)` → `declinedAt + cooldown > now`.
    - `evaluateLimits({ pendingOutgoing, createdInWindow }, config)` → ok | `CONNECTION_PENDING_LIMIT` | `CONNECTION_DAILY_LIMIT` (+ `retryAt` = oldest log entry in the window + window).
    - Pending count = requester's rows with status ∈ {pending, declined} (incl. held) and not expired, so the limit behaves identically whether or not the recipient declined (A-3).
  - **Config** (`env.ts`): `CONNECTION_PENDING_LIMIT=50`, `CONNECTION_DAILY_LIMIT=20`, `CONNECTION_DAILY_WINDOW_HOURS=24`, `CONNECTION_REQUEST_EXPIRY_DAYS=30`, `CONNECTION_DECLINE_COOLDOWN_DAYS=90`.
  - **`ConnectionService.request(actor, { addresseeId, note })`** (`socialAction` + `rateLimit('connectionRequest')`): self → 422; addressee missing, hidden (`canViewProfile` false) or blocked either way → 404; one transaction:
    1. Lock the requester's users row (`update users set updated_at`, plan T4 portable trick).
    2. Load the pair row by `pairKey`.
    3. Already `accepted` → 409 `ALREADY_CONNECTED`.
    4. Reverse request exists (addressee → actor, pending or held, not expired) → **auto-accept** (step 7 below), no log entry, no limit check (your decision).
    5. Own request still showing as pending to the requester (pending/declined, not expired) → 409 `REQUEST_PENDING` (same for declined, so nothing is revealed).
    6. Count pending and window entries; evaluate limits → 429 with `details.retryAt`; insert or reuse the row (`status: pending`, `createdAt: now`, `note`, `held = isCoolingDown(row)`), insert a `connection_request_log` entry; publish `ConnectionRequested { connectionId, held }`.
    7. Accept path (also used by `accept`): status `accepted`, `respondedAt`; create follows both ways with `source: connection` unless a follow exists (kept as is) or the user's opt-out flag is set; publish `ConnectionAccepted { connectionId, autoAccepted }`.
  - **`accept(actor, id)`** (addressee only; others 404; must be addressee-visible) → accept path. **`decline(actor, id)`** (addressee only) → status `declined`, `declinedAt`, `respondedAt`; no event to the requester; `markReadByTarget` for the addressee's notification. **`withdraw(actor, id)`** (requester only) → status `withdrawn`; notification retracted for the addressee; the log entry stays (counts toward the daily limit, your decision).
  - **`GET /connections/requests?direction=incoming|outgoing&cursor=`:** incoming = addressee-visible requests (excludes held and expired), newest first, with requester summary and note; outgoing = all of the actor's requests in `requesterView` terms (`pending` or `expired`), with the `expiresAt` date (same for declined and unanswered).
  - **Notification handlers** (`modules/network/notifications.ts`): `ConnectionRequested` → `connection.requested` to the addressee unless `held`; `ConnectionAccepted` → `connection.accepted` to the requester, and when `autoAccepted` also to the other side (both notified, your decision); accepted/declined/withdrawn → `mark-read-by-target`/`retract` for the request notification. Target resolver `connection_request` → `{ label: note excerpt? none; href: '/network?tab=requests' }` (no personal text stored, P1.4).
  - Error codes and messages: `ALREADY_CONNECTED`, `REQUEST_PENDING`, `CONNECTION_PENDING_LIMIT`, `CONNECTION_DAILY_LIMIT` (429 with `retryAt`), `CANNOT_CONNECT_SELF`.
- **Excluded:** remove connection, lists, status endpoint, follows (S03); web (S04, S05).
- **Behavior after:** the full request lifecycle works through the API with silent decline, expiry, cooldown and limits.
- **Edge cases:** re-request after expiry of an unanswered request → normal pending, recipient notified again; re-request within 90 days of a decline → held (no notification, not in incoming), requester sees pending then expired; the recipient later sends a request to the requester → auto-accept with the held row; block during pending → row deleted (S01), requester sees nothing (the request is gone from outgoing — A-4); two simultaneous crossing requests → one row (unique `pairKey`), one ends as accepted.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/network/domain/connection.ts`, `connection-limits.ts` | New | State machine, derived views, limits | T2 |
| `apps/api/src/modules/network/application/connection.service.ts` | New | Request lifecycle | T4 |
| `apps/api/src/modules/network/infrastructure/prisma-connection.repository.ts` | New | Pair row, counts, log | T4 |
| `apps/api/src/modules/network/infrastructure/prisma-follow.repository.ts` | New | Auto-follow creation (shared with S03) | Your decision |
| `apps/api/src/modules/network/http/connections.routes.ts` | New | Request routes | Plan API |
| `apps/api/src/modules/network/notifications.ts` | New | Handlers, resolver | T6 |
| `apps/api/src/config/env.ts`, `.env.example` | Existing | Five config values | Your decision |
| `packages/shared/src/schemas/network.ts` | Existing (S01) | Request contracts | Plan |
| `packages/shared/src/errors/codes.ts`, `locales/en/errors.json` | Existing | Codes and messages | Error contract |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `domain/connection.ts`, `connection-limits.ts` | New | 85 |
| `connection.service.ts` | New | 140 |
| `prisma-connection.repository.ts` | New | 65 |
| `prisma-follow.repository.ts` | New | 25 |
| `connections.routes.ts` | New | 45 |
| `notifications.ts` | New | 40 |
| `env.ts`, `.env.example` | Modified | 10 |
| `schemas/network.ts` | Modified | 25 |
| `codes.ts`, `errors.json` | Modified | 15 |
| **Total** | | **~450** |

**6. Implementation steps:** unit tests for the domain (transitions, `requesterView` identical for declined vs unanswered at days 0, 29, 30 + 1 s; held logic; limits at 49/50 and 19/20; `retryAt`) → domain → integration tests `network.requests.test.ts` (§7) → repository → service → routes → handlers and resolver.

**7. Testing plan**
- **Unit:** state machine; derived views; limits and `retryAt`.
- **Integration:**
  - [NET-01] note 301 chars → 422; valid request → 201 `pending`; addressee gets one `connection.requested` notification; both see it as pending.
  - [NET-02] accept → `accepted`, visible to both (via S03 lists once present; here via the row), both follow each other with `source: connection`, requester notified; decline → no notification to the requester; requester's outgoing shows `pending` with the same `expiresAt` as an unanswered request; byte-identical API responses for declined vs unanswered (except IDs/dates).
  - Expiry: fake clock 30 d + 1 s → requester sees `expired`, addressee no longer sees it, it no longer counts toward the pending limit, and a re-send is allowed.
  - Cooldown: decline, then re-send within 90 days → 201 pending for the requester; no notification; not in the addressee's incoming list; after 90 days a re-send notifies normally.
  - Auto-accept: B → A pending, then A → B → connected, both notified, A's daily log unchanged; also when B's request is held.
  - [NET-03] 51st pending → 429 `CONNECTION_PENDING_LIMIT`; 21st request in 24 h → 429 `CONNECTION_DAILY_LIMIT` with `retryAt`; at 24 h + 1 s after the first → allowed; withdrawn requests still count; 5 parallel requests at count 49 → exactly 1 succeeds (plan).
  - Existing manual follow kept as manual on accept; opt-out flag set → no auto-follow.
  - Block between the pair → request 404; existing pending removed (S01).
- **`[SEC-01] authorization`:** visitor → 401; unverified → 403 `EMAIL_NOT_VERIFIED` (plan); a second member accepting or declining someone else's request → 404 (plan); requester cannot accept their own request → 404; withdraw by non-requester → 404.

**8. Acceptance criteria**
- Requests, accept, silent decline, withdraw, expiry, cooldown and auto-accept behave as specified, and the requester can never tell a decline from no answer (NET-01, NET-02).
- Both limits are enforced race-safely from stored timestamps with a translated retry time (NET-03).
- Accepting connects the pair on one row and makes both follow each other per the rules.

**9. Dependencies and integration**
- **Prerequisites:** S01 (tables, `BlockQuery`, `socialAction`); P1.3 (`canViewProfile`); P1.4 (handlers, resolver, `markReadByTarget`, `retract`).
- **Contracts provided:** request API; `ConnectionRequested`/`ConnectionAccepted` events; derived statuses; config values.
- **Downstream:** S03, S04, S05; P3.14 (AI-20 approvals use withdraw for undo).
- **Parallel:** no.
- **Unresolved:** A-3, A-4.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S02 notes (2026-11-08, built as split by D-282):**
- **Built:** `POST /connections/requests` (note up to 300, rate-limited by `connectionRequest`), `POST …/:id/accept`, `POST …/:id/decline`, `DELETE …/:id` (withdraw). Rules in `domain/connection.ts`: the requester sees pending until 30 days after sending, declined or not; the recipient sees only unheld, undeclined, unexpired requests (A-8); a re-send by the same person within 90 days of a decline is held; crossing requests auto-accept (a held one too) without counting toward limits; 50 live outgoing (declined and held included, A-3) and 20 per rolling 24 hours (withdrawn included), with `retryAt`. Accepting makes both follow each other (`source: connection`) unless a follow exists or they opted out. Events `ConnectionRequested` (with `held`), `ConnectionAccepted` (with `autoAccepted`), `ConnectionDeclined`, `ConnectionWithdrawn`; the notifications for them come in S03. Five settings with the decided defaults. Six error codes and messages.
- **Changes from the plan, for review:**
  - **Visibility of the recipient:** the network module can't use the profiles module's `canViewProfile` (profiles depends on network for blocks, so that would be a cycle). Requesters are active verified members, for whom the rule reduces to "the other account is active and its profile isn't deleted", which is checked directly.
  - **Crossing requests at the same moment:** the pair row is inserted with skip-duplicates; the second request re-reads the row and accepts it.
  - The pending-limit message doesn't name the number, since the limit is a setting.
- **Tests:** `connection.test.ts` (5: what each side sees, the hold, limits at 49/50 and 19/20); `network.requests.test.ts` (11): note over 300 → 422; accept connects and follows both ways, only the recipient may answer, already connected → 409; decline looks like no answer; expiry (recipient can't accept, requester may resend); hold within 90 days and normal after; crossing requests incl. a held one; 51st live request → 429; 21st in 24 h → 429 with `retryAt`, allowed 1 s after; five parallel requests at 49 → exactly one passes; withdrawn requests count; unverified 403, blocked or unknown 404, self 422.
- **Approved (D-283):** with its six error messages.
- **Actual LOC:** about 520 production lines (447 in new files without comments or blank lines, 77 in changed files and strings), slightly over 500.

---

### PP1.5-S03 — Connections, follows and relationship status

**1. Identity**
- **Feature:** the read side of the network and following. Members remove connections silently (removing only connection-created follows), see connection and follower counts on profiles they can view, see the full connections list of themselves and their connections, see mutual connections on any viewable profile, and get the relationship status that drives profile buttons. Members follow and unfollow people (projects once P1.6 merges; organizations rejected until P2.8), see whom they follow, see and remove their own followers. `ConnectionQuery` and `FollowQuery` are exported for later phases.
- **Value:** NET-02 (two-way connection visible in both lists), NET-04, TRS-02 (blocks never appear).

**2. Traceability**
- **SRS:** NET-02, NET-04, TRS-02, ACC-03 (follows require verification, your decision).
- **Plan tasks:** T4 (`remove`, `status`), T5 (`FollowService` with visibility checks; project branch stubbed until P1.6), T6 (routes). API rows `GET /users/:id/connections`, `DELETE /connections/:userId`, `GET /me/connection-status/:userId`, `PUT/DELETE /follows/:targetType/:targetId`, `GET /me/following`, `GET /users/:id/followers/count`. Plan integration: `ConnectionQuery.areConnected`, `FollowQuery.followedTargets`.
- **Inherited acceptance:** "[NET-04] follow and unfollow idempotent; follow a members-only profile as a member OK; following an organization → 422 in R1".

**3. Scope**
- **Included:**
  - **Remove connection** `DELETE /connections/:userId` (`socialAction`): status → `removed`; delete follows between the pair with `source: connection` (manual follows kept); counts and mutuals update immediately (no cache, or cache invalidated); no notification; re-request allowed under normal rules.
  - **Connections list** `GET /users/:id/connections?cursor=` (auth): allowed for the member themselves and their connections; others → 403 `CONNECTIONS_LIST_PRIVATE` (A-5); paginated (20, newest connection first); excludes users in a block relationship with the **viewer** or the **owner**; rate-limited by a new policy `connectionsList` (60/h/user, A-6).
  - **Counts** `GET /users/:id/network-counts` → `{ connections, followers }` for anyone who can view the profile (visitors only for public profiles); counts exclude users blocked by or blocking the **owner** (so a viewer can't infer blocks between others — computed on the owner's relationships only, A-7).
  - **Mutual connections** `GET /users/:id/mutual-connections?limit=` (signed-in, profile viewable): users connected to both viewer and owner, excluding blocks with either; returns up to 20 with a total count.
  - **Relationship status** `GET /me/connection-status/:userId` → `{ status: 'none' | 'pending_outgoing' | 'pending_incoming' | 'connected' | 'expired_outgoing', following: bool, followsYou: bool }` using S02's derived views (`pending_incoming` only for addressee-visible requests, so held requests never show).
  - **Follows** `PUT /follows/:targetType/:targetId` and `DELETE …` (`socialAction`): idempotent; `user` target must be viewable (`canViewProfile`) and not blocked → else 404; `project` → `ProjectVisibilityQuery` port, stubbed to 422 `TARGET_TYPE_NOT_AVAILABLE` until P1.6 provides it (plan T5); `organization` → 422 `TARGET_TYPE_NOT_AVAILABLE` (Q-9); self-follow → 422. Unfollowing a `source: connection` follow sets the connection's opt-out flag for that side so it is never re-created (your decision).
  - **Following** `GET /me/following?type=user|project&cursor=`; **followers** `GET /me/followers?cursor=` (own only; newest first; each row with `connectionStatus` and `following` for "Connect"/"Follow back" buttons); **remove follower** `DELETE /me/followers/:userId` (silent; deletes the follow; if it was connection-based, sets that side's opt-out flag).
  - **Exported queries** (`modules/network/index.ts`): `ConnectionQuery.areConnected(a, b)`, `connectedIds(userId)`; `FollowQuery.followedTargets(userId, type)`, `followerIds(targetType, targetId)` — all block-aware.
  - Contracts in `schemas/network.ts`; codes `CONNECTIONS_LIST_PRIVATE`, `TARGET_TYPE_NOT_AVAILABLE`, `CANNOT_FOLLOW_SELF`.
  - Placeholder: `user_preferences.settings.hideConnectionsList` documented as reserved for a later phase (no behavior, your decision).
- **Excluded:** project followers list for owners/admins (P1.6/P1.7 build it on `FollowQuery.followerIds`); web (S04, S05).
- **Behavior after:** all network read endpoints and follows available.
- **Edge cases:** removing a connection that doesn't exist → 404; following a user who blocked me → 404 (not 403, reveals nothing); follower count of a members-only profile requested by a visitor → 404 (profile not viewable); mutuals exclude the viewer and the owner themselves.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/network/domain/follow.ts` | New | Follow rules | Plan file table |
| `apps/api/src/modules/network/application/follow.service.ts` | New | Follow/unfollow, followers, remove follower | T5 |
| `apps/api/src/modules/network/application/network-query.service.ts` | New | Lists, counts, mutuals, status, remove connection | T4 |
| `apps/api/src/modules/network/application/queries.ts` | New | `ConnectionQuery`, `FollowQuery` exports | Plan integration |
| `apps/api/src/modules/network/infrastructure/prisma-network.query.ts` | New | List/count/mutual queries | T4 |
| `apps/api/src/modules/network/infrastructure/prisma-follow.repository.ts` | Existing (S02) | Follows CRUD | T5 |
| `apps/api/src/modules/network/http/{connections.routes.ts, follows.routes.ts}` | Existing/new | Routes | Plan API |
| `apps/api/src/modules/network/application/ports.ts` | Existing | `ProjectVisibilityQuery` port (stub) | T5 |
| `apps/api/src/shared/http/rate-limit-policies.ts` | Existing (PM0.2-S11) | `connectionsList` | Your decision |
| `packages/shared/src/schemas/network.ts`, codes, `errors.json` | Existing | Contracts | Plan |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `domain/follow.ts` | New | 15 |
| `follow.service.ts` | New | 75 |
| `network-query.service.ts` | New | 85 |
| `queries.ts` | New | 25 |
| `prisma-network.query.ts` | New | 70 |
| `prisma-follow.repository.ts` | Modified | 15 |
| Routes | New/modified | 55 |
| `ports.ts`, `rate-limit-policies.ts` | Modified | 10 |
| `schemas/network.ts`, codes, `errors.json` | Modified | 35 |
| **Total** | | **~385** |

**6. Implementation steps:** integration tests first (`network.connections.test.ts`, `network.follows.test.ts`, §7) → queries and repository → services → routes → exports and port stub.

**7. Testing plan**
- **Integration:** remove connection → both lists updated, counts down, connection-based follows removed, manual follows kept, no notification, re-request allowed; connections list visible to self and to a connection, 403 to a non-connection; list excludes blocked users of the viewer and of the owner; counts unchanged by blocks between other people; mutuals correct and block-aware; status values for each state incl. `pending_incoming` hidden for held requests; [NET-04] follow/unfollow idempotent; following a members-only profile as a member → OK (plan); following an organization → 422 (plan); following a project before P1.6 → 422; unfollow of a connection-based follow → opt-out set and not re-created by a re-accept; followers list own only, newest first; remove follower silent.
- **`[SEC-01] authorization`:** visitor → 401 on all `/me/*`; unverified → 403 on follows; blocked user following → 404; list endpoints rate-limited (61st request → 429).

**8. Acceptance criteria**
- Connections appear in both members' lists and can be removed silently; counts, lists and mutuals follow the privacy rules and never include blocked users (NET-02, TRS-02).
- Members follow and unfollow people idempotently; projects and organizations are rejected until their phases (NET-04).
- `ConnectionQuery` and `FollowQuery` are available to later phases.

**9. Dependencies and integration**
- **Prerequisites:** S01, S02.
- **Contracts provided:** network read API; `ConnectionQuery`, `FollowQuery`; `ProjectVisibilityQuery` port (P1.6 implements); follow opt-out semantics.
- **Downstream:** S04, S05; P1.6/P1.7 (project follows and followers list), P1.8 (feed, mentions), P1.9, P2.3.
- **Parallel:** no.
- **Unresolved:** A-5, A-6, A-7.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S03 notes (2026-11-08, built as split by D-282; this section's heading is the old S03):**
- **Built:** `GET /connections/requests?direction=incoming|outgoing` (incoming: not held, not declined, not expired, A-8; outgoing: the sender's own requests as "pending" until 30 days after sending, then "expired", declined or not), `GET /me/connection-status/:userId` (`none`, `pending_outgoing`, `pending_incoming` (never for a held request), `connected`, `expired_outgoing`, plus `following` and `followsYou`; blocked → `none`), `DELETE /connections/:userId` (silent; connection-created follows go, follows people added stay; 404 `NOT_CONNECTED`). Request notifications: `connection.requested` (not for held requests), `connection.accepted` (to the requester; to both for crossing requests), the recipient's request notification marked read on accept or decline, retracted on withdraw. Link resolvers: `connection_request` → `/network?tab=requests`, `user` → `/u/<id>`.
- **Changes from the plan, for review:**
  - **Wiring:** the notification mappers and link resolvers live in `modules/network/notifications.ts`, outside the network index, because the notifications module already uses the network's block check (the two indexes can't import each other). The module list and the job list call it; the mappers are registered once even when the worker runs in the API process.
  - "Remove connection" publishes no event (nothing listens yet; no notification by design).
- **Tests:** `network.read.test.ts` (7): lists and status on both sides incl. a silent decline and expiry; a held request never shows; a block removes the request from both lists (A-4); remove connection (manual follow kept, 404 when not connected, new request allowed); notifications for request and accept with their links, crossing requests notify both while held and declined notify nobody, withdraw takes the notification back.
- **Approved (D-285).**
- **Actual LOC:** about 400 production lines (230 in new files without comments or blank lines, 169 in changed files).

**S04 notes (2026-11-08, built as split by D-282; the scope is the rest of the section above):**
- **Built:** `GET /users/:id/network-counts` (anyone who can see the profile; counts leave out the owner's block relationships only, A-7), `GET /users/:id/connections` (the member and their connections; others 403 `CONNECTIONS_LIST_PRIVATE`, A-5; blocked people of the viewer and the owner left out), `GET /users/:id/mutual-connections` (up to 20 and a total), `PUT`/`DELETE /follows/:targetType/:targetId` (idempotent; projects and organizations 422 `TARGET_TYPE_NOT_AVAILABLE` until P1.6/P2.8; self 422; hidden or blocked 404), `GET /me/following`, `GET /me/followers` (with `following` and `connected` per row), `DELETE /me/followers/:userId` (silent). Unfollowing a connection's follow, or removing that follower, sets the opt-out so it is never re-created. Lists rate-limited by the new `connectionsList` policy (60 per hour, A-6). `connectionQuery(container)` exported.
- **Changes from the plan, for review:** the profile visibility rule (PRF-06) is repeated in the network module, because the profiles module depends on network for blocks; follow opt-outs now stay with the person when a request row is reused with the roles swapped (a bug the tests found); `FollowQuery` waits for its first user (P1.8).
- **Tests:** `network.lists.test.ts` (6): lists for self and connections, 403 for others, mutuals, counts; blocks leave lists and mutuals, counts the same for every viewer; visitors see counts on public profiles only; follows idempotent, refused types and self, following and followers lists; unfollowed connection follow not re-created after reconnecting, remove follower silent; blocked, hidden or unverified can't follow.
- **Approved (D-287).**
- **Actual LOC:** about 475 production lines (411 in new files without comments or blank lines, 64 in changed files).

---

### PP1.5-S04 — Profile network actions

**1. Identity**
- **Feature:** on another member's profile, a single connect button shows the right state — "Connect" (opens a dialog with an optional note and a 300-character counter), "Pending" (withdraw option), "Accept request" / "Decline" when they already asked, "Connected" (with "Remove connection" behind a confirmation) — plus a "Follow"/"Following" toggle and a "More" menu with "Block" (confirmation explaining the effects) and "Report" (placeholder until P1.11). The profile shows connection and follower counts and mutual connections. Limit errors show the translated retry time in local time. Social buttons for unverified users show "Verify your email to continue" with a resend link.
- **Value:** NET-01–04 and TRS-02 at the point of use; ACC-03 prompt.

**2. Traceability**
- **SRS:** NET-01, NET-02, NET-03 (error UX), NET-04, TRS-02, ACC-03, UI-05, ACC-A-01.
- **Plan tasks:** T8 (profile buttons, block confirm dialog, disabled Connect for unverified with tooltip and resend). Files `features/network/components/{ConnectButton, ConnectDialog, FollowButton, BlockMenuItem}.tsx`, `features/profile/components/ProfileHeader.tsx` (existing).
- **Inherited acceptance:** plan E2E "A blocks C → C cannot open A's profile".

**3. Scope**
- **Included:**
  - `ConnectButton` (state from `GET /me/connection-status/:id`): `none`/`expired_outgoing` → "Connect"; `pending_outgoing` → "Pending" (menu: "Withdraw request"); `pending_incoming` → "Accept request" + "Decline" (your decision); `connected` → "Connected" (menu: "Remove connection" → confirm "Remove Hana from your connections?"). Optimistic updates with rollback.
  - `ConnectDialog`: note textarea with counter (300), React Hook Form; errors: `CONNECTION_DAILY_LIMIT` → "You can send more requests after {{time}}" (`useFormat` local time from `retryAt`), `CONNECTION_PENDING_LIMIT` → message with a link to the Requests tab, `REQUEST_PENDING`, `ALREADY_CONNECTED` (refresh state).
  - `FollowButton`: toggle; hidden for yourself.
  - `ProfileMoreMenu` with `BlockMenuItem` → `BlockConfirmDialog` ("Hana won't be able to see your profile or contact you, and you won't see theirs. Your connection and follows between you will be removed. Hana won't be notified.") → `PUT /blocks/:id` → navigate away (the profile becomes unavailable); "Report" item disabled with "Coming soon" (P1.11).
  - `NetworkCounts` and `MutualConnections` (avatars + "Dawit and 4 other mutual connections", opens a small list dialog) in `ProfileHeader`; hidden where the API returns 404/403.
  - `VerifyEmailPrompt` (shared): wraps social buttons when `session.user.emailVerified` is false → disabled with tooltip "Verify your email to continue" and a resend link (`ResendVerificationButton`, PP1.1-S10); used by later phases for post, comment, like, message, publish (your decision).
  - `features/network/api.ts`, `hooks.ts` (status, request, accept, decline, withdraw, remove, follow, unfollow, block, counts, mutuals).
  - Strings: `packages/shared/locales/en/network.json`.
- **Excluded:** the Network page (S05); reporting (P1.11).
- **Behavior after:** members manage relationships from profiles.
- **Edge cases:** viewing your own profile → no social buttons; state changed elsewhere (e.g. accepted in another tab) → refetch on focus; after blocking, back navigation shows the sign-in prompt / NotFound per P1.3.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/network/components/ConnectButton.tsx`, `ConnectDialog.tsx`, `FollowButton.tsx` | New | Relationship actions | Plan file table |
| `apps/web/src/features/network/components/ProfileMoreMenu.tsx`, `BlockConfirmDialog.tsx`, `RemoveConnectionDialog.tsx` | New | Block, report placeholder, remove | Plan + your decisions |
| `apps/web/src/features/network/components/NetworkCounts.tsx`, `MutualConnections.tsx` | New | Counts, mutuals | Your decision |
| `apps/web/src/shared/components/VerifyEmailPrompt.tsx` | New | Shared ACC-03 prompt | Your decision |
| `apps/web/src/features/network/api.ts`, `hooks.ts` | New | Calls | Wiring |
| `apps/web/src/features/profile/components/ProfileHeader.tsx` | Existing (PP1.3-S07) | Place the components | Plan |
| `packages/shared/locales/en/network.json` | New | Strings | C-7 |
| `apps/web/e2e/network-profile.spec.ts` | New (test, 0 LOC) | E2E | Plan |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `ConnectButton.tsx`, `ConnectDialog.tsx`, `FollowButton.tsx` | New | 130 |
| `ProfileMoreMenu.tsx`, `BlockConfirmDialog.tsx`, `RemoveConnectionDialog.tsx` | New | 65 |
| `NetworkCounts.tsx`, `MutualConnections.tsx` | New | 45 |
| `VerifyEmailPrompt.tsx` | New | 20 |
| `api.ts`, `hooks.ts` | New | 60 |
| `ProfileHeader.tsx` | Modified | 10 |
| `network.json` | New | 30 |
| **Total** | | **~360** |

**6. Implementation steps:** E2E and component tests first (§7) → API module and hooks → components → place in `ProfileHeader` → strings → axe, `en-XA`.

**7. Testing plan**
- **E2E (full stack):** A opens B's profile → Connect with a note → button shows Pending; B opens A's profile → "Accept request" → connected, both see "Connected"; A removes the connection after confirming → both show "Connect"; A follows C → "Following", C's follower count +1; A blocks C after the confirmation → C cannot open A's profile (plan E2E); daily-limit error shows a local time (API seeded near the limit).
- **Unit:** button state per status; dialog counter and validation; error mapping incl. retry time; `VerifyEmailPrompt` disables and shows resend.
- **Accessibility:** dialogs focus-trapped; menu keyboard operable; axe passes.

**8. Acceptance criteria**
- From a profile, members can connect (with note), withdraw, accept, decline, remove, follow and block, with the right state shown and confirmations where required.
- Counts and mutual connections appear per the privacy rules; limit errors show the next allowed time in local time.

**9. Dependencies and integration**
- **Prerequisites:** S01–S03; PP1.3-S07 (`ProfileHeader`); PP1.1-S10 (`ResendVerificationButton`).
- **Contracts provided:** `VerifyEmailPrompt` (used by P1.6, P1.8, P2.3); network components reused by S05.
- **Downstream:** S05; P1.11 (Report menu item); P1.9 (result cards may reuse `ConnectButton`).
- **Parallel:** with S05 once S03 is merged (S05 reuses some components; build S04 first).
- **Unresolved:** none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S05 notes (2026-11-08, built as split by D-288; this section's heading is the old S04):**
- **Built:** on someone else's profile (signed-in members), `ConnectButton`: Connect (dialog with an optional note and an "x of 300 characters" counter; the daily limit shows the time more requests are possible in the member's calendar and time; the pending limit links to the Requests tab), Pending (menu: Withdraw request), Accept and Decline when they asked first, Connected (menu: Remove connection, after "Remove Hana from your connections?"). Follow / Following (accessible name "Unfollow Hana"). `VerifyEmailPrompt` (in `features/auth`): until the email is confirmed, "Verify your email to continue." and the resend button replace the social buttons; later phases reuse it. The status refetches on focus.
- **Changes from the plan, for review:**
  - **API:** `GET /me/connection-status/:userId` now also returns `requestId` while a request is pending either way, so the buttons can withdraw, accept or decline it.
  - Approved labels used as written ("Accept", not "Accept request").
  - The verify prompt's text is in `common` (always loaded); the prompt lives in `features/auth` next to the resend button.
- **Tests:** `network.test.tsx` (5: Connect sends the note, the daily limit in local time, Accept, Pending and Connected with Unfollow, the verify prompt); `e2e/network-profile.spec.ts` (connect with a note, pending, accept on the other profile, connected, unfollow, remove) with two new seeded accounts; the S03 status test checks `requestId`.
- **Approved (D-289):** with its 11 strings.
- **Actual LOC:** about 365 production lines (324 in new files without comments or blank lines, 22 in changed files, 19 lines of strings).

**S06 notes (2026-11-08, split by D-288):**
- **Built:** a "More actions for Hana" menu next to Follow with **Block** → "Block Hana?" with what it does ("…won't be able to see your profile or contact you…; your connection, requests and follows between you will be removed; …won't be notified") → "Block Hana" → a toast and Home (the profile is no longer theirs to see). No Report item (D-288). Under the profile details: "1 connection · 12 followers" for anyone who can see the profile, and for signed-in members on someone else's profile "Dawit and 2 other mutual connections", which opens a list of up to 20 linking to their profiles; whatever the API refuses is left out. `ProfileHeader` gained a `details` slot.
- **Tests:** `network.test.tsx` adds counts and mutuals (6 in all); `e2e/network-profile.spec.ts` adds [TRS-02]: after blocking, the blocker goes Home and the other member gets "Page not found" on the blocker's profile.
- **Approved (D-290):** with its 11 strings; kept as its own slice.
- **Actual LOC:** about 230 production lines (167 in new files without comments or blank lines, 46 in changed files, 14 lines of strings), below the 300 minimum: the split (D-288) left this part small.

---

### PP1.5-S05 — Network page and blocked members

**1. Identity**
- **Feature:** `/network` with four tabs: **Connections** (my connections, paginated, with remove), **Requests** (incoming with Accept/Decline; outgoing with Pending/Expired and Withdraw), **Following** (people; projects once P1.6 exists; with unfollow), **Followers** (newest first, with "Connect" or "Follow back" and a menu to remove the follower or block). `/settings/blocked` lists the members I blocked with Unblock.
- **Value:** NET-01–04 management in one place; TRS-02 reversibility; plan E2E "A requests B → B sees the bell count → accepts → both connected".

**2. Traceability**
- **SRS:** NET-01, NET-02, NET-03, NET-04, TRS-02, UI-01 (Network nav item), UI-03.
- **Plan tasks:** T8 (Network page with tabs Connections, Requests, Following; `RequestCard`); your decisions add Followers and the blocked list.
- **Inherited acceptance:** plan E2E "`network.spec.ts`: A requests B → B sees the bell count → accepts → both connected".

**3. Scope**
- **Included:**
  - `NetworkPage` (`/network`, replaces "Coming soon"): tabs in the URL (`?tab=requests`), counts in tab labels, each list in `QueryBoundary` with infinite scroll and empty states ("No connections yet — find people to connect with" linking to search in P1.9 / "Coming soon" until then).
  - `RequestCard` (incoming: person, note, Accept/Decline; outgoing: person, "Pending — expires {{date}}" or "Expired", Withdraw / "Send again" when expired).
  - `PersonRow` (avatar, name, headline, action slot) reused across tabs.
  - Followers tab: row actions "Connect" / "Follow back" (from `connectionStatus`/`following`), menu "Remove follower" (confirm, silent) and "Block" (S04 dialog).
  - Following tab: sub-filter People / Projects (Projects shows "Coming soon" until P1.6).
  - `BlockedMembersPage` (`/settings/blocked`, settings section "Blocked members"): list with Unblock (confirm: "Unblock Hana? They'll be able to see your profile and contact you again. Your previous connection won't be restored.").
  - Hooks and strings additions.
- **Excluded:** search/suggestions (P1.9, R3).
- **Behavior after:** members manage all relationships from the Network page and settings.
- **Edge cases:** accepting from the Requests tab marks the notification read (server, S02) and the bell updates; a request that expired while the page was open → action returns 404 → row refreshes; empty tabs.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/network/pages/NetworkPage.tsx` | New | Tabs | Plan file table |
| `apps/web/src/features/network/components/RequestCard.tsx`, `PersonRow.tsx`, `ConnectionsList.tsx`, `RequestsList.tsx`, `FollowingList.tsx`, `FollowersList.tsx` | New | Tab contents | Plan + your decisions |
| `apps/web/src/features/settings/pages/BlockedMembersPage.tsx`, `sections.ts` | New/existing | Blocked list | TRS-02 unblock |
| `apps/web/src/features/network/api.ts`, `hooks.ts` | Existing (S04) | List calls | Wiring |
| `apps/web/src/app/router.tsx` | Existing | `/network`, `/settings/blocked` | Wiring |
| `packages/shared/locales/en/network.json` | Existing (S04) | Strings | C-7 |
| `apps/web/e2e/network.spec.ts` | New (test, 0 LOC) | Plan E2E | Plan |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `NetworkPage.tsx` | New | 70 |
| `RequestCard.tsx`, `PersonRow.tsx` | New | 70 |
| Four list components | New | 120 |
| `BlockedMembersPage.tsx`, `sections.ts` | New/modified | 50 |
| `api.ts`, `hooks.ts` | Modified | 55 |
| `router.tsx` | Modified | 6 |
| `network.json` | Modified | 50 |
| **Total** | | **~420** |

**6. Implementation steps:** write `e2e/network.spec.ts` (plan E2E + §7) and component tests → list components and cards → page and routes → blocked page → strings → axe, `en-XA`.

**7. Testing plan**
- **E2E (full stack):** A requests B → B's bell shows 1 → B opens Network › Requests → Accept → both see each other under Connections (plan E2E); A's outgoing request to C shows "Pending — expires …"; C declines → A still sees the same pending row; fake-clock seeded expired request shows "Expired" and "Send again"; B follows A → A sees B under Followers with "Follow back"; A removes B as follower → gone from A's list silently; A blocks D from the followers menu → D in `/settings/blocked` → Unblock with confirmation → D no longer listed.
- **Unit:** cards per state; tab URL sync; empty states.
- **Accessibility:** tabs keyboard navigable (Radix Tabs); axe passes on all tabs and the blocked page.

**8. Acceptance criteria**
- Members can manage connections, requests (with silent-decline and expiry semantics visible as Pending/Expired only), following and followers from `/network`, and unblock members from settings.
- The plan's E2E passes.

**9. Dependencies and integration**
- **Prerequisites:** S01–S04; P1.4 (bell); P1.1 settings registry.
- **Contracts provided:** `PersonRow` and list patterns (reused by P1.7 team lists and P1.9 results).
- **Downstream:** P1.6 (Following › Projects), P1.9 (empty-state link to search).
- **Parallel:** no; last slice.
- **Unresolved:** none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S07 notes (2026-11-09, split by D-291; this section's heading is the old S05):**
- **Built:** `/network` replaces "Coming soon": tabs Connections and Requests in the URL (`?tab=requests`, so the request notification opens it). Connections: people with a profile link and "Remove connection" (the S05 confirmation). Requests: **Received** (note, Accept, Decline) and **Sent** ("Pending · expires {{date}}" with Withdraw request; "Expired" with Send again). "Show more" pages; the approved empty states (no "Find people" action until search, P1.9). `PersonRow` is shared by the lists.
- **Tests:** `network.test.tsx` adds request cards (7 in all); `e2e/network.spec.ts` is the plan's E2E: A requests from B's profile and sees it as pending, B's bell shows "1 new", the notification opens the Requests tab, B accepts, both see each other under Connections, A removes the connection; two new seeded accounts.
- **Approved (D-292).**
- **Actual LOC:** about 365 production lines (292 in new files without comments or blank lines, 51 in changed files and strings).

**S08 notes (2026-11-09, split by D-291):**
- **Built:** Network page tabs **Following** (people I follow, "Following" button to unfollow) and **Followers** (newest first; "Connect" if not connected, "Follow back" if I don't follow them, and the "More actions" menu with "Remove follower" and "Block", staying on the page). **Settings → Blocked members** (`/settings/blocked`, a new settings section): the people I blocked with Unblock after "Unblock Hana?" ("…will be able to see your profile and contact you again. Your previous connection won't be restored, and Hana won't be notified."). Empty states for the three lists. Paging and "Show more" moved to shared network files.
- **Changes from the plan, for review:** "Remove follower" acts at once, without a confirmation (it is silent and the person can follow again); the Following tab lists people only (no "Projects" filter until P1.6, no dead controls); the More menu takes extra items and can stay on the page after blocking.
- **Tests:** `e2e/network.spec.ts` adds following and Following, Follow back, blocking from a Followers row, and unblocking in Settings.
- **Approved (D-293).**
- **Actual LOC:** about 300 production lines (230 in new files without comments or blank lines, about 56 net in changed files, plus strings).

---

## 5. Slice dependency graph

```
P1.3 (profiles, BlockQuery port) + P1.4 (notifications)
   └──▶ PP1.5-S01 (blocks + BlockQuery + migration + socialAction)
           └──▶ PP1.5-S02 (connection requests)
                   └──▶ PP1.5-S03 (connections, follows, status)
                           └──▶ PP1.5-S04 (profile actions) ──▶ PP1.5-S05 (Network page + blocked list)
```

Linear: S01 → S02 → S03 → S04 → S05. No cycles.

---

## 6. Parallelizable slices and required execution order

**Order:** S01 → S02 → S03 → S04 → S05. Each consumes the previous slice's contracts; S04 and S05 could overlap once S03 is merged if S05's shared components (`PersonRow`) are built first. **Critical path:** all five.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Part | Slice(s) |
|---|---|---|
| NET-01 | Request with note ≤ 300; recipient notified; pending | S02 (API), S04 (dialog), S05 (Requests tab) |
| NET-02 | Accept → two-way connection | S02 (single pair row), S03 (both lists), S04/S05 (UI) |
| NET-02 | Decline without notifying the sender | S02 (silent; indistinguishable; expiry; cooldown) |
| NET-03 | 50 pending outgoing | S02 (non-expired pending incl. declined/held) |
| NET-03 | 20 new per day | S02 (rolling 24 h from the request log; withdrawn count; config) |
| NET-04 | Follow/unfollow people | S03 (API), S04 (button), S05 (lists) |
| NET-04 | Projects | S03 port stub; enabled in P1.6 |
| NET-04 | Organizations | 422 until P2.8 (Q-9) |
| TRS-02 | Stop visibility, requests, mentions, messaging; no notification | S01 (block, cascade, `BlockQuery` in profiles and notifications); S03 (lists, counts); P1.8 mentions, P2.3 messaging use `BlockQuery` |
| ACC-03 | Block connecting while unverified | S01 (`socialAction` shared rule), S02, S03 (follows too), S04 (`VerifyEmailPrompt`) |

| Plan task | Slice(s) |
|---|---|
| T1: migration | S01 (+ `removed` status, `held`, opt-out flags, `declinedAt`, follow `source`) |
| T2: state machine, limits, 49/50 & 19/20 tests | S02 |
| T3: `BlockQuery` cache, `BlockService` cascade | S01 |
| T4: request/accept/decline/withdraw/remove/status, race-safe limits | S02 (requests), S03 (remove, status) |
| T5: `FollowService`, visibility ports, project stub | S03 |
| T6: routes, notification handlers | S01, S02, S03 |
| T7: wire `BlockQuery` into profiles and notifications | S01 |
| T8: web Network page, profile buttons, block dialog, unverified prompt | S04, S05 |

| Plan test / DoD | Verified in |
|---|---|
| [NET-01] note 301 → 422; notification; pending for both | S02 |
| [NET-02] accept mutual + notify; decline silent, requester sees pending | S02, S03 |
| [NET-03] 51st → 429; 21st in 24 h → 429; 24 h + 1 s ok; 5 parallel at 49 → 1 | S02 |
| [NET-04] idempotent; members-only follow ok; organization → 422 | S03 |
| [TRS-02] block effects; unblock clean slate | S01, S03 |
| [ACC-03] unverified → 403 | S02, S03 |
| Second user cannot accept another's request | S02 |
| E2E: request → bell → accept → connected | S05 |
| E2E: block → profile hidden | S04 |
| DoD: NET-01–04 and TRS-02 tests pass; cascade verified | S01–S03 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `BlockQuery.isBlockedEither`, `blockedIdsFor` (cached, DB fallback) | S01 | P1.3 profiles, P1.4 notifications (now); P1.7, P1.8 (feed, comments, mentions), P1.9, P2.3, P3.11 |
| `UserBlocked` / `UserUnblocked` events | S01 | P1.7 (delete invitations and join requests between the pair), P1.9 (search filters) |
| `socialAction()` guard (auth + verified) | S01 | Every social mutation: P1.6 publish, P1.7 join, P1.8 post/comment/like, P2.3 message |
| `VerifyEmailPrompt` | S04 | P1.6, P1.7, P1.8, P2.3 web |
| Connection request API, derived statuses, config values | S02 | S04, S05; P3.14 (AI drafts requests; withdraw as undo) |
| `ConnectionRequested`, `ConnectionAccepted` events | S02 | P1.4 handlers (here); P1.13 metrics (connections count) |
| `ConnectionQuery.areConnected`, `connectedIds` | S03 | P1.8 (mentions/feed), P2.3 (message vs request), P3.11 |
| `FollowQuery.followedTargets`, `followerIds` | S03 | P1.8 feed (follows include connection-based follows), P1.6/P1.7 project followers list for owners/admins |
| `ProjectVisibilityQuery` port | S03 (stub) | P1.6 implements and enables project follows |
| Follow `source` and opt-out semantics | S01–S03 | P1.8 (feed relies on follows only) |
| `PersonRow`, list patterns | S05 | P1.7, P1.9 |

**Boundary with P1.6/P1.7:** P1.6 implements `ProjectVisibilityQuery` (project follows switch from 422 to working) and builds the project followers list for owners and project admins on `FollowQuery.followerIds`; P1.7 subscribes to `UserBlocked` to delete pending invitations and join requests between the pair (plan TRS-02 row).
**Boundary with P1.8:** the feed uses `FollowQuery` only (connections imply follows); mentions and comments use `BlockQuery`; posts, comments and likes use `socialAction()`.
**Boundary with P1.11:** the "Report" item in the profile menu becomes active; moderation does not change P1.5 data.

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? |
|---|---|---|
| S01 | ~320 | Yes |
| S02 | ~450 | Yes |
| S03 | ~385 | Yes |
| S04 | ~360 | Yes |
| S05 | ~420 | Yes |
| **Total** | **~1,935** | All in range; no exceptions |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: target phase P1.5; same conventions; 300–500 LOC sizing.
- D-b: silent decline: Pending then Expired at 30 days, identical for declined and unanswered; 90-day cooldown holds re-sent requests silently; blocks remove pending requests; config values.
- D-c: rolling 24 h daily limit from stored timestamps; translated local retry time; config values; admins not exempt; withdrawn requests count.
- D-d: counts public to profile viewers, connections list to self and connections, mutuals to signed-in viewers; paginated and rate-limited; blocks never shown or inferable; visitors see nothing on members-only profiles; "hide list" setting placeholder.
- D-e: mutual request auto-accepts (one pair row, single transaction, also for held requests, no daily-limit cost, both notified, blocks win); "Accept request" button state.
- D-f: verification required for all social actions as one shared rule with one prompt.
- D-g: unblock = clean slate.
- D-h: remove connection silent with confirmation; only connection-created follows removed; normal re-request rules; immediate updates.
- D-i: own followers list (paginated, Connect/Follow back, remove follower, block); project followers visible to owner and project admins.
- D-j: accepting makes both follow (`source: connection`), manual follows stay manual, opt-outs respected, no extra "followed you" notification, counts include connection-based follows.

**Assumptions (please confirm or correct):**
- **A-1:** a member can block someone whose profile they cannot currently see (e.g. a members-only or hidden profile they reached through a notification); blocking requires only that the account exists.
- **A-2:** if Redis is unavailable, `BlockQuery` reads from the database instead of failing open (blocks are a safety feature, unlike rate limits in M0.2 A-2).
- **A-3:** declined and held requests count toward the requester's 50-pending limit until they expire, exactly like unanswered ones, so the limit never reveals a decline.
- **A-4:** when a block deletes a pending request, the requester's outgoing list simply no longer shows it (TRS-02 requires removing it; this unavoidably differs from "Expired", but blocks are allowed to end interactions).
- **A-5:** a non-connection asking for someone's full connections list gets 403 `CONNECTIONS_LIST_PRIVATE` (the UI does not offer the list to them).
- **A-6:** new rate-limit policy `connectionsList`: 60 requests per hour per user for connections, followers and mutual-connections lists.
- **A-7:** connection and follower counts exclude users in a block relationship with the profile owner; because the exclusion depends only on the owner's relationships, a viewer cannot infer blocks between other people.
- **A-8:** expired requests are not shown in the addressee's incoming list and can no longer be accepted.

**Answers (D-280, 2026-11-08):** A-1 and A-2 confirmed as written. A-3 to A-8 are asked when their slices start.

**Answers (D-282, 2026-11-08):** A-3 and A-8 confirmed as written. **Split:** S02 = request writes (send incl. auto-accept, accept, decline, withdraw, limits, expiry, silent hold); new S03 = request lists, request notifications and resolver, remove connection, relationship status; S04 = connections lists, counts, mutuals, follows; web slices renumbered S05 (profile actions) and S06 (Network page, blocked members). The sections below keep their original headings.

**Answer (D-284, 2026-11-08):** A-4 confirmed as written.

**Answers (D-286, 2026-11-08):** A-5, A-6 and A-7 confirmed as written.

**Split (D-288, 2026-11-08):** web profile actions as **S05** (connect button and dialog, remove connection, follow, verify-email prompt) and **S06** (More menu with Block, counts and mutual connections); the Network page becomes **S07**. No disabled "Report" item: it comes with P1.11.

**Split (D-291, 2026-11-08):** the Network page as **S07** (Connections and Requests tabs, the plan's E2E) and **S08** (Following and Followers tabs, Settings → Blocked members).

**Risks:**
- **R-1:** the silent-decline rules (expiry, held re-sends, identical counting) are subtle; mitigated by unit tests on the derived views and byte-comparison integration tests.
- **R-2:** mutual-connection and list queries on large networks; mitigated by indexes, pagination, limits (≤ 20 mutual names) and rate limiting.
- **R-3:** the users-row lock serializes a single member's requests (by design); no cross-user contention.
- **R-4:** cache staleness for `BlockQuery` is avoided by invalidating both users' sets inside the block/unblock flow; a Redis failure falls back to the DB.

**Gaps:** **G-1** project follows (P1.6), organization follows (P2.8); **G-2** the "hide my connections list" setting is a placeholder for a later phase (your decision); **G-3** reporting from the profile menu (P1.11); **G-4** people suggestions (NET-13, R3).

**Unresolved questions:** none block S01–S05. A-1 to A-8 are open for your confirmation.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase P1.5 requirement mapped | Yes: NET-01–04, TRS-02, ACC-03 (§7) |
| Every plan task T1–T8 mapped | Yes (§7) |
| Every plan test and DoD item verified | Yes (§7) |
| Your decisions D-b to D-j reflected | Yes: S01 (shared verify rule, unblock), S02 (silent decline, cooldown, limits, auto-accept, auto-follow), S03 (lists privacy, mutuals, remove, followers), S04/S05 (UI rules) |
| One cohesive feature per slice; 300–500 LOC | Yes (§9) |
| Clear scope boundaries | Yes |
| LOC excludes tests and generated SQL | Yes |
| Valid dependency order | Yes (linear) |
| No reliance on unimplemented functionality | Yes; project follows stubbed until P1.6, organizations until P2.8, Report until P1.11 |
| Observable acceptance criteria | Yes |
| No scope leakage | Yes; messaging, reporting, suggestions and organization follows excluded |
