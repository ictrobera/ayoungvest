# Phase P1.11 — Reports, moderation queue, actions, appeals: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.11 — Reports, moderation queue, actions, appeals" (tasks T1–T8), with §1.4, §2.1, §2.4, §2.6, §2.7, §12, §13.3 (Q-14).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.10/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP1.11-Sxx`. **Sizing rule:** 300–500 production LOC per slice.
**Status:** in progress (D-446). S01 split into S01a (vocab, schemas, config, migration) and S01b (domain rules); report reason labels moved to S07; A-1 to A-11 confirmed by the founder on 2026-11-25.

---

## 1. Phase P1.11 scope summary

**Objective (from the plan, refined by your decisions):** every reportable item (profiles, posts, comments, projects, project updates, opportunities, and three kinds of personal notes) can be reported with a reason, within limits. Reports open cases routed to the moderation, curation or admin queue; scam/fraud is urgent with a review target. Moderators act within a role hierarchy — dismiss, hide, remove, restore, warn, suspend, ban, unsuspend — always with a reason, with owners notified (in-app and by essential email) including the reason and an appeal link. Suspensions and bans hide content reversibly. Appeals are reviewed by someone other than the actor. Every action is audited. Commitments from earlier phases are fulfilled.

**Commitments from earlier phases fulfilled here:**

| From | Commitment | Slice |
|---|---|---|
| P1.1 (D-h) | Suspended/banned sign-in error gains the reason and appeal link | S05, S10 |
| P1.2 | Admin user detail adds "reports against" and moderation history | S09 |
| P1.3 | Publish `UserStatusChanged` so profile meta (previews) is invalidated | S05 |
| P1.4 | Moderation notification types with `reasonCode` and appeal link; `moderation_case` resolver | S04, S05 |
| P1.6 | Implement `ModerationHoldQuery` (blocks project purge while a case is open); `moderationStatus` refines the project policy | S02 |
| P1.7 | Decline notes reportable; report link on the block confirmation | S02, S07 |
| P1.8 | Report buttons on posts, updates, comments; `ContentSnapshots.freeze` on report; `ReportPort` for the remover's "also report"; moderator revision access UI; `ModerationHoldQuery` extends revision retention | S03, S07, S08 |
| P1.9 | **Task + test:** temporary IP block (expiring, audited) and account search restriction using the "Search abuse" list; publish `UserStatusChanged` (search removal) | S05, S09 |
| P1.10 | **Task + tests:** the opportunity report rules exactly (tiered "Under review", instant-hide conditions, limits, rejected reports, urgent queue, audit), using the P1.10 hooks; **SRS change note for OPP-07** | S03 |

**Requirements in scope:**

| SRS ID | Text (Edited SRS) | P1.11 part |
|---|---|---|
| TRS-01 | Report content and accounts with a reason | Reports on all R1 targets + three note types |
| TRS-03 | "… add it to the moderation queue with the reporter's reason; reports marked 'scam or fraud' shall be flagged as urgent." | Cases, queues, urgency, review targets |
| TRS-04 | "… dismiss reports, hide or remove content, warn, suspend or ban accounts, and record a reason for every action." | Actions with hierarchy |
| TRS-05 | "… notify the owner with the reason and an appeal link." | Notifications, essential email, appeals |
| TRS-06 | Every admin and moderator action in the tamper-evident audit log | Audited actions with roles |
| OPP-07 | Opportunity reports → curator queue; "under review" after 3 reports | Curation routing + P1.10 rules |
| NET-14 | Moderation enforces the context rules | Tools for posts/comments |
| UC-08 | Scam report scenario | E2E (post variant; message variant in P2.3) |

**Your decisions for this phase (2026-10-17):**

- **Report rules for all targets:** 1 report per user per target, 10 per user per day (config); reports a moderator rejects count against the reporter and feed the abuse list; scam/fraud reports go to the urgent queue at the top with a configurable review target (e.g. 24 h). Auto-hide applies only to opportunities (P1.10 rules); other content is hidden only by moderators. An auto-hide threshold per target type exists in config (disabled for non-opportunities) so it can be enabled later without a schema change.
- **Owner view:** hidden → the owner sees the content with "Hidden by moderators — reason — Appeal"; removed → the owner sees only a "Removed by moderators" placeholder with reason and appeal link; others see nothing in both cases; inside the appeal flow the owner sees a read-only snapshot of removed content (no copy/share); evidence kept per retention; owner notified in both cases.
- **Suspend/ban effects:** suspended → profile, posts **and comments** hidden from others while suspended, restored automatically when it ends; projects with other members stay visible with the person shown as "A member". Banned → profile, posts, comments and owned projects without other members hidden (not deleted, kept per retention so appeals can restore); projects with other members transfer per the P1.7 system path (longest-serving admin, else archived); pending connection requests, team invitations and join requests withdrawn; owners/admins of affected shared projects notified.
- **Appeals:** one per action, within 30 days (config); the reviewer is never the person who acted, admins included; if no other moderator/admin exists (early pilot), the same admin may decide, flagged "self-review" in the audit log and an admin list; signed appeal links (for suspended/banned users without a session) expire after 30 days and are single-use; review target 7 days (config); decisions and reasons are sent to the user; overturns reverse effects.
- **Hierarchy:** moderators act on members and curators only; only admins act on moderators; actions against an admin need another admin; nobody acts on themselves. Reports about content by a moderator or admin go to an **admin-only queue**. If only one admin exists, actions against that admin are possible only through the audited server CLI (same path as first-admin creation). Every action records actor and target roles in the audit log.
- **Warnings:** no automatic escalation; the case view shows prior warnings and actions within 12 months (config), grouped by reason category; at 3 warnings (config) the form suggests a suspension; declining the suggestion requires a short reason, audited.
- **Extra reportable targets:** join-request decline notes, connection-request notes, join-request messages.
- **Reporter feedback:** a generic notice for every target type ("Thanks — we reviewed your report and took action" / "… and found no violation"), never naming the person or the action; reporters are not told when a report is rejected as abusive (it still counts against them silently); "My reports" entries kept 90 days (config).

**Phase dependants:** P1.12 (retention of moderation evidence; deletion respecting holds), P1.13 (metrics: reports opened/closed), P1.14 (security review of admin functions), P2.3 (messages target), P2.4 (scam signals may open cases), P2.8 (organizations target), P3.3 (challenges target), P3.12 (AI-error queue separate).

**Out of scope:** message and organization targets (enum values present, rejected with 422 until P2.3/P2.8), automated scam detection (P2.4), AI-error queue (P3.12).

---

## 2. Decomposition principles and LOC methodology

**Principles:** one cohesive feature per slice at 300–500 LOC; model + policy first; target adapters per module behind ports (moderation never imports module internals); reporting, content actions, account restrictions and appeals as separate API features; web split into reporting surfaces, moderation console (queue/case), admin extensions (appeals, user detail, abuse actions), and user-facing restriction/appeal pages. TDD: exhaustive unit tests for routing, urgency, effects table, hierarchy and appeal eligibility; integration tests per endpoint with `[SEC-01] authorization` (member, curator, moderator, admin, target owner, reporter); E2E UC-08.

**LOC methodology** (unchanged). All numbers are **estimates**; measure with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=test,e2e <changed paths>`.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PP1.11-S01 | Moderation model, routing and policy | P1.2, P1.4 | ~470 | Vocab, schemas, migration (cases, reports, actions, appeals, restrictions, IP blocks), config, routing/urgency/effects/hierarchy/warning/appeal rules. |
| PP1.11-S02 | Target adapters and owner views | S01, P1.3, P1.5–P1.8, P1.10 | ~380 | `TargetResolver` + `ContentModerationPort` for 9 target kinds, owner hidden/removed views, `ModerationHoldQuery`. |
| PP1.11-S03 | Reporting, opportunity report rules and reporter feedback | S01, S02 | ~460 | `POST /reports` with limits, cases, snapshots, `ReportPort`, OPP-07 tiered rules, configurable auto-hide, My reports, reporter notices. |
| PP1.11-S04 | Case actions on content and warnings | S03 | ~430 | Dismiss/hide/remove/restore/warn, report statuses (incl. silent abusive rejection), owner notifications + essential email with appeal token, warning suggestion override. |
| PP1.11-S05 | Account restrictions, IP blocks and search restriction | S01, S02, S04 | ~480 | Suspend/ban/unsuspend effects (content, sessions, transfers, withdrawals), `UserStatusChanged`, expiry job, direct user actions, admin CLI, sign-in reason/appeal, IP block + search restriction. |
| PP1.11-S06 | Appeals API | S04, S05 | ~330 | Create (session or token), read-only snapshot, decide with reviewer ≠ actor (self-review flag), reversal, review target. |
| PP1.11-S07 | Web reporting surfaces and My reports | S03 | ~380 | `ReportDialog`/`ReportMenuItem` on every item incl. notes, remover "also report", block-confirmation link, My reports page. |
| PP1.11-S08 | Web moderation queue and case detail | S04, S05 | ~470 | Queues (moderation, curation, admin) with urgency and review targets, case detail with snapshots, revisions, history, action form with suggestion/override. |
| PP1.11-S09 | Web appeals console and admin extensions | S05, S06, S08 | ~400 | Appeals queue and decide, self-review list, user detail (reports against, history, direct actions), search-abuse actions (IP block, search restriction). |
| PP1.11-S10 | Web restricted account, appeal pages and owner notices | S04–S06 | ~380 | Account-restricted page, appeal page (session or token, snapshot), hidden/removed owner notices on content cards. |
| | **Total** | | **~4,180** | All ten in range. |

---

## 4. Detailed slice specifications

### PP1.11-S01 — Moderation model, routing and policy

**1. Identity**
- **Feature:** the data and rules for moderation: report reasons; shared schemas; the migration for cases (with queues `moderation`, `curation`, `admin`), reports (with resolution status), actions (with actor/target roles), appeals (with token and self-review flag), user search restrictions and IP blocks; all config values; pure rules for routing, urgency, review targets, action effects, the role hierarchy, warning suggestions and appeal eligibility.
- **Value:** TRS-01/03/04/05 foundations; your hierarchy, appeal and warning decisions.

**2. Traceability**
- **SRS:** TRS-01, TRS-03, TRS-04, TRS-05, TRS-06, OPP-07.
- **Plan tasks:** T1 (vocab, schemas, migration), T2 (urgency, routing, effects table, policy; unit tests).
- **Inherited acceptance:** T2 unit tests.

**3. Scope**
- **Included:**
  - **Vocab:** report reasons (`spam`, `scam_fraud`, `harassment`, `impersonation`, `ip_concern`, `false_information`, `other`) with reason categories for warning grouping; target types `profile`, `post`, `comment`, `project`, `project_update`, `opportunity`, `join_request_decline_note`, `connection_request_note`, `join_request_message`, plus `message`, `organization` (rejected until P2.3/P2.8).
  - **Config:** `REPORTS_PER_USER_PER_DAY=10`, `URGENT_REVIEW_TARGET_HOURS=24`, `APPEAL_WINDOW_DAYS=30`, `APPEAL_REVIEW_TARGET_DAYS=7`, `APPEAL_TOKEN_TTL_DAYS=30`, `WARNING_WINDOW_MONTHS=12`, `WARNING_SUGGEST_THRESHOLD=3`, `MY_REPORTS_RETENTION_DAYS=90`, `AUTO_HIDE_THRESHOLDS` (per target type; opportunities per P1.10, others disabled), `OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS=7`, `IP_BLOCK_DEFAULT_HOURS`.
  - **Migration `p1_11_moderation`:**
    - `moderation_cases`: `id`, `targetType`, `targetId`, `targetOwnerId?`, `queue { moderation, curation, admin }`, `status { open, resolved }`, `urgent`, `reportCount`, `distinctReporterCount`, `reviewDueAt?`, `openedAt`, `resolvedAt?`, `resolvedBy?`, `activeKey` UNIQUE nullable (one open case per target).
    - `reports`: `id`, `caseId`, `reporterId`, `targetType`, `targetId`, `reason`, `details?` (≤ 1,000), `status { pending, actioned, no_violation, rejected_abusive }`, `createdAt`, `resolvedAt?`; UNIQUE (`reporterId`, `targetType`, `targetId`); index (`reporterId`, `createdAt`).
    - `moderation_actions`: `id`, `caseId?`, `actorId`, `actorRole`, `action`, `targetType`, `targetId`, `subjectUserId?`, `subjectRole?`, `reason`, `reasonCategory?`, `expiresAt?`, `suggestionOverrideReason?`, `reversedByAppealId?`, `createdAt`.
    - `appeals`: `id`, `actionId` UNIQUE (one per action), `userId`, `message` (≤ 2,000), `status { open, upheld, overturned }`, `decidedBy?`, `decisionReason?`, `selfReview` (bool), `reviewDueAt`, `createdAt`, `decidedAt?`.
    - `appeal_tokens`: `id`, `actionId`, `tokenHash` UNIQUE, `expiresAt`, `usedAt?`.
    - `user_search_restrictions`: `userId` PK, `until`, `reason`, `createdBy`, `createdAt`.
    - `ip_blocks`: `ipHash` PK, `scope { search }` (A-1), `until`, `reason`, `createdBy`, `createdAt`.
  - **Domain:**
    - `routing.ts`: opportunity → `curation`; target owner (or, for notes, their author) with role moderator/admin → `admin`; else `moderation`.
    - `urgency.ts`: urgent if any report is `scam_fraud`; `reviewDueAt = openedAt + URGENT_REVIEW_TARGET_HOURS` for urgent cases.
    - `effects.ts`: action → effect table (`hide_content` → `moderationStatus = hidden`; `remove_content` → `removed`; `restore_content` → `visible`; `warn_user` → notice only; `suspend_user` → status `suspended` + `until`; `ban_user` → `banned`; `unsuspend_user` → `active`), with the reverse effect for appeal overturns.
    - `hierarchy.ts`: `canAct(actor, subjectRole)` — moderators on members/curators; admins on moderators and other admins (not themselves); curators only `dismiss` on curation cases (plan); nobody on themselves.
    - `warnings.ts`: `suggestSuspension(priorWarningsInWindow) ≥ threshold`.
    - `appeal-rules.ts`: eligible actions (hide, remove, warn, suspend, ban), within window, one per action; reviewer must differ from the actor unless no other moderator/admin exists → `selfReview = true`.
- **Founder choices for S01a (D-447):** five reason groups for display, exact reason stored on reports and actions; IP blocks keyed by IP hash + scope; `OPP_UNDER_REVIEW_REPORTERS` (3, 2–10) and `OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS` (7, 1–30) as settings, changes audited by a check at API start; `AUTO_HIDE_THRESHOLDS` empty by default; the "hidden by" column (A-7) in this migration; plain account IDs (P1.12 note and counsel item added).
- **Founder rules for S01b (D-449):** urgent review target from the first scam report; curators dismiss/hide/restore on curation cases only; moderators not on the curation queue; suggestion counts warnings only, overturned ones excluded; appeal reviewer: moderator action → another moderator or admin, admin action → another admin, else self-review, marked in the case and audited; appeals allowed after a suspension ended (within 30 days); highest role counts.
- **Excluded:** services and routes.
- **Behavior after:** schema applied; rules exhaustively tested.
- **Edge cases:** a case's target owner promoted to moderator while the case is open → queue stays as opened (A-2); report on a target with an open case → attaches.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `packages/shared/src/vocab/reportReasons.ts`, `src/schemas/moderation.ts`, `locales/en/moderation.json` | New | Vocab, contracts | T1 |
| `apps/api/prisma/schema.prisma` + migration | Existing / new (generated) | Tables | T1 |
| `apps/api/src/modules/moderation/domain/{routing.ts, urgency.ts, effects.ts, hierarchy.ts, warnings.ts, appeal-rules.ts, case.ts, report.ts}` | New | Rules | T2 + your decisions |
| `apps/api/src/config/env.ts`, `.env.example` | Existing | Config values | Your decisions |
| `apps/api/src/modules/moderation/index.ts`, `src/modules/index.ts` | New/existing | Module | Wiring |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Vocab, schemas, strings base | New | 110 |
| `schema.prisma` | Modified | 120 |
| Domain files | New | 200 |
| Config | Modified | 30 |
| Module wiring | New/modified | 10 |
| **Total** | | **~470** |

**6. Implementation steps:** unit tests for every rule (routing incl. admin queue; urgency and review target; effects and reversals; hierarchy matrix incl. self; warning threshold; appeal eligibility incl. self-review) → domain → vocab/schemas → migration (no drift).

**7. Testing plan:** the unit tests above; integration — one open case per target (`activeKey`), unique report per reporter/target, one appeal per action.

**8. Acceptance criteria:** schema applied; routing, urgency, effects, hierarchy, warning and appeal rules pass exhaustive tests.

**9. Dependencies and integration:** prerequisites P1.2 (audit, roles), P1.4; provides model and rules; downstream all slices. Unresolved: A-1, A-2.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: **S01a 777 added** (≈516 hand-written + 202 generated migration + 59 re-aligned; kept as one slice, D-448; auto-hide counts 3–1,000); **S01b 324** (28 rule tests; choices D-449, D-451).

---

### PP1.11-S02 — Target adapters and owner views

**1. Identity**
- **Feature:** each module exposes a moderation adapter so moderation never imports module internals: `TargetResolver` (exists/visible to a viewer, owner and owner role, snapshot excerpt for moderators) and `ContentModerationPort` (set `moderationStatus`, read it), for profiles, posts, comments, projects, project updates, opportunities, join-request decline notes, connection-request notes and join-request messages. Read paths show owners "Hidden by moderators" notices or "Removed by moderators" placeholders while others see nothing. `ModerationHoldQuery` is implemented.
- **Value:** TRS-01 (all targets wired), TRS-04 effects, your owner-view decision, P1.6/P1.8 commitments.

**2. Traceability**
- **SRS:** TRS-01, TRS-04, TRS-05, NET-14.
- **Plan tasks:** T3 (target adapters), T7 (read paths respect `moderation_status`; owner notice).
- **Inherited acceptance:** "[TRS-04] … `remove_content` hides it from the feed, search and direct GET for others".

**3. Scope**
- **Included:**
  - Ports in `moderation/application/ports.ts`; adapters: `profiles/moderation-adapter.ts` (status via users/profile; snapshot = name, headline), `content/moderation-adapter.ts` (post, comment, project update; snapshot uses P1.8 revisions incl. frozen copies), `projects/moderation-adapter.ts` (project; team owner), `opportunities/moderation-adapter.ts` (opportunity; uses P1.10 hooks: `hidden`, `reviewState`), `projects/team-moderation-adapter.ts` (join-request decline notes, join-request messages), `network/moderation-adapter.ts` (connection-request notes; reporter must be the recipient). Notes gain a `moderationStatus` column (migration in this slice) so hidden/removed notes render as placeholders.
  - Adapters registered in `container.ts` by target type.
  - **Owner views:** DTO mappers for posts, comments, updates, projects, profiles and notes return, for the owner, `moderation: { state: 'hidden' | 'removed', reasonCode, appealHref }` (removed → body replaced by a placeholder); for others the existing policies already return 404/omit (P1.6/P1.8 policies check `moderationStatus`).
  - **Index/caches:** status changes emit module events (`ProjectUpdated` with moderation, `ProfileUpdated`), so search (P1.9) and preview caches (P1.3/P1.6/P1.10) update.
  - **`ModerationHoldQuery.hasOpenCase(targetType, id)`** implemented over `moderation_cases` (open) and injected where P1.6 (project purge) and P1.8 (revision retention) use the stub.
- **Excluded:** report and action services (S03–S05).
- **Behavior after:** every target can be resolved and moderated through ports; owners see moderation notices.
- **Edge cases:** a removed project comment thread → replies stay (P1.8 rule) with placeholder; a hidden profile → 404 to others; owner of a removed opportunity is the curator (no owner notice; A-3).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/moderation/application/ports.ts` | New | `TargetResolver`, `ContentModerationPort` | Plan |
| `apps/api/src/modules/{profiles,content,projects,opportunities,network}/moderation-adapter.ts`, `projects/team-moderation-adapter.ts` | New | Adapters | T3 |
| Note tables (`project_join_requests`, `connections`) `moderationStatus` columns | Migration | Note moderation | Your decision (extra targets) |
| DTO mappers in profiles, content, projects, network | Existing | Owner views | T7 + your decision |
| `apps/api/src/modules/moderation/application/moderation-hold.query.ts`, `container.ts` | New/existing | Hold query injection | P1.6/P1.8 commitments |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Ports | New | 30 |
| Six adapter files | New | 210 |
| Note columns (schema) | Modified | 10 |
| Mapper owner views | Modified | 80 |
| Hold query + container | New/modified | 50 |
| **Total** | | **~380** |

**6. Implementation steps:** contract tests per adapter (resolve, visibility for a viewer, owner, snapshot, set status) → adapters → owner-view mapper changes (update module tests) → hold query + injection.

**7. Testing plan:** each adapter's contract test; removed post absent from feed, search and direct GET for others, owner sees placeholder (plan); hidden comment visible to its author with notice; hold query blocks project purge and revision purge while a case is open.

**8. Acceptance criteria:** all R1 targets and the three note types are moderatable through ports; owners see the notices; holds work.

**9. Dependencies and integration:** prerequisites S01, P1.3, P1.5–P1.8, P1.10; provides adapters and hold query; downstream S03–S06, P2.3/P2.8 (more adapters). Unresolved: A-3.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: **S02a 490** (ports, registry, nine targets, holds; 10 contract tests; D-455 to D-458); **S02b 369** (columns in 0014, owner views for posts/updates/comments; D-459 to D-464); **S02c 390** (projects, profiles, notes, search/previews; D-465 to D-468).

---

### PP1.11-S03 — Reporting, opportunity report rules and reporter feedback

**1. Identity**
- **Feature:** members report any visible target with a reason (and optional details), within limits (1 per target, 10 per day). Each report attaches to or opens a case in the right queue; scam/fraud makes it urgent with a review target; the reported version is frozen as evidence. Opportunity reports follow P1.10's rules exactly. Rejected reports count against the reporter. Reporters see their reports in "My reports" (90 days) and receive generic outcome notices. The P1.8 `ReportPort` (remover's "also report") is implemented.
- **Value:** TRS-01, TRS-03, OPP-07; P1.8 and P1.10 commitments.

**2. Traceability**
- **SRS:** TRS-01, TRS-03, OPP-07.
- **Plan tasks:** T4 (dedupe, case attach/create, urgency, OPP-07 threshold). API row `POST /reports`.
- **Inherited acceptance:** "[TRS-01] all six R1 target types reportable; an invalid reason → 422; a report on an invisible target → 404; a duplicate → 409"; "[TRS-03] a `scam_fraud` report makes the case urgent and first in the queue"; "[OPP-07] 2 reports → normal; the 3rd distinct reporter → `under_review`; the case is in the curation queue, not the moderation queue".

**3. Scope**
- **Included:**
  - `POST /reports` (`socialAction`, `rateLimit('report')`): `{ targetType, targetId, reason, details? }`; target resolved and visible to the reporter (else 404); self-report → 422; duplicate → 409 `ALREADY_REPORTED`; daily limit → 429 `REPORT_DAILY_LIMIT`; `message`/`organization` → 422 until enabled.
  - In one transaction: attach or open the case (routing, urgency, `reviewDueAt`), increment counts, insert the report, call `ContentSnapshots.freeze(targetType, targetId, caseId)` for content targets (P1.8), publish `ReportCreated`.
  - **Opportunity rules (P1.10 commitment, exact):**
    - every opportunity report opens/attaches a `curation` case; scam/fraud → urgent;
    - `distinctReporterCount ≥ 3` → `reviewState = under_review` via the opportunities port (badge + demotion, P1.10-S04), audited;
    - a single `scam_fraud` report → instant hide (`hidden = true`, reason `auto_scam_report`, P1.10-S02 hook) **only if** the listing is unverified **and** the reporter is verified, not restricted, and older than `OPP_REPORTER_MIN_ACCOUNT_AGE_DAYS`; verified listings are never auto-hidden (badge + urgent case);
    - limits (1 per listing, 10/day) shared with all targets;
    - every report, auto-hide and badge audited (`opportunity.report`, `opportunity.auto_hide`, `opportunity.under_review`).
  - **Configurable auto-hide** for other target types (`AUTO_HIDE_THRESHOLDS`, disabled by default) — same code path, inactive.
  - **Reporter abuse tracking:** a count of `rejected_abusive` reports per reporter (S04 sets the status); crossing a config threshold adds the reporter to the P1.9 abuse list (`search_abuse_events` gets a `kind: report_abuse` row, A-4) for admin review.
  - **`ReportPort`** implementation used by P1.8 (remover's optional report) and the P1.7 block-confirmation link.
  - **My reports** `GET /me/reports?cursor=` (90-day retention via a purge job): target type, created date, status `open | reviewed` (no details about outcome beyond the generic notice).
  - **Reporter notices** (handler on case resolution, S04): `report.reviewed_action_taken` or `report.reviewed_no_violation` with identical wording per target type; `rejected_abusive` → the "no violation" notice (A-5); notification types added to the P1.4 registry.
- **Excluded:** actions (S04, S05); web (S07).
- **Behavior after:** reporting works for all targets with the agreed limits and opportunity rules.
- **Edge cases:** the 3rd report from the same reporter (not distinct) doesn't count; a report on a target whose case was resolved → new case; reporter blocked by the target owner → can still report content they could see (A-6).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/moderation/application/report.service.ts`, `opportunity-report.rules.ts` | New | Reporting, OPP rules | T4 + P1.10 commitment |
| `apps/api/src/modules/moderation/infrastructure/prisma-case.repository.ts`, `prisma-report.repository.ts` | New | Persistence | T4 |
| `apps/api/src/modules/moderation/http/reports.routes.ts` | New | `POST /reports`, `GET /me/reports` | Plan |
| `apps/api/src/modules/moderation/notifications.ts` | New | Reporter notices | Your decision |
| `apps/api/src/modules/content/application/ports.ts` (ReportPort binding), `container.ts` | Existing | Replace stub | P1.8 commitment |
| `apps/api/src/jobs/my-reports-purge.ts` | New | 90-day purge | Your decision |
| `packages/shared/src/notifications/types.ts`, codes | Existing | Types, codes | — |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `report.service.ts` | New | 140 |
| `opportunity-report.rules.ts` | New | 70 |
| Repositories | New | 100 |
| Routes | New | 45 |
| Notifications | New | 35 |
| ReportPort binding, purge job | New/modified | 40 |
| Types, codes | Modified | 30 |
| **Total** | | **~460** |

**6. Implementation steps:** integration tests (`moderation.reports.test.ts`, `moderation.opportunity-reports.test.ts`) → repositories → service → OPP rules → routes → notices → ReportPort binding → purge.

**7. Testing plan:** [TRS-01] all R1 targets + three note types reportable; invalid reason → 422; invisible target → 404; duplicate → 409 (plan); 11th report in a day → 429; [TRS-03] scam/fraud → urgent with `reviewDueAt` and first in the queue (plan); **[OPP-07 / P1.10 rules]** 2 reports normal, 3rd distinct → `under_review` in the curation queue (plan); instant hide for an unverified listing by an established verified reporter; no instant hide when the listing is verified or the reporter is new (< 7 days) or restricted; limits; audit entries for each step; snapshot frozen on report; ReportPort from the remover's dialog creates a report; My reports lists entries and purges after 90 days; reporter notices use identical wording; abusive rejection gives the "no violation" notice and increments the reporter's count.

**8. Acceptance criteria:** every reportable target can be reported within limits; cases route and prioritise correctly; opportunity rules match P1.10 exactly; reporters get generic feedback.

**9. Dependencies and integration:** prerequisites S01, S02, P1.8 (`ContentSnapshots`), P1.10 hooks, P1.9 abuse list; provides report API, cases, notices; downstream S04, S07, S08. Unresolved: A-4, A-5, A-6.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: **S03a 479** (reporting, cases, snapshots; D-469 to D-472); **S03b 512** (opportunity report rules, dormant auto-hide, report abuse, My reports, reporter notices; D-473, D-474: kept as one slice, a recorded exception).

---

### PP1.11-S04 — Case actions on content and warnings

> **Split (D-475, D-478):** **S04a** the actions (dismiss, hide, remove, restore, warn; "also warn" with hide or remove, D-476; single reports marked abusive, D-475; the suggestion check with its reason on the action, D-476) and P1.10's curator steps closing a reported listing's case with their own codes (D-477); **S04b** the queue list and the case view; **S04c** the owner notices, the essential email, appeal links and the `moderation_case` resolver (with a per-action event). Actual LOC: **S04a 496**; **S04b 446** (queues with the closed-case filter, case view with 5-minute evidence links, the view audit and the owner's name/role/status, D-480); **S04c 170** plus 42 lines of texts (owner notices and essential emails, the reason group in plain words, sign-in appeal links, restore in-app only, the automatic-hide wording; D-482).

**1. Identity**
- **Feature:** moderators (and curators for dismissals on curation cases, admins on the admin queue) act on cases: dismiss, hide, remove, restore, or warn, always with a reason (≥ 5 characters) and reason category. The action applies its effect through the target port, writes `moderation_actions` with actor and subject roles, audits, resolves the case and sets each report's status (`actioned`, `no_violation`, or `rejected_abusive`). Owners are notified in-app and by essential email with the reason and an appeal link (signed token, single-use, 30 days). Warning history and the suspension suggestion are returned for the case; declining the suggestion requires an audited reason.
- **Value:** TRS-04 (content actions, warnings), TRS-05, TRS-06.

**2. Traceability**
- **SRS:** TRS-04, TRS-05, TRS-06, NET-14.
- **Plan tasks:** T5 (act in one transaction: effect, action, audit, resolve, event; outbox → notification + email). API rows `GET /moderation/cases`, `GET /moderation/cases/:id`, `POST /moderation/cases/:id/actions`.
- **Inherited acceptance:** "[TRS-04] each action without a reason → 422; `remove_content` hides it …; a member cannot call moderation endpoints"; "[TRS-05] the owner gets a notification and an email with the reason and appeal link"; "[TRS-06] each action has an audit row with the reason".

**3. Scope**
- **Included:**
  - `GET /moderation/cases?queue=&status=open&cursor=` (role-gated: moderators → moderation, curators → curation, admins → all incl. admin): ordered urgent first, then `reviewDueAt`, report count, oldest; each with target snapshot (via resolver), owner and owner role, reports (reason, details; reporter IDs shown to moderators only), and `overdue` flag.
  - `GET /moderation/cases/:id`: + frozen snapshots and link to the P1.8 audited revisions API; subject's prior warnings/actions within the window grouped by reason category; `suggestSuspension` flag.
  - `POST /moderation/cases/:id/actions` `{ action: dismiss|hide_content|remove_content|restore_content|warn_user, reason, reasonCategory, reportResolution?: 'no_violation' | 'rejected_abusive', declineSuggestionReason? }`: hierarchy and queue checks; one transaction → effect via port, action row, audit (`moderation.<action>` with actor/subject roles), case resolved, reports statused (`dismiss` → `no_violation` or `rejected_abusive`; content actions → `actioned`), event `ModerationActionTaken`. If `suggestSuspension` and the action isn't a suspension → `declineSuggestionReason` required (audited).
  - **Owner notification** (outbox handler): in-app `moderation.content_removed` / `moderation.content_hidden` / `moderation.warning` with `reasonCode` and appeal link; **essential email** (sent regardless of preferences; P1.1 mail pipeline) with the same content and a signed appeal link (`appeal_tokens`, single-use, 30 days).
  - Resolver `moderation_case` for P1.4 (appeal href).
  - Curators: only `dismiss` on curation cases (listing changes via P1.10 curation endpoints); a curation case is also resolved when P1.10's mark-checked/close/archive/unhide is used on the listing (handler, resets `reviewState`).
- **Excluded:** account actions (S05); appeals (S06); UI (S08).
- **Behavior after:** content moderation works end to end with notifications.
- **Edge cases:** restoring content that was hidden by an earlier action → `visible`; acting on an already-resolved case → 409; target deleted by owner meanwhile → action on the record still applies (evidence kept).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/moderation/application/moderation.service.ts`, `case-query.service.ts` | New | Actions, queues | T5 |
| `apps/api/src/modules/moderation/infrastructure/prisma-action.repository.ts`, `prisma-appeal-token.repository.ts` | New | Persistence | T5 |
| `apps/api/src/modules/moderation/http/moderation.routes.ts` | New | Case routes | Plan |
| `apps/api/src/modules/moderation/notifications.ts`, `email/moderation-outcome.ts` | Existing/new | Owner notices, email template | TRS-05 |
| `apps/api/src/modules/opportunities/...` handler | Existing (P1.10) | Resolve curation cases on curator actions | OPP-07 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `moderation.service.ts` | New | 140 |
| `case-query.service.ts` | New | 80 |
| Repositories | New | 60 |
| Routes | New | 50 |
| Notifications + email template | New/modified | 60 |
| Curation handler, strings | Modified | 40 |
| **Total** | | **~430** |

**6. Implementation steps:** integration tests (`moderation.actions.test.ts`) → repositories → case query → service → routes → notifications/email → curation handler.

**7. Testing plan:** [TRS-04] each action without a reason → 422; remove hides from feed, search and direct GET for others (owner placeholder); member → 403 on all moderation endpoints (plan); hierarchy (moderator on moderator → 403; admin queue for moderator-owned content); [TRS-05] owner notification + email with reason and appeal link (Mailpit in integration via fake mailer) (plan); token single-use and expiry; [TRS-06] audit with reason and roles (plan); dismiss statuses; suggestion decline requires reason; queue ordering incl. overdue.

**8. Acceptance criteria:** moderators act on content within the hierarchy, every action is audited with roles and reason, and owners are notified with an appeal link.

**9. Dependencies and integration:** prerequisites S03, P1.2, P1.4, P1.1 (mailer); provides action API and events; downstream S05, S06, S08, S10. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.11-S05 — Account restrictions, IP blocks and search restriction

**1. Identity**
- **Feature:** suspend (with `until`), ban and unsuspend accounts from a case or directly, within the hierarchy. Effects: status change, sessions revoked, content hidden reversibly (suspension: profile, posts, comments; ban: also owned projects without other members), shared projects transferred on ban (P1.7 system path), pending requests/invites withdrawn on ban, shared-project owners notified, `UserStatusChanged` published (search, previews), automatic restoration when a suspension ends. The sign-in error includes the reason and appeal link. Single-admin actions against the only admin run through an audited CLI. Admins can temporarily block an IP hash from search and restrict an account's search access.
- **Value:** TRS-04 (account actions), TRS-05, TRS-06; P1.1, P1.3, P1.9 commitments.

**2. Traceability**
- **SRS:** TRS-04, TRS-05, TRS-06, TRS-02 (withdrawals), SEC-03 (session revocation).
- **Plan tasks:** T5 (suspend/ban effects), API row `POST /moderation/users/:id/actions`; P1.1 auth change (reason, appeal URL).
- **Inherited acceptance:** "`suspend_user` revokes sessions and blocks sign-in until `until`"; P1.9: "temporary IP block (expiring, audited) and account search restriction using the 'Search abuse' list" (task + test).

**3. Scope**
- **Included:**
  - `POST /moderation/cases/:id/actions` and `POST /moderation/users/:id/actions` with `suspend_user` (`until`), `ban_user`, `unsuspend_user` (reason, category, hierarchy).
  - **Effects (one transaction + outbox):** users status/`suspendedUntil`; `SessionService.revokeAll`; mark the user's content `moderationStatus = hidden` with `hiddenBy = account_restriction` (posts, comments, profile; on ban also owned projects without other members) so restoration only touches what the restriction hid (A-7); projects with other members unchanged — the person appears as "A member" via the P1.7 display path (A-8); on ban: `OwnershipService.systemTransferOnAccountDeletion`-style transfer for owned projects with members (longest-serving admin, else archived), withdraw pending connection requests (P1.5), invitations and join requests (P1.7), notify affected project owners/admins (`project.member_restricted`); publish `UserStatusChanged` (P1.3 meta invalidation, P1.9 index removal); audit with roles.
  - **Suspension end:** job every 15 minutes → `suspendedUntil ≤ now` → status `active`, restore content hidden by the restriction, `UserStatusChanged`, notify the user. `unsuspend_user` does the same immediately.
  - **Sign-in error (P1.1 commitment):** `ACCOUNT_SUSPENDED`/`ACCOUNT_BANNED` now include `{ reasonCode, appealUrl (signed token link), suspendedUntil }`.
  - **Single-admin CLI:** `npm run moderation:act -- --target <userId> --action <…> --reason "<…>"` (server-side, audited as `system` with the operator), used for actions against the only admin.
  - **IP block and search restriction (P1.9 commitment):** `POST /admin/search-abuse/ip-blocks` `{ ipHash, hours, reason }` and `DELETE …/:ipHash`; `POST /admin/users/:id/search-restriction` `{ until, reason }` and `DELETE`; expiring; audited; P1.9's `searchRateLimit` middleware rejects blocked IP hashes and restricted users with 403 `SEARCH_RESTRICTED` (translated message); entries listed from the abuse page.
- **Excluded:** appeals (S06); UI (S09, S10).
- **Behavior after:** account restrictions apply all effects reversibly and visibly to the right people.
- **Edge cases:** suspending an already suspended user extends `until`; banning a project owner whose only co-member is blocked by them → transfer still applies (system path); content the user deleted themselves stays deleted on restore.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/moderation/application/account-restriction.service.ts` | New | Suspend/ban/unsuspend effects | T5 + decisions |
| `apps/api/src/modules/moderation/application/ports.ts` | Existing | `UserContentRestrictionPort` (modules hide/restore a user's content), `OwnershipPort` | Layering |
| Module adapters (`content`, `profiles`, `projects`, `network`) | Existing (S02) | Bulk hide/restore by user; withdrawals | Your decision |
| `apps/api/src/jobs/suspension-expiry.ts` | New | Restore on expiry | Your decision |
| `apps/api/src/modules/identity/application/auth.service.ts` | Existing (PP1.1-S06) | Reason + appeal URL | P1.1 commitment |
| `apps/api/scripts/moderation-act.ts` | New | Single-admin CLI | Your decision |
| `apps/api/src/modules/search/...` (`search-rate-limit.ts`), `moderation/http/admin-search-abuse-actions.routes.ts` | Existing/new | IP block, search restriction | P1.9 commitment |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `account-restriction.service.ts` | New | 150 |
| Ports + module bulk adapters | New/modified | 110 |
| Expiry job | New | 35 |
| Auth error change | Modified | 20 |
| CLI | New | 40 |
| IP block / search restriction routes + middleware | New/modified | 85 |
| Codes, notification types | Modified | 40 |
| **Total** | | **~480** |

**6. Implementation steps:** integration tests (`moderation.accounts.test.ts`, `moderation.search-abuse.test.ts`) → ports and bulk adapters → service → expiry job → auth error → CLI → IP block/search restriction.

**7. Testing plan:** suspend → sessions revoked, sign-in blocked until `until` with reason and appeal URL (plan); profile, posts, comments hidden from others and restored at expiry; shared projects show "A member"; ban → content hidden (not deleted), owned shared projects transferred (or archived without admins), pending requests/invites withdrawn, affected owners notified; `UserStatusChanged` → profile meta invalidated, search documents removed; hierarchy (moderator suspending a moderator → 403; admin queue); single-admin CLI audited; **IP block**: blocked IP hash gets 403 on search until expiry, audited; **search restriction**: restricted user gets 403 on search until expiry, audited (P1.9 task test).

**8. Acceptance criteria:** suspensions and bans apply and reverse all effects as decided; sign-in shows the reason and appeal link; IP blocks and search restrictions work and expire (P1.9 commitment).

**9. Dependencies and integration:** prerequisites S01, S02, S04, P1.1, P1.5, P1.7 (system transfer), P1.9; provides restriction API, events, CLI; downstream S06, S09, S10. Unresolved: A-7, A-8.

**10. Definition of done:** global DoD plus the acceptance criteria. Split (D-484): S05a core restrictions, S05b ban extras and the CLI, S05c IP blocks and search restriction. Actual LOC: **S05a 593** (kept as one, D-486; includes the worker registration fix); **S05b 170** (ban: shared projects pass to the longest-serving admin or are archived, pending requests and invitations end silently, the teams are told; the single-admin command; D-487); **S05c 316** (IP blocks and account search restrictions for admins, audited and expiring, 403 SEARCH_RESTRICTED; D-489).

---

### PP1.11-S06 — Appeals API

**1. Identity**
- **Feature:** users appeal an eligible action once, within 30 days, either signed in or through the single-use signed email link (for suspended or banned users). The appellant sees a read-only snapshot of removed content. Appeals open a case in the moderation queue with a 7-day review target. A different moderator or admin decides (upheld or overturned) with a reason; if no other reviewer exists, the same admin may decide and the appeal is flagged "self-review". Overturns reverse the effects (restore content, unsuspend/unban), all audited, and the user is notified of the decision.
- **Value:** TRS-05 (appeal link), TRS-06.

**2. Traceability**
- **SRS:** TRS-05, TRS-06.
- **Plan tasks:** T6 (appeals: create, decide, reverse effects). API rows `POST /appeals`, `GET /moderation/appeals`, `POST /moderation/appeals/:id/decide`.
- **Inherited acceptance:** "[TRS-05] … an appeal → decide overturned → content restored".

**3. Scope**
- **Included:**
  - `GET /appeals/context?actionId=` (session, subject only) or `?token=` (token valid, unused, not expired): action summary (type, reason, date), eligibility, and for removed content a read-only snapshot (frozen version); `Cache-Control: no-store`.
  - `POST /appeals` `{ actionId, message }` (session) or `{ token, message }` (no session): eligibility rules (S01); one per action (409); window (410 `APPEAL_WINDOW_CLOSED`); token marked used; opens an `appeal` case (`queue = moderation`, or `admin` when the action was taken by an admin on a moderator — A-9) with `reviewDueAt`; audited.
  - `GET /moderation/appeals?status=open&cursor=` (moderator/admin; excludes appeals on actions the viewer took unless self-review is the only option); `POST /moderation/appeals/:id/decide` `{ decision: upheld|overturned, reason }`: reviewer ≠ actor unless no other eligible reviewer exists → `selfReview = true` (audited, listed in S09); overturn → reverse effect (S01 table) via ports (restore content, unsuspend/unban incl. content restoration and `UserStatusChanged`), action marked `reversedByAppealId`; user notified (`moderation.appeal_decided`, in-app + essential email).
  - `GET /admin/appeals/self-reviews` (admin) for the self-review list.
- **Excluded:** UI (S09, S10).
- **Behavior after:** appeals work end to end with reviewer separation.
- **Edge cases:** appeal on a `dismiss` → not eligible; ban overturned after a project was transferred → the transfer is not reverted automatically (A-10), the user is notified; token for an action already appealed → 409.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/moderation/application/appeal.service.ts` | New | Create, decide, reverse | T6 |
| `apps/api/src/modules/moderation/infrastructure/prisma-appeal.repository.ts` | New | Persistence | T6 |
| `apps/api/src/modules/moderation/http/appeals.routes.ts` | New | Routes | Plan |
| `apps/api/src/modules/moderation/notifications.ts`, `email/appeal-decision.ts` | Existing/new | Decision notices | TRS-05 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `appeal.service.ts` | New | 140 |
| `prisma-appeal.repository.ts` | New | 55 |
| `appeals.routes.ts` | New | 70 |
| Notifications + email | New/modified | 40 |
| Codes, schemas | Modified | 25 |
| **Total** | | **~330** |

**6. Implementation steps:** integration tests (`moderation.appeals.test.ts`) → repository → service → routes → notices.

**7. Testing plan:** appeal via session and via token (single-use, 30-day expiry); one per action; window; snapshot only for the subject; overturned → content restored (plan) / account unsuspended with content restored; reviewer = actor → 403 unless no other reviewer → self-review flagged and audited; decision notified; audit rows.

**8. Acceptance criteria:** appeals are available once per action within 30 days, decided by someone other than the actor (or flagged self-review), and overturns reverse effects (TRS-05).

**9. Dependencies and integration:** prerequisites S04, S05; provides appeals API; downstream S09, S10. Unresolved: A-9, A-10.

**10. Definition of done:** global DoD plus the acceptance criteria. Split (D-491): S06a the appeal context and making appeals (signed in or by token; appeals are their own list, not a case), S06b reviewing, deciding, reversing, self-review (admins only) and the decision notices. Actual LOC: **S06a 368**; **S06b 467** (reviewers' list, deciding with reviewer separation and admin-only self-review, overturns reversing the effect, outcome-only notices and email; D-493).

---

### PP1.11-S07 — Web reporting surfaces and My reports

**1. Identity**
- **Feature:** a shared `ReportDialog` (reason, optional details ≤ 1,000, limits and duplicate messages, generic thanks) reachable through `ReportMenuItem` on profiles, posts, comments, projects, project updates, opportunities, connection-request notes (recipient), join-request messages (deciders) and decline notes (requester); the P1.8 remover's "also report" checkbox enabled; the P1.7 block confirmation's report link enabled; "My reports" page.
- **Value:** TRS-01 in the UI; P1.7/P1.8 commitments.

**2. Traceability**
- **SRS:** TRS-01, NET-14, UI-05.
- **Plan tasks:** T8 (report dialog everywhere). Files `features/reports/components/{ReportDialog, ReportMenuItem}.tsx` and existing cards.
- **Inherited acceptance:** "all reportable targets are wired" (DoD).

**3. Scope**
- **Included:** `ReportDialog`, `ReportMenuItem`; integration into `PostCard`, `CommentItem`, `ProjectUpdateCard`, `ProjectPage`, `ProfileHeader`/`ProfileMoreMenu`, `OpportunityPage`, `RequestCard` (connection notes), `JoinRequestsPanel` (messages), the join-decline notice; `RemoveCommentDialog`/`RemoveUpdateDialog` "also report" enabled; `BlockConfirmDialog` report link; `MyReportsPage` (`/settings/reports`); strings `moderation.json`.
- **Excluded:** moderation console (S08).
- **Behavior after:** users can report anything reportable from where they see it.
- **Edge cases:** daily limit reached → message with retry; already reported → "You already reported this"; own content → no report item.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/reports/components/{ReportDialog, ReportMenuItem}.tsx`, `pages/MyReportsPage.tsx` | New | Reporting UI | Plan + decision |
| Existing cards/menus (feed, projects, profile, opportunities, network, teams) | Existing | Add report items | Plan |
| `apps/web/src/features/reports/api.ts`, `hooks.ts` | New | Calls | Wiring |
| `packages/shared/locales/en/moderation.json` | Existing (S01) | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `ReportDialog.tsx`, `ReportMenuItem.tsx` | New | 120 |
| `MyReportsPage.tsx` | New | 60 |
| Integrations (≈ 10 files) | Modified | 120 |
| API/hooks | New | 30 |
| Strings | Modified | 50 |
| **Total** | | **~380** |

**6. Implementation steps:** component tests → dialog and menu item → integrations → My reports → strings.

**7. Testing plan:** E2E — report a post as scam (UC-08 start), report a profile, an opportunity, a connection-request note; duplicate and limit messages; "also report" from a comment removal; block confirmation link opens the dialog; My reports shows entries. Axe passes.

**8. Acceptance criteria:** every reportable target has a working report action; My reports lists the user's reports.

**9. Dependencies and integration:** prerequisites S03; P1.5–P1.10 UI components; provides reporting UI; downstream S08. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Split (D-495): S07a the dialog, the menu item, My reports and the public items; S07b the private notes, "also report" and the block link. Actual LOC: **S07a 359** (web; plus the API profile link fixed to `/u/<id>`); **S07b 187** (the three private notes, "also report" in the comment and update remove dialogs and the block dialog, reported first since a removed item or blocked profile can no longer be reported; D-497).

---

### PP1.11-S08 — Web moderation queue and case detail

**1. Identity**
- **Feature:** the admin-console Moderation section with queues per role (Moderation for moderators/admins, Curation for curators/admins, Admin for admins), ordered urgent first with review-target countdowns and overdue flags; a case detail page with the target snapshot and frozen versions, access to revisions (P1.8, audited), the reports, the subject's history grouped by reason category, and an action form (action, reason, category, `until`, report resolution, suggestion banner with required override reason).
- **Value:** TRS-03, TRS-04 in the console; OPP-07 curation queue.

**2. Traceability**
- **SRS:** TRS-03, TRS-04, TRS-06, OPP-07.
- **Plan tasks:** T8 (moderation console, curation queue). Files `features/admin/moderation/{pages/ModerationQueuePage.tsx, pages/CaseDetailPage.tsx, components/ActionForm.tsx}`, `features/admin/curation/pages/CurationQueuePage.tsx`.
- **Inherited acceptance:** "Urgent badge, sorting, reason required" (plan).

**3. Scope**
- **Included:** sections registered (P1.2 registry): Moderation, Curation queue (inside P1.10's Opportunities section as a "Reports" tab), Admin queue; `ModerationQueuePage` (tabs by queue, filters, urgent badge, countdown); `CaseDetailPage` (snapshot, frozen versions, "View revisions" opening the audited revisions view, reports list, history, `ActionForm`); `ActionForm` (React Hook Form; reason ≥ 5; category; `until` for suspensions; report resolution for dismiss; suggestion banner and override reason); curators see only dismiss + links to the listing editor; strings.
- **Excluded:** appeals console and user detail extensions (S09).
- **Behavior after:** moderators and curators work their queues in the console.
- **Edge cases:** case resolved by someone else meanwhile → 409 shown; overdue cases highlighted.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/admin/moderation/pages/{ModerationQueuePage, CaseDetailPage}.tsx` | New | Console | Plan |
| `apps/web/src/features/admin/moderation/components/{ActionForm, CaseSnapshot, RevisionsDialog, SubjectHistory, ReviewCountdown}.tsx` | New | Components | Plan + decisions |
| `apps/web/src/features/admin/curation/pages/CurationQueuePage.tsx` (tab) | New | OPP-07 queue | Plan |
| `apps/web/src/features/admin/sections.ts`, `api.ts`, `hooks.ts` | Existing/new | Wiring | — |
| Strings | Existing | — | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Two pages | New | 150 |
| Five components | New | 190 |
| Curation queue tab | New | 50 |
| Wiring | Modified | 40 |
| Strings | Modified | 40 |
| **Total** | | **~470** |

**6. Implementation steps:** component tests → components → pages → sections → E2E (UC-08 moderator part).

**7. Testing plan:** E2E UC-08 — the scam report appears at the top as urgent; moderator opens it, sees the frozen post, suspends the author with a reason; the action appears in the audit log (plan); curator sees opportunity cases only; suggestion banner and override reason; revisions access recorded. Axe passes.

**8. Acceptance criteria:** queues are role-scoped and correctly ordered; every action requires a reason; history and suggestions guide decisions.

**9. Dependencies and integration:** prerequisites S04, S05, P1.2-S03, P1.10-S08; provides console; downstream S09. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Split (D-499): S08a queues, S08b case page, S08c action form. Actual LOC: **S08a 309** (queue page with the Admin tab for admins and the closed filter, the curators' Reports tab; e2e `moderation-queue.spec.ts`); **S08b 304** (the case page: reported versions with evidence thumbnails, earlier versions dialog, reports with reporter links, actions on the case, the owner's history and counting warnings; D-501); **S08c 302** (the action form, last on the case page after the evidence: per-action fields, reason preselected, suspension presets, abusive reports, the suggestion banner; back to the queue; D-503).

---

### PP1.11-S09 — Web appeals console and admin extensions

**1. Identity**
- **Feature:** an Appeals page (open appeals with review-target countdowns, decide with reason, actions taken by the viewer hidden unless self-review is the only option), an admin self-review list, the admin user detail extended with "reports against", moderation history and direct actions (warn, suspend, ban, unsuspend, search restriction), and actions on the search-abuse list (temporary IP block, account search restriction).
- **Value:** TRS-05/06 in the console; P1.2 and P1.9 commitments.

**2. Traceability**
- **SRS:** TRS-04, TRS-05, TRS-06.
- **Plan tasks:** T8 (appeals pages). P1.2 user detail extension; P1.9 abuse actions.
- **Inherited acceptance:** P1.9: IP block and search restriction UI on the abuse list.

**3. Scope**
- **Included:** `AppealsPage` (+ `DecideAppealDialog`); `SelfReviewListPage` (admin); `AdminUserDetailPage` extension (`ReportsAgainstPanel`, `ModerationHistoryPanel`, `DirectActionDialog`); `AdminSearchAbusePage` extension (`IpBlockDialog`, `SearchRestrictionDialog`, active blocks list with lift action); strings.
- **Excluded:** user-facing pages (S10).
- **Behavior after:** admins and moderators handle appeals, user-level actions and abuse in the console.
- **Edge cases:** moderator opening a moderator's user detail → direct actions disabled (hierarchy); self-review decisions labelled.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/admin/moderation/pages/{AppealsPage, SelfReviewListPage}.tsx`, `components/DecideAppealDialog.tsx` | New | Appeals | Plan + decision |
| `apps/web/src/features/admin/users/pages/AdminUserDetailPage.tsx` + `components/{ReportsAgainstPanel, ModerationHistoryPanel, DirectActionDialog}.tsx` | Existing/new | User detail | P1.2 commitment |
| `apps/web/src/features/admin/search-abuse/AdminSearchAbusePage.tsx` + `components/{IpBlockDialog, SearchRestrictionDialog}.tsx` | Existing/new | Abuse actions | P1.9 commitment |
| Wiring, strings | Existing | — | — |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Appeals pages + dialog | New | 140 |
| User detail panels + dialog | New/modified | 130 |
| Abuse dialogs + list | New/modified | 80 |
| Wiring, strings | Modified | 50 |
| **Total** | | **~400** |

**6. Implementation steps:** component tests → appeals pages → user detail extensions → abuse actions → strings.

**7. Testing plan:** E2E — appeal decided overturned by a second moderator → content restored; actor can't decide their own action (button absent); single-admin seed → self-review flagged and listed; admin suspends a user from user detail; admin blocks an IP hash from the abuse list → that IP gets the search-restricted message until expiry. Axe passes.

**8. Acceptance criteria:** appeals are decided with reviewer separation in the UI; user detail shows reports and history with direct actions; abuse actions work and expire.

**9. Dependencies and integration:** prerequisites S05, S06, S08, P1.2-S04, P1.9-S05; provides console extensions; downstream P1.13 (metrics on reports). Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Split (D-505): S09a appeals and self-reviews, S09b user page extras with a small API, S09c search-abuse actions. Actual LOC: **S09a 430** (Cases / Appeals / Self-reviews tabs, the appeals list and decide dialog; the appeals API gains the record's reason and the case id); **S09b 639** (kept as one, D-508: the user page Moderation panel, direct actions, search restriction, `GET /moderation/users/:id`, the shared suspension picker); **S09c 279** (search-abuse page: "In force" with lift, Block IP and Restrict search on rows, the report-abuse label; the blocks list carries display names; D-509).

---

### PP1.11-S10 — Web restricted account, appeal pages and owner notices

**1. Identity**
- **Feature:** a restricted-account page shown on sign-in for suspended or banned users (reason, end date for suspensions, appeal link); an appeal page reachable signed in or through the signed email link (action summary, read-only snapshot of removed content, message, submission, status); and owner notices on content cards ("Hidden by moderators — reason — Appeal" with the content; "Removed by moderators" placeholder with reason and appeal link).
- **Value:** TRS-05 in the user experience; P1.1 commitment.

**2. Traceability**
- **SRS:** TRS-05, UI-03.
- **Plan tasks:** T8 (appeal pages, restricted-account page). Files `features/appeals/pages/AppealPage.tsx`, `features/auth/pages/AccountRestrictedPage.tsx`.
- **Inherited acceptance:** plan TRS-05 user flows.

**3. Scope**
- **Included:** `AccountRestrictedPage` (from the sign-in error `ACCOUNT_SUSPENDED`/`ACCOUNT_BANNED`; reason translated by `reasonCode`; date; appeal link); `AppealPage` (`/appeals/new?actionId=` or `?token=`; snapshot view without copy/share — `user-select: none`, no share actions, A-11; message ≤ 2,000; success state; already appealed/expired states); `ModerationNotice` component used in `PostCard`, `CommentItem`, `ProjectUpdateCard`, `ProjectPage`, `ProfilePage` (owner view); strings.
- **Excluded:** console (S08, S09).
- **Behavior after:** restricted users understand why and can appeal; owners see moderation state on their content.
- **Edge cases:** expired or used token → clear message with contact guidance; suspension ended → page offers sign-in.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/auth/pages/AccountRestrictedPage.tsx`, `pages/SignInPage.tsx` | New/existing | Restricted page | Plan + P1.1 commitment |
| `apps/web/src/features/appeals/pages/AppealPage.tsx`, `components/AppealSnapshot.tsx` | New | Appeals | Plan + decision |
| `apps/web/src/features/moderation/components/ModerationNotice.tsx` + card integrations | New/existing | Owner notices | Your decision |
| API/hooks, router, strings | Existing/new | — | — |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `AccountRestrictedPage.tsx` + sign-in change | New/modified | 70 |
| `AppealPage.tsx`, `AppealSnapshot.tsx` | New | 140 |
| `ModerationNotice.tsx` + integrations | New/modified | 90 |
| API/hooks, router | New/modified | 35 |
| Strings | Modified | 45 |
| **Total** | | **~380** |

**6. Implementation steps:** E2E and component tests → restricted page and sign-in change → appeal page → owner notices → strings.

**7. Testing plan:** E2E — suspended user signs in → restricted page with reason and appeal link → submits appeal via token (no session) → token cannot be reused; owner sees "Hidden by moderators" on a hidden post and a placeholder for a removed comment, each with the appeal link; appeal page shows the snapshot of removed content without share actions. Axe passes.

**8. Acceptance criteria:** owners and restricted users always see the reason and a working appeal path (TRS-05).

**9. Dependencies and integration:** prerequisites S04–S06, P1.1-S10 (sign-in page); provides user-facing moderation UI. Unresolved: A-11.

**10. Definition of done:** global DoD plus the acceptance criteria. Split (D-511): S10a restricted-account and appeal pages, S10b owner notices. Actual LOC: **S10a 302** (the restricted page after sign-in, the appeal page by id or emailed link, read-only reviewed version, confirmation; e2e appeal from the notice); **S10b 57** (the owner's notice on posts, updates, comments, projects and the own profile; the removed-project view; D-513).

---

## 5. Slice dependency graph

```
P1.2 + P1.4 + P1.1 + P1.3 + P1.5–P1.10
   └──▶ PP1.11-S01 (model, rules)
           └──▶ PP1.11-S02 (target adapters, owner views, hold query)
                   └──▶ PP1.11-S03 (reporting, OPP rules, reporter feedback) ──▶ PP1.11-S07 (web reporting)
                           └──▶ PP1.11-S04 (content actions, warnings)
                                   └──▶ PP1.11-S05 (account restrictions, IP blocks, search restriction)
                                           └──▶ PP1.11-S06 (appeals API)
   S04 + S05 ──▶ PP1.11-S08 (web queue, case detail)
   S05 + S06 + S08 ──▶ PP1.11-S09 (web appeals console, admin extensions)
   S04 + S05 + S06 ──▶ PP1.11-S10 (web restricted, appeal pages, owner notices)
```

- S01: P1.2, P1.4
- S02: S01 (P1.3, P1.5–P1.8, P1.10)
- S03: S01, S02
- S04: S03
- S05: S01, S02, S04
- S06: S04, S05
- S07: S03
- S08: S04, S05
- S09: S05, S06, S08
- S10: S04, S05, S06

No cycles.

---

## 6. Parallelizable slices and required execution order

**Recommended order:** S01 → S02 → S03 → S04 → S05 → S06 → S07 → S08 → S09 → S10.

| Window | Slices in parallel | Condition |
|---|---|---|
| After S03 | S04, S07 | — |
| After S05 | S06, S08 | — |
| After S06 + S08 | S09, S10 | — |

**Critical path:** S01 → S02 → S03 → S04 → S05 → S06 → S09.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Part | Slice(s) |
|---|---|---|
| TRS-01 | Report every R1 target with a reason | S02 (adapters), S03 (API), S07 (UI) |
| TRS-03 | Queue with reasons; scam/fraud urgent | S01 (routing, urgency), S03, S04 (ordering), S08 |
| TRS-04 | Dismiss, hide, remove, warn, suspend, ban; reason always | S04, S05, S08, S09 |
| TRS-05 | Owner notified with reason and appeal link | S04 (in-app + email + token), S05 (sign-in), S06 (appeals), S10 |
| TRS-06 | Audit every action | S03–S06 (roles, reasons, self-review flags) |
| OPP-07 | Curator queue; "under review" after 3 reports | S01 (routing), S03 (P1.10 rules), S04 (curation resolution), S08 |
| NET-14 | Moderation of context rules | S04, S08 |
| UC-08 | Scam report scenario (post variant) | S07 + S08 E2E |

| Plan task | Slice(s) |
|---|---|
| T1 vocab, schemas, migration | S01 |
| T2 urgency, routing, effects, policy | S01 |
| T3 target adapters | S02 |
| T4 report service, OPP-07 threshold | S03 |
| T5 act (effects, audit, events, notifications, email) | S04 (content), S05 (accounts) |
| T6 appeals | S06 |
| T7 read paths respect moderation status; owner notice | S02 |
| T8 web report dialog, console, curation queue, appeal pages, restricted page | S07–S10 |

| Plan test / DoD | Verified in |
|---|---|
| [TRS-01] targets, reason, invisible, duplicate | S03 |
| [TRS-03] urgent first | S03, S04 |
| [TRS-04] reason required, removal effects, suspension, member denied | S04, S05 |
| [TRS-05] notification + email; appeal overturn restores | S04, S06 |
| [TRS-06] audit with reason | S04–S06 |
| [OPP-07] threshold and curation queue | S03 |
| E2E UC-08 (post variant) | S07, S08 |
| DoD: all targets wired; every action audited | S02, S03–S06 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `TargetResolver`, `ContentModerationPort`, `UserContentRestrictionPort` | S02, S05 | P2.3 (messages), P2.8 (organizations), P3.3 (challenges) register adapters |
| `ModerationHoldQuery` (real) | S02 | P1.6 project purge, P1.8 revision purge, P1.12 retention |
| `ReportPort` (real) | S03 | P1.8 remover dialogs, P1.7 block confirmation |
| Report/case/action/appeal events (`ReportCreated`, `ModerationActionTaken`, `UserStatusChanged`, `AppealDecided`) | S03–S06 | P1.3 (meta), P1.9 (index), P1.13 (metrics), P1.4 (notifications) |
| Moderation notification types and `moderation_case` resolver | S03–S06 | P1.4 rendering, P2.2 email channels |
| IP blocks, search restrictions | S05 | P1.9 `searchRateLimit` |
| Admin queue + single-admin CLI | S01, S05 | Operations runbook |
| Report rules config incl. per-type auto-hide thresholds | S01, S03 | Future enablement without schema change |

**Boundary with P1.12:** moderation evidence (cases, actions, frozen snapshots) follows retention rules (plan: moderation and audit > 3 years not auto-deleted until counsel confirms); account deletion respects open cases (`ModerationHoldQuery`).
**Boundary with P1.13:** metrics count reports opened/closed and actions by type.
**Boundary with P2.3/P2.8:** enable `message` and `organization` targets by registering adapters; the UC-08 message variant runs in P2.3.
**Boundary with P2.4:** scam signals may open cases through `ReportService` (system reporter).

**Founder action (from P1.10):** add the **SRS change note for OPP-07** (instant-hide rule implemented in S03).

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? |
|---|---|---|
| S01 | ~470 | Yes |
| S02 | ~380 | Yes |
| S03 | ~460 | Yes |
| S04 | ~430 | Yes |
| S05 | ~480 | Yes |
| S06 | ~330 | Yes |
| S07 | ~380 | Yes |
| S08 | ~470 | Yes |
| S09 | ~400 | Yes |
| S10 | ~380 | Yes |
| **Total** | **~4,180** | All in range; no exceptions |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: target phase P1.11; same conventions; 300–500 LOC sizing.
- D-b: report limits for all targets; urgent queue with review target; auto-hide only for opportunities; per-type thresholds in config.
- D-c: owner view of hidden vs removed content; read-only snapshot in appeals; evidence retained; owner notified.
- D-d: suspension hides profile, posts and comments reversibly; ban hides content (not deletes), transfers shared projects, withdraws pending items, notifies affected owners.
- D-e: appeals once, within 30 days, reviewer ≠ actor (self-review flagged when unavoidable), single-use 30-day tokens, 7-day review target.
- D-f: role hierarchy with an admin-only queue and a single-admin CLI; roles in audit.
- D-g: warning history and suggestion with audited override reason; config window and threshold.
- D-h: extra reportable targets: decline notes, connection-request notes, join-request messages.
- D-i: generic reporter notices; silent abusive rejection; My reports for 90 days.

**Assumptions (please confirm or correct):**
- **A-1:** IP blocks apply to search only in R1 (`scope = search`), as P1.9 required; other scopes can be added later.
- **A-2:** a case keeps the queue it was opened in, even if the target owner's role changes later.
- **A-3:** opportunities have no "owner" in the moderation sense (curators own them), so no owner notice is sent for opportunity moderation.
- **A-4:** reporters with repeated rejected-as-abusive reports are added to the P1.9 abuse list as a `report_abuse` entry for admin review (no automatic restriction).
- **A-5:** a report rejected as abusive gives the reporter the same "found no violation" notice as other non-violations, so they are never told it was considered abusive.
- **A-6:** users can report content they can currently see even if the owner has blocked them (blocks hide most content anyway).
- **A-7:** content hidden by an account restriction is marked with `hiddenBy = account_restriction`, so lifting the restriction restores only that content, not items hidden by separate moderation actions.
- **A-8:** during a suspension, shared projects keep the person on the team, displayed as "A member" (no profile link), using the P1.7 display mechanism.
- **A-9:** appeals against actions taken by admins on moderators go to the admin queue.
- **A-10:** overturning a ban doesn't automatically revert a project ownership transfer that happened because of the ban; the user is told, and ownership can be offered back through P1.7.
- **A-11:** the read-only snapshot prevents casual copying (no share actions, selection disabled) but cannot technically prevent screenshots.

**Risks:**
- **R-1:** complex effects for bans (transfers, withdrawals) must stay transactional or idempotent through the outbox; covered by integration tests.
- **R-2:** small moderator team early on leads to self-reviews; mitigated by flags and the admin list.
- **R-3:** report abuse to harass; mitigated by limits, silent abusive counting and admin review.
- **R-4:** essential emails to restricted users must not leak details to others (same mailbox); content is limited to reason codes and links.

**Gaps:** **G-1** message and organization targets (P2.3, P2.8); **G-2** automated scam signals (P2.4); **G-3** AI-error queue (P3.12); **G-4** retention of moderation evidence (counsel confirmation, P1.12).

**Unresolved questions:** none block S01–S10. A-1 to A-11 confirmed by the founder on 2026-11-25 (D-446).

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase P1.11 requirement mapped | Yes: TRS-01, TRS-03–06, OPP-07, NET-14, UC-08 (§7) |
| Every plan task T1–T8 mapped | Yes (§7) |
| Every plan test and DoD item verified | Yes (§7) |
| Earlier-phase commitments fulfilled | Yes: P1.1, P1.2, P1.3, P1.4, P1.6, P1.7, P1.8, P1.9 (task + test), P1.10 (task + tests, SRS note) — §1 table |
| Your decisions D-b to D-i reflected | Yes, across S01–S10 |
| One cohesive feature per slice; 300–500 LOC | Yes (§9) |
| Clear scope boundaries | Yes |
| LOC excludes tests and generated SQL | Yes |
| Valid dependency order | Yes (§5) |
| No reliance on unimplemented functionality | Yes; message/organization targets rejected until P2.3/P2.8 |
| Observable acceptance criteria | Yes |
| No scope leakage | Yes; scam signals, AI queue and new targets excluded |
