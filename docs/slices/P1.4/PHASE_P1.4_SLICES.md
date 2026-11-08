# Phase P1.4 — In-app notifications core: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.4 — In-app notifications core" (tasks T1–T5), with §1.5 (outbox), §2.1, §2.6, §2.7, §5.2 retention notes (P1.12), §12.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.3/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP1.4-Sxx`. **Sizing rule:** 300–500 production LOC per slice.
**Status:** planning only. No code has been written.

---

## 1. Phase P1.4 scope summary

**Objective (from the plan, extended by your decisions):** a reusable notification module driven only by domain events. Feature modules publish events and register small handlers; the module creates notifications (grouping unread likes per target), resolves names and content live at read time, applies blocks at read time, and keeps notifications for a configurable period. The web shows a bell whose badge counts items that arrived since the list was last opened, and a notifications page where clicking an item marks it read and opens its target.

**What P1.4 inherits:** the outbox (`EventPublisher`, `OutboxHandlerRegistry`, PM0.2-S08), jobs and repeatable schedules (PM0.2-S06), `Cache` port (PP1.3-S04), `req.actor`, CSRF (PP1.1-S03), `BlockQuery` port with a stub (PP1.3-S01), profile avatars and display names (P1.3), web `TopBar` bell slot and `/notifications` route (PM0.3-S05/S06), `QueryBoundary` and states (PM0.3-S08).

**Requirements in scope:**

| SRS ID | Text (Edited SRS) | P1.4 part |
|---|---|---|
| NOT-01 (R1 subset, FD-5a) | "The system shall notify users in the app of connection requests, acceptances, comments, likes, mentions, join requests, messages and saved-opportunity deadlines." | The module and the R1 type registry (connection requests and acceptances, comments, likes, mentions, join requests, invitations). Messages (P2.3) and deadlines (P2.7) later. Events are published by P1.5, P1.7, P1.8. |
| COM-02 | "Real-time features (messages, notifications) use secure websockets and fall back to polling." | Polling (60 s while visible, on focus) and cross-tab sync; websockets in P2.3 |
| TRS-05 | "When content is removed or an account is restricted, the system shall notify the owner with the reason and an appeal link." | Moderation notice types (`moderation.*`) with reason and appeal link rendering; P1.11 publishes the events |
| PRIV-01 | Data minimization | IDs only, live lookup, 90-day retention |
| PERF-02 | 95% of API requests ≤ 500 ms | Batched lookups, cached unread count |

**Your decisions for this phase (2026-10-17):**

- **Group likes only.** Only unread `like.created` notifications for the same target are grouped; once read, a new like starts a new group. Show up to 2 names (latest likers) plus a count ("Hana, Dawit and 3 others liked your post"); never show a blocked user's name. An unlike updates the count; the group is removed at zero. The `group_key` design stays generic so other types can be grouped later.
- **Read rules with a "seen" state.** Opening the notifications page clears the bell badge (items become "seen") but items stay highlighted as unread until clicked; the badge counts only items that arrived since the list was last opened; acting on the item elsewhere (e.g. accepting a connection request on a profile) also marks it read; "Mark all as read" has no confirmation but can be undone for a few seconds; read state syncs across tabs and devices.
- **IDs + live lookup.** Notifications store IDs and the type only. Lookups are batched (one query per page, no per-row queries) and the list is paginated (PERF-02). Blocks are applied at read time (hidden, not deleted). Removed content shows "This content is no longer available" and removed accounts show "Someone"; notifications with no meaning left (e.g. a like on a deleted post) are dropped. Future push/email payloads (R2) are built at send time from live data with minimal personal data.
- **Retention 90 days** (config value), **moderation notices 1 year** (config value); purge in batches; deleting a notification never deletes what it points to (pending requests live in their own tables); moderation records and the audit log keep their own 3-year retention; the Privacy Notice mentions the 90-day retention.

**Phase dependants:** P1.5 (connection events, block implementation, "acted elsewhere" mark-read), P1.7 (join requests and invitations), P1.8 (comments, likes and unlikes, mentions, content deletion), P1.11 (moderation notices), P1.12 (deletion/export), P2.2 (email and push channels, preferences), P2.3 (realtime delivery, messages), P2.7 (deadline alerts).

**Out of scope:** concrete feature handlers (each feature phase registers its own), email/push and preferences UI (P2.2), websockets (P2.3), a dropdown notifications panel (A-6), notification preferences (`user_preferences.settings` is created but unused until P2.2).

---

## 2. Decomposition principles and LOC methodology

**Principles:** one cohesive feature per slice, 300–500 LOC; the notifications module never imports feature modules — features register **event handlers** and **target resolvers** through the module's public API (plan T3); TDD with unit tests for the type registry and grouping rules, integration tests per endpoint with the `[SEC-01] authorization` block (owner, second member, visitor), and a web E2E using a test-only event trigger in the full-stack harness (the plan's real E2E arrives with P1.5).

**LOC methodology** (unchanged): counted — TS/TSX under `apps/api/src`, `apps/web/src`, `packages/shared/src`; `schema.prisma`; translation JSON; `package.json`/YAML changes. Excluded — tests, test-only event triggers, generated SQL, docs, comments. All numbers are **estimates**; measure actual LOC with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=test,e2e <changed paths>`.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PP1.4-S01 | Notification engine | P1.1, P1.3 (S01) | ~380 | Migration, type registry, `notify` with self-suppression, block check and generic grouping (likes), `retract`, `markReadByTarget`, handler registration API, retention purge job. |
| PP1.4-S02 | Notifications API with live resolution | S01 | ~330 | `GET /notifications` (batched actor and target resolution, read-time block filtering), unread badge count since last seen (cached), seen, read, read-all with undo, target resolver registry. |
| PP1.4-S03 | Web bell and notifications page | S02 | ~350 | `NotificationBell` (badge, polling, cross-tab sync), `NotificationsPage`, `NotificationItem` per type incl. grouped likes and moderation notices, mark-all with undo. |
| | **Total** | | **~1,060** | All three in range. |

---

## 4. Detailed slice specifications

### PP1.4-S01 — Notification engine

**1. Identity**
- **Feature:** feature modules turn domain events into notifications without the notifications module knowing them. The engine stores notifications (IDs only), knows every R1 type and its rules in one registry, suppresses self-notifications and blocked pairs, groups unread likes per target (generic `group_key` mechanism), retracts an actor from a group (unlike), lets other modules mark notifications read when the user acts elsewhere, and purges old notifications in batches.
- **Value:** NOT-01's foundation; the "events only" contract (plan DoD); PRIV-01 retention.

**2. Traceability**
- **SRS:** NOT-01, TRS-05 (moderation types), PRIV-01.
- **Plan tasks:** T1 (migration, type registry), T2 (`notify` + repository; `BlockQuery` stub), T3 (`registerNotificationHandler`). Files `modules/notifications/domain/{notification-types.ts, notification.ts}`, `application/{notification.service.ts, handlers.ts, ports.ts}`, `infrastructure/prisma-notification.repository.ts`.
- **Inherited acceptance:** "Unit: suppression of self-notification; the registry has an i18n key per type"; "[NOT-01] a test event creates the notification for the right recipient only".

**3. Scope**
- **Included:**
  - **Migration `p1_4_notifications`:**
    - `notifications`: `id`, `userId` (recipient, FK cascade), `type`, `actorId?` (no FK; resolved live), `targetType?`, `targetId?`, `groupKey?`, `actorCount` (int, default 1), `urgent` (bool), `readAt?`, `readBatchId?` (for undo), `createdAt`, `lastActivityAt` (bumped when a group gains an actor; used for ordering and the badge). Indexes (`userId`, `lastActivityAt`), (`userId`, `readAt`), (`userId`, `groupKey`, `readAt`), (`targetType`, `targetId`), (`createdAt`).
    - `notification_actors`: (`notificationId` FK cascade, `actorId`) PK, `createdAt` — the actors of a grouped notification (latest first), used to show up to 2 names and for retraction.
    - `user_preferences`: `userId` PK/FK, `settings` Json default `{}` (P2.2), `notificationsSeenAt?` (badge baseline).
  - **Type registry** (`packages/shared/src/notifications/types.ts` for codes; `domain/notification-types.ts` for rules): R1 types `connection.requested`, `connection.accepted`, `comment.created`, `like.created`, `mention.created`, `project.join_requested`, `project.join_accepted`, `project.invited`, `moderation.content_removed`, `moderation.account_restricted`, `moderation.warning`. Per type: `urgent` (moderation types true), `suppressSelf` (true for all), `group` (`like.created`: `{ by: 'target' }`; others none), `dropWhenTargetMissing` (`like.created` true; comment/mention false → shown as "no longer available"), `retentionClass` (`default` | `moderation`), i18n key `notifications:types.<type>`.
  - **`NotificationService`:**
    - `notify(tx, { type, recipientId, actorId?, target?, data? })`: skip if `actorId === recipientId` (self) or `BlockQuery.isBlockedEither(actorId, recipientId)` (stub false until P1.5); for grouped types: find an **unread** notification with the same `groupKey` (`<type>:<targetType>:<targetId>`) for the recipient → add the actor to `notification_actors` (ignore duplicates), `actorCount = count`, bump `lastActivityAt`; otherwise insert a new row (+ actor row). Invalidates the recipient's unread-count cache (S02 key).
    - `retract(tx, { type, recipientId, actorId, target })`: for grouped types, remove the actor from the unread group; decrement `actorCount`; delete the notification at zero; for ungrouped types, delete the matching unread notification.
    - `markReadByTarget(tx, { userId, targetType, targetId, types? })`: sets `readAt` on matching unread notifications ("acted elsewhere").
    - `deleteForTarget(tx, { targetType, targetId, types })`: removes notifications whose meaning is gone (e.g. likes on a deleted post; called from feature handlers on deletion events).
    - `data` accepts only non-personal values (e.g. `reasonCode`, `appealId`, `role`), validated per type; free text is not stored (your IDs-only decision).
  - **Handler registration API** (exported from `modules/notifications/index.ts`): `registerNotificationHandler(eventType, (event, ctx) => NotifyCommand[] | Promise<…>)`, wired to the outbox dispatcher; each returned command is executed in one transaction. Retract and delete commands are supported (`{ kind: 'retract' | 'delete-for-target' | 'mark-read-by-target', … }`).
  - **Purge job** `notifications.purge` (nightly): deletes notifications with `createdAt` older than `NOTIFICATIONS_RETENTION_DAYS` (default 90) for the default class and `MODERATION_NOTICE_RETENTION_DAYS` (default 365) for moderation types, in batches of 1,000 rows by id with a short pause between batches; deleting notifications never touches targets.
  - Config: the two retention values (`env.ts`, `.env.example`).
- **Excluded:** HTTP routes and list resolution (S02); web (S03); feature event mappings (P1.5, P1.7, P1.8, P1.11).
- **Behavior after:** a test event registered through the API creates the right notification; likes group; unlikes retract; old rows are purged.
- **Edge cases:** the same actor liking twice → one actor entry; a like arriving after the group was read → new group; concurrent likes on the same target → the unread-group lookup and insert run in the handler's transaction with a unique partial guard emulated by the (`userId`, `groupKey`, `readAt`) index plus "insert, on conflict retry as update" (portable: catch the duplicate and re-read, A-1); a type not in the registry → handler error (dead-lettered by the outbox, PM0.2-S08).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/prisma/schema.prisma` + migration | Existing / new (generated) | Three tables | T1 |
| `packages/shared/src/notifications/types.ts` | New | Type codes (shared with web) | T1 |
| `apps/api/src/modules/notifications/domain/notification-types.ts` | New | Rules per type | T1 |
| `apps/api/src/modules/notifications/domain/notification.ts` | New | Group key, data validation | T1 |
| `apps/api/src/modules/notifications/application/ports.ts` | New | Repository, `BlockQuery` reuse | T2 |
| `apps/api/src/modules/notifications/application/notification.service.ts` | New | `notify`, `retract`, `markReadByTarget`, `deleteForTarget` | T2 |
| `apps/api/src/modules/notifications/application/handlers.ts` | New | Registration API + outbox wiring | T3 |
| `apps/api/src/modules/notifications/infrastructure/prisma-notification.repository.ts` | New | Persistence, grouping queries | T2 |
| `apps/api/src/modules/notifications/index.ts`, `src/modules/index.ts` | New/existing | Public API, registration | Plan integration |
| `apps/api/src/jobs/notifications-purge.ts`, `jobs/index.ts` | New/existing | Purge | Your decision |
| `apps/api/src/config/env.ts`, `.env.example` | Existing | Retention values | Your decision |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `schema.prisma` | Modified | 45 |
| `shared/notifications/types.ts` | New | 20 |
| `domain/notification-types.ts`, `notification.ts` | New | 65 |
| `application/ports.ts` | New | 20 |
| `notification.service.ts` | New | 105 |
| `handlers.ts` | New | 35 |
| `prisma-notification.repository.ts` | New | 55 |
| `index.ts`, `modules/index.ts` | New/modified | 10 |
| `notifications-purge.ts`, `jobs/index.ts` | New/modified | 20 |
| `env.ts`, `.env.example` | Modified | 5 |
| **Total** | | **~380** |

**6. Implementation steps**
1. Unit tests first: registry completeness (every type has rules and an i18n key — the key check runs against `notifications.json` in S03; here against the key list), self-suppression, group-key building, data validation (no free text).
2. Implement shared codes, domain, ports.
3. Migration; integration `notifications.engine.test.ts` (cases in §7) using a test-only event type registered through `registerNotificationHandler`.
4. Implement service, repository, handler wiring.
5. Purge job with an integration test (batching, classes, targets untouched).

**7. Testing plan**
- **Unit:** self-suppression; group key; registry rules; data validation.
- **Integration:** [NOT-01] a test event creates exactly one notification for the intended recipient and none for others; self-event → none; `BlockQuery` stub returning true (test double) → none; three likes from different actors on one target → one unread row, `actorCount 3`, three actor rows, `lastActivityAt` bumped; same actor twice → count unchanged; mark the group read, then a new like → a second row; retract one actor → count 2; retract all → row deleted; `markReadByTarget` marks only matching unread rows; `deleteForTarget` removes likes on a target; purge deletes default-class rows older than 90 days and moderation rows older than 365 days only, in batches, and leaves target tables untouched.
- **Regression risk:** a feature module importing notifications internals; `depcruise` rule 3 (module public API only) prevents it.

**8. Acceptance criteria**
- Notifications are created only through registered event handlers, for the right recipient, never for self-actions or blocked pairs.
- Unread likes on the same target are grouped and unlikes update or remove the group.
- Notifications older than the configured retention are purged in batches without affecting the items they referred to.

**9. Dependencies and integration**
- **Prerequisites:** PP1.1 (users), PP1.3-S01 (`BlockQuery` port and stub), M0.2 (outbox, jobs).
- **Contracts provided:** `registerNotificationHandler`, notify/retract/mark-read/delete commands, the type registry, retention config.
- **Downstream:** S02, S03; P1.5, P1.7, P1.8, P1.11, P2.2, P2.3, P2.7.
- **Parallel:** no; first slice.
- **Unresolved:** A-1.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S01 notes (2026-11-08):**
- **Built:** migration `0004_p1_4_notifications` (`notifications`, `notification_actors`, `user_preferences`); shared type codes; the per-type rules (urgent, grouping, drop when the target is gone, retention class, allowed `data` keys); `NotificationService` (`notify`, `retract`, mark read by target, delete for target); `registerNotificationHandler` with the outbox wiring in the module index; the nightly `notifications.purge` job (02:30 UTC, batches of 1,000); `NOTIFICATIONS_RETENTION_DAYS` (90) and `MODERATION_NOTICE_RETENTION_DAYS` (365).
- **Changes from the plan, for review:**
  - **Redelivery:** the outbox delivers at least once, so `notifications` has `source_event_id` with a unique index on (event, recipient, type): the same event never creates a second notification.
  - **One unread group (A-1):** `group_key` is kept only while the notification is unread (cleared when read), with a unique index on (recipient, group key) in place of the planned (recipient, group key, read) index. Inserts skip duplicates (ON CONFLICT DO NOTHING / INSERT IGNORE), because a failed insert would abort the transaction in PostgreSQL; then the existing group is re-read and the liker added.
  - **Counts under concurrency:** adding or removing a liker first locks the group row (an update), so concurrent likes don't overwrite each other's count. Six likes at the same moment give one group with a count of 6 (integration test).
  - The module has no routes yet (S02), so it is not in the HTTP module list.
- **Tests:** `notification.test.ts` (5: registry, self-actions, group keys, codes and IDs only); `notifications.engine.test.ts` (10: a registered event through the outbox notifies the right recipient once and again on redelivery; self and blocked; event ids; grouping, same liker twice, concurrent likes, new group after read, unlikes; mark read and delete by target; purge by class in batches).
- **Approved (D-275):** committed as one slice, with the three changes above.
- **Actual LOC:** about 550 production lines (451 in new files without comments or blank lines, 96 in changed files including the schema), over the 500 limit.

---

### PP1.4-S02 — Notifications API with live resolution

**1. Identity**
- **Feature:** members read and manage their notifications through the API. `GET /notifications` returns a paginated page (newest activity first) where actors (name, avatar) and targets (excerpt, link) are resolved live in batched lookups through resolvers that feature modules register, with blocked actors hidden at read time, removed accounts shown as "Someone" and removed content as unavailable. `GET /notifications/unread-count` returns the badge count — unread items that arrived since the list was last opened — cached per user. `POST /notifications/seen`, `POST /notifications/:id/read`, `POST /notifications/read-all` (returning an undo token) and `POST /notifications/read-all/undo` complete the set.
- **Value:** NOT-01 delivery to the UI; COM-02 polling endpoint; your read/seen and live-lookup decisions; PERF-02.

**2. Traceability**
- **SRS:** NOT-01, COM-02, TRS-05 (reason/appeal fields in the DTO), PERF-02, PRIV-01.
- **Plan tasks:** T4 (routes, unread-count cache invalidation on create and read). API rows `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/:id/read`, `POST /notifications/read-all`; your decisions add `seen` and undo.
- **Inherited acceptance:** "a second user cannot read or mark another's notification"; "unread count updates"; plan: unread count "cached 15 s per user in Redis".

**3. Scope**
- **Included:**
  - **Target resolver registry** (exported): `registerTargetResolver(targetType, async (ids, viewer) => Map<id, { label?: string; excerpt?: string; href: string } | null>)` — batched by design; `null` means removed or not visible to the viewer. Feature modules register `post`, `comment`, `project`, `connection_request`, `join_request`, `moderation_case`… in their phases; P1.4 registers a test resolver in tests only.
  - **Actor resolution:** one batched query on `profiles` (+ user status) for all actor IDs on the page (incl. up to 2 latest actors of grouped rows from `notification_actors`); deleted, suspended or banned accounts → `null` ("Someone").
  - **Read-time block filtering:** `BlockQuery.blockedIdsFor(viewer)` (one call per request; stub returns empty) — notifications whose actor is blocked are omitted; in groups, blocked actors are omitted from names and from the count (A-2).
  - **`GET /notifications?cursor=&unreadOnly=`:** keyset on (`lastActivityAt`, `id`), page size 20 (max 50); per row `{ id, type, urgent, actors: [{ id, displayName, avatarUrl } | null] (≤ 2), actorCount, target: { type, id, label, excerpt, href } | null, targetAvailable, data, readAt, seen, createdAt, lastActivityAt }`; rows of `dropWhenTargetMissing` types whose target resolves to `null` are skipped (and deleted lazily, A-3); a page is filled from up to 3 underlying fetches so skips do not produce short pages.
  - **Unread badge count** `GET /notifications/unread-count` → `{ count }`: unread rows with `lastActivityAt > notificationsSeenAt` (or all unread if never seen), excluding blocked actors' rows; cached `notif-count:<userId>` for 15 s (plan); invalidated on create/group update/retract (S01), read, read-all, undo, seen.
  - **`POST /notifications/seen`:** sets `user_preferences.notificationsSeenAt = now` (upsert) → badge becomes 0; items stay unread.
  - **`POST /notifications/:id/read`:** owner only (others 404); idempotent.
  - **`POST /notifications/read-all`:** marks all unread rows read with a new `readBatchId`; returns `{ undoToken, count }`. **`POST /notifications/read-all/undo { undoToken }`:** within `NOTIFICATIONS_UNDO_SECONDS` (default 10) resets `readAt` for rows of that batch that are still read; afterwards 410 `UNDO_EXPIRED` (A-4).
  - Shared contracts `packages/shared/src/schemas/notifications.ts`; error code `UNDO_EXPIRED`.
- **Excluded:** web (S03); websockets (P2.3).
- **Behavior after:** the web can poll the count and render a fully resolved page with one round of batched lookups.
- **Edge cases:** a notification whose target resolver is not registered yet (feature phase not built) → `target: null`, `targetAvailable: false`, not dropped (A-3); an actor who later blocks the recipient → hidden on next read; `unreadOnly=true` with skips still fills pages; marking read a notification that was purged → 404.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/notifications/application/target-resolvers.ts` | New | Resolver registry | Your decision (live lookup) |
| `apps/api/src/modules/notifications/application/notification-query.service.ts` | New | List with batched resolution, count, seen, read, read-all, undo | T4 |
| `apps/api/src/modules/notifications/infrastructure/prisma-notification.repository.ts` | Existing (S01) | Page queries, count, batch updates | T4 |
| `apps/api/src/modules/notifications/infrastructure/prisma-actor.lookup.ts` | New | Batched actor lookup | PERF-02 |
| `apps/api/src/modules/notifications/http/notifications.routes.ts` | New | Six routes | Plan API + your decisions |
| `apps/api/src/modules/notifications/index.ts` | Existing | Export `registerTargetResolver`; register routes | Wiring |
| `packages/shared/src/schemas/notifications.ts` | New | Contracts | Plan file table |
| `apps/api/src/config/env.ts` | Existing | `NOTIFICATIONS_UNDO_SECONDS` | Your decision |
| `packages/shared/src/errors/codes.ts`, `locales/en/errors.json` | Existing | `UNDO_EXPIRED` | Error contract |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `target-resolvers.ts` | New | 25 |
| `notification-query.service.ts` | New | 120 |
| `prisma-notification.repository.ts` | Modified | 55 |
| `prisma-actor.lookup.ts` | New | 30 |
| `notifications.routes.ts` | New | 50 |
| `index.ts` | Modified | 8 |
| `schemas/notifications.ts` | New | 35 |
| `env.ts`, `codes.ts`, `errors.json` | Modified | 7 |
| **Total** | | **~330** |

**6. Implementation steps:** integration tests first (`notifications.api.test.ts`, cases in §7, with a test target resolver and test events) → contracts → resolver registry and actor lookup → query service → routes → cache invalidation wiring with S01 → query-count assertions.

**7. Testing plan**
- **Integration:**
  - List newest activity first; cursor pagination; `unreadOnly`.
  - **Batching:** a page of 20 rows with 20 actors and 20 targets runs a constant number of queries (asserted with a Prisma query counter: actors 1, resolver 1 per target type, block list 1).
  - Grouped like shows ≤ 2 latest names and `actorCount`; with one liker blocked (test `BlockQuery`) → name omitted and count reduced; notification from a blocked actor → omitted.
  - Deleted actor → `actors: [null]`; removed target of a `comment.created` row → `targetAvailable: false`; removed target of a `like.created` row → row omitted.
  - Badge: 3 new → count 3; `POST /seen` → 0, rows still unread; a new notification after seen → 1; reading a row reduces count only if it was unseen; grouped like updated after seen counts again (activity bumped).
  - Cache: count served from cache within 15 s and invalidated by create/read/seen.
  - `read-all` → all read; undo within 10 s → restored; after 10 s → 410 `UNDO_EXPIRED`; undo does not unread rows read individually after the batch (A-4).
- **`[SEC-01] authorization`:** visitor → 401 on all; second member reading/marking another's notification → 404 (plan); CSRF required on POSTs; undo token of another user → 404.
- **Performance check:** list p95 under 500 ms on 10,000 notifications for one user in the integration DB (PERF-02 smoke).

**8. Acceptance criteria**
- Members see their notifications with live names and content, resolved in batched queries, with blocked actors hidden and removed items handled as specified.
- The badge counts only unread items that arrived since the list was last opened, and updates on create, read, read-all, undo and seen.
- Nobody can read or change another user's notifications.

**9. Dependencies and integration**
- **Prerequisites:** S01; PP1.3-S04 (`Cache`), PP1.3 profiles (names, avatars).
- **Contracts provided:** `registerTargetResolver`; notifications API and DTO; badge semantics.
- **Downstream:** S03; P1.5/P1.7/P1.8/P1.11 register resolvers; P2.2 (email/push built from the same resolvers at send time); P2.3.
- **Parallel:** no.
- **Unresolved:** A-2, A-3, A-4.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S02 notes (2026-11-08):**
- **Built:** `GET /notifications` (keyset on last activity and id, 20 per page, up to 50, `unreadOnly`, refilled from up to three fetches when rows are skipped), `GET /notifications/unread-count` (cached 15 s), `POST /notifications/seen`, `POST /notifications/:id/read`, `POST /notifications/read-all` (undo token) and `POST /notifications/read-all/undo` (`NOTIFICATIONS_UNDO_SECONDS`, default 10; 410 `UNDO_EXPIRED` after). `registerTargetResolver` (one batched call per target type per page); names and photos in one query (active accounts only, else "Someone"). Error codes `NOTIFICATION_NOT_FOUND` and `UNDO_EXPIRED`. The module is now in the HTTP module list.
- **Changes from the plan, for review:**
  - **Block list:** a `BlockList` port in the notifications module (`blockedIdsFor`, one call per request; a stub until P1.5) instead of extending the profiles module's `BlockQuery`.
  - **Undo and like groups:** undo makes rows unread again but does not reopen a like group (its key was cleared on read, D-275), so a new like on the same post after an undo starts a new group.
  - **Opening an already-read row** after "Mark all as read" takes it out of that batch, so undo leaves it read (A-4).
  - **Badge edge case:** the count leaves out ungrouped rows from blocked people; a like group whose likers are all blocked still counts until the list is opened (the list hides it).
  - **Not done:** the planned performance smoke test (10,000 notifications, p95 under 500 ms) and a database query counter; the test checks one actor lookup and one resolver call per type per page instead.
- **Tests:** `notifications.api.test.ts` (9): order, live names and targets, pages; grouped likes with two names; removed content (comment unavailable, like dropped and deleted); no resolver yet; removed account; badge with seen and a growing group; read, read all and undo (incl. a row opened after read all); 410 after the window; [SEC-01] visitors 401, another member 404, CSRF; blocked people and batching.
- **Approved (D-277):** the slice and its two strings, with the changes above.
- **Actual LOC:** about 500 production lines (453 in new files without comments or blank lines, 44 in changed files and strings).

---

### PP1.4-S03 — Web bell and notifications page

**1. Identity**
- **Feature:** the bell in the top bar shows the badge count, polling every 60 seconds while the tab is visible and on focus, and syncing across tabs. `/notifications` lists notifications (infinite scroll) with unread items highlighted; opening it clears the badge; clicking an item marks it read and opens its target; "Mark all as read" applies immediately with an "Undo" toast. Each type renders from an i18n key, including grouped likes ("Hana, Dawit and 3 others liked your post"), unavailable content, "Someone", and moderation notices with reason and appeal link.
- **Value:** NOT-01 visible to users; COM-02 polling; UI-01 (Notifications in the nav), UI-03 states.

**2. Traceability**
- **SRS:** NOT-01, COM-02, TRS-05 (rendering), UI-01, UI-03, C-7, ACC-A-01.
- **Plan tasks:** T5. Files `features/notifications/{api.ts, hooks.ts, components/NotificationBell.tsx, components/NotificationItem.tsx, pages/NotificationsPage.tsx}`, `locales/en/notifications.json`.
- **Inherited acceptance:** plan "the bell works"; "Bell polls `unread-count` every 60 s when the tab is visible and on focus"; "item renderer per type via an i18n key `notifications:types.<type>`"; "with empty, loading and error states"; "the registry has an i18n key per type (test)".

**3. Scope**
- **Included:**
  - `NotificationBell` (TopBar, desktop and mobile): bell icon with an accessible label ("Notifications, 3 new"); badge (hidden at 0, "9+" above 9); `useUnreadCount` with `refetchInterval: 60_000` only when `document.visibilityState === 'visible'`, refetch on window focus; links to `/notifications`.
  - Cross-tab sync: a `BroadcastChannel('av-notifications')` message after seen/read/read-all/undo invalidates the queries in other tabs (A-5); other devices catch up through polling.
  - `NotificationsPage` (`/notifications`, replaces "Coming soon"): on open calls `POST /seen` and sets the badge to 0; `useInfiniteQuery` list in `QueryBoundary` (empty: "You're all caught up"); filter "Unread only"; "Mark all as read" → optimistic update + toast with "Undo" for 10 s calling the undo endpoint; urgent (moderation) items marked with an icon and label.
  - `NotificationItem`: avatar(s) and text from `notifications:types.<type>` with interpolation (`{{actor}}`, `{{others}}` with plural rules, `{{target}}`); grouped likes show up to 2 names + count; `null` actor → "Someone"; `targetAvailable: false` → "This content is no longer available" (not clickable); moderation notices show the translated reason (`notifications:reasons.<reasonCode>`) and an "Appeal" link (`data.appealHref`, P1.11); time via `formatRelative`; click → `POST /:id/read` (optimistic) then navigate to `target.href`.
  - `api.ts`, `hooks.ts` (count, list, seen, read, read-all, undo).
  - `packages/shared/locales/en/notifications.json`: a key for every registry type, reasons placeholder keys, page strings; test that every type in `packages/shared/src/notifications/types.ts` has a key (plan test).
  - Test-only E2E trigger: a test endpoint in the API test build (`NODE_ENV=test` only) or a seed script that publishes a test event, so the E2E can create notifications before P1.5 exists (A-7).
- **Excluded:** dropdown panel (A-6); settings for notifications (P2.2).
- **Behavior after:** members see new notifications within a minute while the tab is visible, read them, and the badge behaves per the seen rules.
- **Edge cases:** polling paused in background tabs; network error → bell keeps the last count silently; list error → `ErrorState` with retry; undo after navigating away → toast disappears, read-all stays; very long names in `en-XA` truncate; Ethiopic names render.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/notifications/api.ts`, `hooks.ts` | New | Calls, polling, cross-tab sync | Plan file table |
| `apps/web/src/features/notifications/components/NotificationBell.tsx` | New | Bell + badge | Plan file table |
| `apps/web/src/features/notifications/components/NotificationItem.tsx` | New | Item rendering | Plan file table |
| `apps/web/src/features/notifications/pages/NotificationsPage.tsx` | New | Page | Plan file table |
| `apps/web/src/app/nav/TopBar.tsx`, `router.tsx` | Existing (PM0.3) | Bell; real route | Wiring |
| `packages/shared/locales/en/notifications.json` | New | Strings per type | Plan file table |
| `apps/web/e2e/notifications.spec.ts`, test event trigger | New (test, 0 LOC) | E2E | Verification |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `api.ts`, `hooks.ts` | New | 85 |
| `NotificationBell.tsx` | New | 40 |
| `NotificationItem.tsx` | New | 90 |
| `NotificationsPage.tsx` | New | 75 |
| `TopBar.tsx`, `router.tsx` | Modified | 10 |
| `notifications.json` | New | 50 |
| **Total** | | **~350** |

**6. Implementation steps:** write `e2e/notifications.spec.ts` (cases in §7) and component tests → implement hooks (polling, broadcast), bell, item, page → strings + key-coverage test → axe and `en-XA`.

**7. Testing plan**
- **Unit:** item rendering for every type (fixtures), grouped plural forms, "Someone", unavailable content, moderation reason + appeal link; bell label and "9+"; polling only when visible (fake timers + visibility mock); BroadcastChannel invalidation; key coverage for all types.
- **E2E (full stack, test event trigger):** create 3 notifications → bell shows 3 within the polling window (test shortens the interval via a test-build constant) → open page → badge 0, items highlighted → click one → navigates (test target href) and it is no longer highlighted → mark all → undo → items unread again; two tabs: marking read in one updates the other; axe passes.

**8. Acceptance criteria**
- The bell shows the count of unseen unread notifications, updates while the tab is visible, and syncs across tabs.
- The page lists notifications with correct texts for every type, marks items read on click, supports mark-all with undo, and handles loading, empty and error states.

**9. Dependencies and integration**
- **Prerequisites:** S02; PM0.3 (TopBar, router, states); PP1.1-S10 (E2E harness).
- **Contracts provided:** `notifications:types.<type>` key convention; bell and page used by later phases (new types need a key — enforced by the test).
- **Downstream:** P1.5 (plan E2E: connection request → bell count), P1.7, P1.8, P1.11, P2.3 (realtime replaces polling cadence).
- **Parallel:** no; last slice.
- **Unresolved:** A-5, A-6, A-7.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S03 notes (2026-11-08):**
- **Built:** `NotificationBell` in the top bar (accessible name "Notifications" or "Notifications, N new"; badge hidden at 0, "9+" above 9; checks every 60 s while the tab is visible and on focus; other tabs updated at once through `BroadcastChannel`, A-5); `/notifications` replaces "Coming soon": opening it marks the list seen (badge 0, items stay unread), "Unread only", "Mark all as read" applied at once with an "Undo" toast for 10 seconds, "Show more" pages, a group that moved is shown once; `NotificationItem`: text per type from `notifications:types.<type>`, grouped likes with two names and "and N others", "Someone", removed content ("This content is no longer available.", not a link), moderation notices marked "Important", relative time, opening marks read. The bell labels are in `common` (always loaded).
- **Changes from the plan, for review:**
  - "Show more" (approved label) in place of infinite scroll.
  - **API:** `targetRemoved` added to the S02 list items, so removed content ("no longer available") can be told apart from a target whose feature isn't built yet (shown without a link, A-3).
  - Moderation reasons and the "Appeal" link come with P1.11, which creates appeals (no dead links); the warning text is generic until then.
  - Fix in an S15 test: the photo browser test is now skipped when it is declared, so no accessibility scan of a blank page runs.
- **Tests:** `notifications.test.tsx` (5: a text for every type, grouped likes, "Someone" and removed content, important notices, the bell's 9+); `e2e/notifications.spec.ts` (bell count, the page clears it, opening one reads it, mark all and undo, unread only) with three seeded notifications for a new `notifications` account (D-278 A-7). Locally, the PWA install check fails with "in-incognito" on this computer's Chrome only (not in CI's Chromium).
- **Approved (D-279):** the slice and its 22 strings; the three moderation texts are flagged for counsel review.
- **Actual LOC:** about 395 production lines (325 in new files without comments or blank lines, 36 in changed files, 34 lines of strings).

---

## 5. Slice dependency graph

```
P1.1 + P1.3 (BlockQuery stub, Cache, profiles) + M0.2 (outbox, jobs)
   └──▶ PP1.4-S01 (engine) ──▶ PP1.4-S02 (API + live resolution) ──▶ PP1.4-S03 (web bell + page)
```

Linear: S01 → S02 → S03. No cycles, no parallel windows inside the phase (P1.4 can run in parallel with P1.2/P1.3 work per plan §12, once P1.3-S01 and S04 exist).

---

## 6. Parallelizable slices and required execution order

**Order:** S01 → S02 → S03. Each slice needs the previous one. **Critical path:** all three.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Part | Slice(s) |
|---|---|---|
| NOT-01 | In-app notifications for connection requests, acceptances, comments, likes, mentions, join requests (R1) | S01 (registry, engine), S02 (API), S03 (UI); events from P1.5, P1.7, P1.8 |
| NOT-01 | Messages, saved-opportunity deadlines | P2.3, P2.7 (types added then) |
| COM-02 | Fallback polling | S02 (count endpoint, cache), S03 (60 s polling while visible, focus, cross-tab) |
| COM-02 | Websockets | P2.3 |
| TRS-05 | Owner notified with reason and appeal link | S01 (moderation types, 1-year retention), S03 (rendering); P1.11 publishes |
| PRIV-01 | IDs only, live lookup, retention | S01 (data validation, purge), S02 (live resolution) |
| PERF-02 | Fast list and count | S02 (batched lookups, cached count) |
| UI-01 / UI-03 | Notifications nav item, states | S03 |

| Plan task | Slice(s) |
|---|---|
| T1: migration, type registry | S01 (+ `notification_actors`, seen and undo columns) |
| T2: `notify` + repository, `BlockQuery` stub | S01 |
| T3: `registerNotificationHandler` | S01 (+ `registerTargetResolver` in S02) |
| T4: routes, unread-count cache invalidation | S02 (+ seen, undo) |
| T5: web bell, page, item rendering, states | S03 |

| Plan test / DoD | Verified in |
|---|---|
| Unit: self-suppression; i18n key per type | S01, S03 |
| [NOT-01] right recipient only | S01 |
| Second user cannot read/mark another's | S02 |
| Unread count updates | S02, S03 |
| E2E connection request → bell count | P1.5 (S03 provides a test-event E2E now) |
| DoD: usable through events only | S01 (registration API; depcruise) |
| DoD: bell works | S03 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `registerNotificationHandler(eventType, fn)` returning notify / retract / mark-read-by-target / delete-for-target commands | S01 | P1.5, P1.7, P1.8, P1.11, P2.3, P2.7, P2.9 |
| Notification type registry (`packages/shared/src/notifications/types.ts` + rules) | S01 | All producers; web i18n keys |
| Generic grouping (`group` rule, `notification_actors`) | S01 | Likes now; other types later if needed |
| `markReadByTarget` ("acted elsewhere") | S01 | P1.5 (accept/decline connection), P1.7 (accept/decline join request, invitation) |
| `deleteForTarget` | S01 | P1.8 (post/comment deletion), P1.11 (content removal) |
| Retention config (`NOTIFICATIONS_RETENTION_DAYS`, `MODERATION_NOTICE_RETENTION_DAYS`) | S01 | Operations; Privacy Notice (PM0.4-S01) |
| `registerTargetResolver(targetType, batchFn)` | S02 | P1.5, P1.7, P1.8, P1.11 |
| Notifications API, badge semantics (seen vs read), undo | S02 | S03; P2.3 realtime |
| `notifications:types.<type>` and `notifications:reasons.<code>` keys | S03 | Every phase adding types; P1.11 reasons |

**Boundary with P1.5:** implements `BlockQuery.isBlockedEither` and `blockedIdsFor`; registers `connection.*` handlers and the `connection_request` resolver; calls `markReadByTarget` when a request is accepted or declined.
**Boundary with P1.8:** publishes like/unlike, comment, mention and deletion events; registers `post`/`comment` resolvers; unlike → `retract`; deletion → `deleteForTarget` for likes.
**Boundary with P1.11:** publishes moderation events with `reasonCode` and an appeal reference; registers the `moderation_case` resolver (provides the appeal `href`).
**Boundary with P1.12:** export includes the user's notifications; deletion cascades from `users`; the Privacy Notice states the 90-day retention (add to PM0.4-S01's checklist).
**Boundary with P2.2:** email/push channels and preferences use `user_preferences.settings` and build payloads at send time from the same resolvers, with minimal personal data (your decision).

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? |
|---|---|---|
| S01 | ~380 | Yes |
| S02 | ~330 | Yes |
| S03 | ~350 | Yes |
| **Total** | **~1,060** | All in range; no exceptions |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: target phase P1.4; same conventions; 300–500 LOC sizing.
- D-b: group unread likes per target (≤ 2 latest non-blocked names + count; unlike updates/removes; generic `group_key`).
- D-c: read vs seen: opening the list clears the badge; items stay unread until clicked; acting elsewhere marks read; mark-all with undo; sync across tabs and devices.
- D-d: IDs + live lookup with batched queries and pagination; blocks applied at read time; removed content/accounts handled; meaningless notifications dropped; future push/email payloads built at send time with minimal personal data.
- D-e: retention 90 days, moderation notices 1 year, config values, batched purge; targets never deleted; Privacy Notice mention.

**Assumptions (please confirm or correct):**
- **A-1:** concurrent likes racing to create the same unread group are handled by "insert, and on a duplicate re-read and update" inside the handler transaction (portable; no partial unique index, per plan §2.2), so at most one unread group per recipient and target exists.
- **A-2:** in a grouped like, blocked likers are excluded from both the names and the count shown to the recipient.
- **A-3:** a `like.created` notification whose target no longer exists is skipped at read time and deleted lazily; a target type with no registered resolver yet (its feature phase not built) is shown with `target: null` and not dropped.
- **A-4:** "Mark all as read" undo is server-side: the call returns an undo token valid for `NOTIFICATIONS_UNDO_SECONDS` (default 10), and undo restores only rows from that batch that are still read.
- **A-5:** cross-tab sync uses `BroadcastChannel`; cross-device sync relies on polling (60 s) until websockets in P2.3.
- **A-6:** the bell links to the `/notifications` page; there is no dropdown panel in R1 (the plan lists only a page).
- **A-7:** before P1.5 exists, the E2E creates notifications through a test-only event trigger compiled only into the test build (not reachable in production; covered by the prod-bundle/route checks).
- **A-8:** `data` holds only non-personal values (codes and IDs such as `reasonCode`, `appealId`, `role`); any text shown comes from translations or live resolvers.

**Risks:**
- **R-1:** read-time block filtering and resolver lookups add work per page; mitigated by batching (constant query count) and page size limits.
- **R-2:** badge counts exclude blocked actors' rows, which requires the block list at count time; cached 15 s, so a new block may take up to 15 s to affect the badge.
- **R-3:** grouped rows change position when `lastActivityAt` is bumped; cursor pagination on (`lastActivityAt`, `id`) can show a moved group twice across pages during scrolling — the client dedupes by `id`.

**Gaps:** **G-1** messages and deadline notifications (P2.3, P2.7); **G-2** email/push and preferences (P2.2); **G-3** the plan's real E2E (connection request → bell) waits for P1.5; **G-4** the Privacy Notice must mention the 90-day retention (added to PM0.4-S01's content checklist).

**Unresolved questions:** none block S01–S03. A-1 to A-8 are open for your confirmation.

**Answers (D-274, 2026-11-08):** A-1 and A-8 confirmed as written. A-2 to A-7 are asked when S02 and S03 start.

**Answers (D-276, 2026-11-08):** A-2, A-3 and A-4 confirmed as written. A-5 to A-7 are asked when S03 starts.

**Answers (D-278, 2026-11-08):** A-5, A-6 and A-7 confirmed as written (A-7: the e2e seed script, not a test route).

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase P1.4 requirement mapped | Yes: NOT-01 (R1 subset), COM-02 (polling), TRS-05 (channel), plus PRIV-01 and PERF-02 aspects (§7) |
| Every plan task T1–T5 mapped | Yes (§7) |
| Every plan test and DoD item verified | Yes; the connection-request E2E is deferred to P1.5 as the plan states |
| Your decisions D-b to D-e reflected | Yes: S01 (grouping, retention), S02 (seen, live lookup, blocks, undo), S03 (badge, mark-all undo, cross-tab sync) |
| One cohesive feature per slice; 300–500 LOC | Yes (§9) |
| Clear scope boundaries | Yes |
| LOC excludes tests and generated SQL | Yes |
| Valid dependency order | Yes (linear) |
| No reliance on unimplemented functionality | Yes; `BlockQuery` stub and missing resolvers handled explicitly |
| Observable acceptance criteria | Yes |
| No scope leakage | Yes; email/push, websockets, preferences and feature handlers excluded |
