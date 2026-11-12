# Phase P1.7 — Project teams and join requests: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.7 — Project teams and join requests" (tasks T1–T6), with §1.4, §2.1, §2.2 (`active_key` pattern), §2.6, §2.7, §12, §13.3 (Q-11).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.6/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP1.7-Sxx`. **Sizing rule:** 300–500 production LOC per slice.
**Status:** planning only. No code has been written.

---

## 1. Phase P1.7 scope summary

**Objective (from the plan, refined by your decisions):** members request to join projects with a stated role; owners and admins accept or decline (with a neutral notice). Owners and admins invite people as admin, editor or member, and manage the team; only the owner manages admins. Ownership moves only when the new owner accepts an offer. Accepted members appear on the project with their role and on their profile with role and contribution, unless they hide it. Pending requests, invitations and ownership offers expire. Blocks between teammates hide personal contact without touching membership.

**What P1.7 inherits:** project model, projection policy and permission matrix, `project_members` (owner row), lifecycle events, revisions, IP rule (P1.6); `BlockQuery`, `UserBlocked`, `socialAction`, `VerifyEmailPrompt`, `PersonRow` (P1.5); notification engine, resolvers, `markReadByTarget` (P1.4); profiles and `ProfileService` (P1.3); `AuditService` and `requireRole` (P1.2); `requireRecentAuth`, `withReauth` (P1.1).

**Requirements in scope:**

| SRS ID | Text (Edited SRS) | P1.7 part |
|---|---|---|
| PRJ-10 | "When a member requests to join a project team stating a role, the system shall notify the owner, who can accept or decline." | Join requests (owner and admins notified and can decide) |
| PRJ-11 | "When a join request is accepted, the system shall list the member on the project with their role and add the project to their profile (PRF-03)." | Membership on accept; profile listing |
| PRJ-12 | "The system shall let the owner add team members by invitation, set an admin or editor role, and remove members." | Invitations, permissions, removal, leave, ownership offers |
| PRF-03 | "The system shall show on each profile the projects the user created or joined, with their role and contribution." | Profile projects section (visibility-filtered, per-member hide) |
| PRJ-06 (extended) | Visibility per viewer | Policy uses membership and pending invitations (`invited` access) |
| TRS-02 (applied) | Blocks stop contact | Block rules inside teams |
| TRS-06 (extended) | Audit of actions | Team role changes and ownership transfers recorded (your decision) |

**Your decisions for this phase (2026-10-17):**

- **Join decline: neutral notice.** Same message whoever declines; never shows who or why, unless the team adds an optional short, polite note (character limit, normal moderation rules). Cooldown before requesting the same project again: 30 days (config). A pending request on a project that is archived or deleted closes with a neutral "This project is no longer accepting requests". If the owner blocks the requester, the request closes silently.
- **Ownership offers must be accepted.** Only verified, active team members can be offered ownership; one pending offer at a time; the owner can cancel it. Nothing changes until acceptance; unaccepted offers expire after 14 days (config) and both are notified. The old owner becomes an admin. The transfer and its acceptance are recorded in the audit log and the project revision history. Account deletion (P1.12) is a separate system path: the owner transfers first, or ownership passes to the longest-serving admin; with no admin, the project is archived (not deleted) and the team is notified.
- **Blocks inside a team: membership stays, contact stops.** Both stay on the team; direct contact stops (messages, mentions, connection requests, notifications about each other's actions). Shared project work stays visible to both; personal comments from the blocked person are collapsed for the blocker ("Comment from a blocked member", expandable — P1.8). In team lists each sees the other as "A team member" (or "the project owner" if the blocked person is the owner) without a profile link. Removing a member is always an explicit owner/admin action with the normal notification, never a side effect of blocking. The blocker can leave at any time, and the block confirmation shows a link to report the person (TRS-01, P1.11).
- **Expiry: 30 days (config)** for join requests and invitations. The requester or invitee is notified on expiry ("expired with no response"), and the owner 3 days before a join request expires. Expired items stay visible as "Expired" for 90 days, then are cleaned up. After expiry a new request or invitation can be sent immediately.
- **The owner manages admins.** Admins invite and manage editors and members and decide join requests; only the owner grants, changes or removes admin permission. Admins can step down or leave at any time. Every role change (grant, change, remove) is recorded in the audit log and revision history, and the affected person is notified. Admins can't change or remove the owner. Roles are shown clearly in the team list.
- **"Accepting join requests" toggle** (owner/admins, default on). Switching it off asks whether to close pending requests (neutral notice) or keep reviewing them, defaulting to keep. When off, the project page shows "Not accepting requests right now", and the toggle suggests updating the "support needed" tags. Toggle changes are recorded in the revision history. Invitations still work.
- **Team cap: 50 members (config)**, owner included; pending **invitations** count, pending join requests count only when accepted. A clear message appears at the cap. Platform admins can raise the cap for a specific project, recorded in the audit log.
- **Members can hide a project from their own profile.** Viewers still only see projects they're allowed to see. The setting belongs to the member (the owner can't force it). Hidden projects appear on the member's own view marked "Hidden from your profile". Archived projects follow the same rule (shown with "Archived" unless hidden).

**Phase dependants:** P1.8 (project updates by team; comment collapsing for blocked teammates; `ProjectMembershipQuery`), P1.9 (team search fields if any), P1.11 (reporting link; moderation of decline notes), P1.12 (system ownership path on account deletion), P2.4 (TRS-07 scanning of notes/messages), P3.2 (Lab permissions), P3.12 (AI context).

**Out of scope:** project updates (P1.8), messaging (P2.3), the admin-console UI for raising team caps (API only, A-8), reporting itself (P1.11).

---

## 2. Decomposition principles and LOC methodology

**Principles:** one cohesive feature per slice at 300–500 LOC; model + policy first; join requests, invitations/membership, and ownership/cross-cutting hooks as separate API features; web split into join flow, team management, and display (team section, invitations inbox, profile projects). TDD: exhaustive team-policy matrix (owner, admin, editor, member, outsider, blocked × every action); integration tests per endpoint with the `[SEC-01] authorization` block; E2E for UC-03.

**LOC methodology** (unchanged): counted — TS/TSX under `apps/api/src`, `apps/web/src`, `packages/shared/src`; `schema.prisma`; translation JSON; config. Excluded — tests, generated SQL, docs, comments. All numbers are **estimates**; measure actual LOC with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=test,e2e <changed paths>`.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PP1.7-S01 | Team model, permission policy and membership query | P1.6 | ~330 | Migration `p1_7_project_teams`, team policy matrix, extended projection policy, request/invitation/offer state rules, `ProjectMembershipQuery`, blocked-teammate display rule. |
| PP1.7-S02 | Join requests | S01 | ~385 | Request, list, accept (cap), decline (neutral, optional note, cooldown), withdraw, accepting toggle, expiry with reminder and notices, closures, notifications. |
| PP1.7-S03 | Invitations and team membership | S01 | ~420 | Invite (owner-only admin, cap incl. invitations), accept/decline/revoke, expiry, change permission, contribution, step down, remove, leave, members list, audited role changes. |
| PP1.7-S04 | Ownership offers, block handling and profile projects | S01–S03 | ~310 | Ownership offer/accept/cancel/expire, block cascade for requests/invitations, archive/delete closures, platform-admin cap override, profile `projects` and per-member hide. |
| PP1.7-S05 | Web join flow and requests panel | S02 | ~400 | Request-to-join button states, join dialog, not-accepting notice, requests panel with optional decline note, accepting toggle dialog. |
| PP1.7-S06 | Web team management | S03, S04 | ~420 | Team settings page: members with roles, invite dialog (NDA tip), permissions, remove, leave, step down, ownership offer. |
| PP1.7-S07 | Web team display, invitations inbox and profile projects | S03, S04 | ~300 | Team section on the project page, invitations and ownership offers inbox, profile projects with hide toggle. |
| | **Total** | | **~2,565** | All seven in range. |

---

## 4. Detailed slice specifications

### PP1.7-S01 — Team model, permission policy and membership query

**1. Identity**
- **Feature:** the data and rules for teams: join requests, invitations and ownership offers with one-pending-at-a-time keys, project settings (accepting toggle, cap override), the per-member profile hide flag; the team policy that decides who may do what; the projection policy extended with membership and pending invitations; derived expiry states; and `ProjectMembershipQuery` for other modules.
- **Value:** PRJ-06 extended, PRJ-10–12 rules, PRF-03 data; plan DoD "team permission matrix fully tested".

**2. Traceability**
- **SRS:** PRJ-06, PRJ-10, PRJ-11, PRJ-12, PRF-03.
- **Plan tasks:** T1 (migration with `active_key`), T2 (team policy tests), T4 (extend projection policy; re-run P1.6 projection tests). Files `domain/{team.policy.ts, join-request.ts, invitation.ts}`, `application/project-membership.query.ts`, `domain/project.policy.ts` (existing).
- **Inherited acceptance:** "Team policy unit tests (owner, admin, editor, member, outsider, blocked × each action)"; "re-run the P1.6 projection tests with the new viewer kinds".

**3. Scope**
- **Included:**
  - **Migration `p1_7_project_teams`:**
    - `project_join_requests`: `id`, `projectId`, `userId`, `roleTitle` (≤ 80), `message?` (≤ 500), `status { pending, accepted, declined, withdrawn, closed }`, `declineNote?` (≤ 200, A-1), `closeReason? { no_longer_accepting, blocked }`, `activeKey` UNIQUE nullable (`projectId:userId` while pending), `createdAt`, `respondedAt?`, `respondedBy?` (never exposed to the requester), `reminderSentAt?`, `expiryNotifiedAt?`; indexes (`projectId`, `status`, `createdAt`), (`userId`, `createdAt`).
    - `project_invitations`: `id`, `projectId`, `inviteeId`, `invitedBy`, `permission { admin, editor, member }`, `roleTitle?`, `status { pending, accepted, declined, revoked }`, `activeKey` UNIQUE nullable, `createdAt`, `respondedAt?`, `expiryNotifiedAt?`; index (`inviteeId`, `status`).
    - `project_ownership_offers`: `id`, `projectId`, `fromUserId`, `toUserId`, `status { pending, accepted, cancelled, expired }`, `activeKey` UNIQUE nullable (`projectId` while pending — one offer per project), `createdAt`, `respondedAt?`.
    - `projects` adds `acceptingJoinRequests` (default true), `teamCapOverride?` (int).
    - `project_members` adds `hiddenOnProfile` (default false).
  - **Config:** `TEAM_CAP=50`, `JOIN_REQUEST_EXPIRY_DAYS=30`, `INVITATION_EXPIRY_DAYS=30`, `JOIN_DECLINE_COOLDOWN_DAYS=30`, `JOIN_EXPIRY_REMINDER_DAYS=3`, `OWNERSHIP_OFFER_EXPIRY_DAYS=14`, `TEAM_HISTORY_RETENTION_DAYS=90`.
  - **Domain:**
    - `join-request.ts`, `invitation.ts`, `ownership-offer.ts`: transitions; derived `expired` (status pending and `createdAt + expiry ≤ now`); cooldown check (`declined` within 30 days).
    - `team.policy.ts` — actions: `requestJoin`, `decideJoin`, `toggleAccepting`, `invite(permission)`, `revokeInvite`, `changePermission(target, from, to)`, `removeMember(target)`, `leave`, `stepDown`, `editContribution(self)`, `offerOwnership`, `cancelOffer`, `viewMembers`, `viewJoinRequests`. Rules: owner all; admin decides joins, toggles accepting, invites/manages editors and members, **not** admins or the owner; only the owner grants, changes or removes `admin`; editors and members: leave and own contribution only; outsider: `requestJoin` (if the project is visible, accepting, not blocked by the owner, no cooldown); owner can't leave or be removed (transfer first).
    - `teamCap(project)` = `teamCapOverride ?? TEAM_CAP`; `capUsage` = members + pending (non-expired) invitations.
    - Display rule `teammateDisplay(viewer, member, blockedEither)` → full, `'a_team_member'`, or `'the_project_owner'` (your decision).
  - **Projection policy** (P1.6) extended: team membership → `full`; a pending, non-expired invitation → `hasInvite` (`invited` projects become `full` for the invitee); P1.6 projection tests re-run with viewer kinds owner, admin, editor, member, invitee, outsider, blocked, visitor.
  - **`ProjectMembershipQuery`** (exported): `membership(userId, projectId)`, `memberIds(projectId)`, `projectsOf(userId, viewer)` (visibility-filtered, respects `hiddenOnProfile` for other viewers) — used by P1.8, P3.2, P3.12 and S04.
  - Shared schemas (`schemas/teams.ts`) and team strings keys for permissions.
- **Excluded:** services and routes (S02–S04); web.
- **Behavior after:** schema applied; rules exhaustively tested.
- **Edge cases:** an expired pending row still holds `activeKey` until the next action or the daily job clears it — services treat expired rows as not pending and clear the key in the same transaction before inserting (A-2).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/prisma/schema.prisma` + migration | Existing / new (generated) | Tables and columns | T1 |
| `apps/api/src/modules/projects/domain/{team.policy.ts, join-request.ts, invitation.ts, ownership-offer.ts}` | New | Rules | T2 |
| `apps/api/src/modules/projects/domain/project.policy.ts` | Existing (PP1.6-S01) | Membership and invites | T4 |
| `apps/api/src/modules/projects/application/project-membership.query.ts` | New | Exported query | Plan integration |
| `apps/api/src/config/env.ts`, `.env.example` | Existing | Config values | Your decisions |
| `packages/shared/src/schemas/teams.ts` | New | Contracts | Plan |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `schema.prisma` | Modified | 60 |
| Four domain files | New | 125 |
| `project.policy.ts` | Modified | 20 |
| `project-membership.query.ts` | New | 45 |
| `env.ts`, `.env.example` | Modified | 15 |
| `schemas/teams.ts` | New | 65 |
| **Total** | | **~330** |

**6. Implementation steps:** team policy matrix tests → policy and state rules → extended projection tests → migration (no drift) → membership query with integration tests.

**7. Testing plan**
- **Unit:** full matrix (owner, admin, editor, member, outsider, blocked × each action) incl. "admin cannot grant/change/remove admin", "nobody removes the owner", cap rules (invitations count, join requests don't until accepted), expiry and cooldown derivations, teammate display rule.
- **Unit:** P1.6 projection table re-run with invitee and team viewer kinds.
- **Integration:** `activeKey` uniqueness (second pending request → unique violation); `projectsOf` hides projects the viewer can't see and honors `hiddenOnProfile` for others but not for the member.

**8. Acceptance criteria**
- The team permission matrix and the extended projection pass exhaustive tests (plan DoD).
- One pending join request, invitation and ownership offer per key is enforced portably.

**9. Dependencies and integration**
- **Prerequisites:** P1.6 (projects, policy), P1.5 (`BlockQuery`).
- **Contracts provided:** team tables, team policy, extended projection, `ProjectMembershipQuery`, config values, display rule.
- **Downstream:** S02–S07; P1.8, P3.2, P3.12.
- **Parallel:** no; first slice.
- **Unresolved:** A-1, A-2.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: about 454 production lines (re-estimated at ~465 at the start, D-321; no split).

**Approved (D-322, "aac").** **Built (2026-11-11, branch `slice/pp1.7-s01`):**
- Migration `0007_p1_7_project_teams`: `project_join_requests`, `project_invitations`, `project_ownership_offers` (each with a unique nullable `active_key`), `projects.accepting_join_requests` (default true) and `team_cap_override`, `project_members.hidden_on_profile` (default false). No schema drift; the app role gets the tables through the existing default privileges.
- Config: `TEAM_CAP`, `JOIN_REQUEST_EXPIRY_DAYS`, `INVITATION_EXPIRY_DAYS`, `JOIN_DECLINE_COOLDOWN_DAYS`, `JOIN_EXPIRY_REMINDER_DAYS`, `OWNERSHIP_OFFER_EXPIRY_DAYS`, `TEAM_HISTORY_RETENTION_DAYS` with the decided defaults (nothing to set on Render).
- `domain/team.policy.ts` (the matrix, `canReceiveOwnership`, the cap, `joinState`, `teammateDisplay`) and `domain/team-items.ts` (expiry, shown status, active keys, cooldown, owner reminder, 90-day history).
- Who sees what: a pending, unexpired invitation now opens an "Invited people" project to the invitee (`hasInvite`; P1.6 had it fixed to false).
- `ProjectMembershipQuery` (`membership`, `memberIds`, `projectsOf`), exported with `teammateDisplay`.
- Shared: `schemas/teams.ts` (inputs for every later slice, `JoinStatusDto`) and `limits.team`.

**Changes from the plan:**
- The three state files (`join-request.ts`, `invitation.ts`, `ownership-offer.ts`) are one `team-items.ts`: the rules are the same for all three apart from the expiry period.
- Who invited, who answered and who made an offer are plain ID columns without a foreign key; only the person concerned (requester, invitee, offer recipient) is a foreign key. They are never shown to the requester (D-b); account deletion (P1.12) handles them.
- `joinState` adds `unavailable` (a project the member can't see, or whose owner they block): the API will answer it like a missing project. A full team blocks new requests (the `team_full` button state, A-9).
- `projectsOf` leaves drafts out, even on the member's own view (approved, D-322).
- Contribution text: up to 300 characters (`limits.team.contributionMax`; the plan gave no limit; approved, D-322).
- `stepDown` is allowed for admins; what permission they step down to is decided in S03.

**Tests:** unit: team matrix (owner, admin, editor, member, outsider × every action; every permission change pair), cap, join states, blocked-teammate display, expiry, cooldown, reminder, history, the P1.6 visibility table re-run with all team roles and invitees (API 404 unit tests). Shared: 4 contract tests. Integration (`projects.teams.test.ts`, 6): one pending item per key for all three tables, the new column defaults, invitee access while pending and not expired (and never to a private project), revoked invitations, the membership query and profile lists (visibility, hidden, archived, deleted). All 338 integration tests pass.

---

### PP1.7-S02 — Join requests

**1. Identity**
- **Feature:** members request to join a visible project that is accepting requests, stating a role and an optional message; the owner and admins are notified, review pending requests and accept (subject to the team cap) or decline with a neutral notice and an optional polite note; requesters can withdraw. Declines start a 30-day cooldown. Requests expire after 30 days with a reminder to the owner 3 days before and a neutral notice to the requester on expiry. The owner/admins can switch "Accepting join requests" off, choosing to close or keep pending requests. Pending requests close neutrally when a project is archived or deleted.
- **Value:** PRJ-10, PRJ-11 (membership on accept).

**2. Traceability**
- **SRS:** PRJ-10, PRJ-11, ACC-03, TRS-02.
- **Plan tasks:** T3 (join, accept, decline, withdraw), events and notifications (`project.join_requested`, `project.join_accepted`, decline notice). API rows `POST /projects/:id/join-requests`, `GET …/join-requests`, `POST …/:rid/accept`, `/decline`, `DELETE …/:rid`.
- **Inherited acceptance:** "[PRJ-10] the owner is notified; a non-owner cannot accept (403); a duplicate pending → 409"; "[PRJ-11] after accept the member appears in members …".

**3. Scope**
- **Included:**
  - `POST /projects/:id/join-requests` (`socialAction`): project must be viewable (`ProjectVisibilityQuery`, else 404); already a member → 409 `ALREADY_MEMBER`; pending → 409 `REQUEST_PENDING`; not accepting → 409 `NOT_ACCEPTING_REQUESTS`; owner blocked either way with the requester → 404; declined within 30 days → 409 `JOIN_COOLDOWN` with `retryAt`; project archived or deleted → 404/409 per projection; creates the request; `ProjectJoinRequested`.
  - `GET /projects/:id/join-requests?status=pending|history` (owner/admin): pending (non-expired) newest first with `expiresAt`; history (accepted/declined/withdrawn/closed/expired within 90 days). Requests from users in a block relationship with the viewing admin are hidden from that admin (A-3).
  - `POST …/:rid/accept` (owner/admin): cap check (`members < cap`, invitations counted) → 409 `TEAM_FULL` ("This team has reached the maximum of {{cap}} members"); create `project_members` (`permission: member`, `roleTitle`); `ProjectJoinAccepted`; `markReadByTarget` for the deciders' notifications.
  - `POST …/:rid/decline` (owner/admin) `{ note? }` (≤ 200, plain text): status declined; `ProjectJoinDeclined` → neutral notice to the requester (no decider identity; the note shown if present); note is stored on the row and reportable (P1.11) and scanned later (P2.4).
  - `DELETE …/:rid` (requester) → withdrawn; deciders' notifications retracted.
  - `PUT /projects/:id/accepting-join-requests` (owner/admin) `{ accepting, closePending? }` (default `closePending: false`): when turning off with `closePending: true`, pending requests → `closed` (`no_longer_accepting`) with the neutral notice; appends a revision (`section: 'team_settings'`).
  - **Closures via events:** `ProjectArchived`/`ProjectDeleted` → close pending requests with `no_longer_accepting` and notice.
  - **Daily job `teams.join-requests-maintenance`:** owners and admins notified for requests expiring in ≤ 3 days (`reminderSentAt`), requesters notified when their request expired (`expiryNotifiedAt`), `activeKey` cleared on expired rows, history older than 90 days deleted in batches.
  - **Notification types** (P1.4 registry + resolvers): `project.join_requested` (owner + admins, excluding blocked pairs), `project.join_accepted` (requester), `project.join_declined` (requester, neutral), `project.join_request_closed` (requester, "no longer accepting"), `project.join_request_expiring` (owner + admins), `project.join_request_expired` (requester). Resolver `join_request` → href to the requests panel or the project.
  - Error codes listed above.
- **Excluded:** invitations and member management (S03); web (S05).
- **Behavior after:** the full join flow works through the API.
- **Edge cases:** accept after the requester was blocked by the owner → request already closed silently (S04 handler) → 404; two admins accepting simultaneously → one succeeds (`activeKey`/status check in transaction); accept at cap − 1 with a pending invitation counting → `TEAM_FULL`.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/projects/application/join-request.service.ts` | New | Join lifecycle, toggle | T3 |
| `apps/api/src/modules/projects/infrastructure/prisma-team.repository.ts` | New | Requests, members, cap counts | T3 |
| `apps/api/src/modules/projects/http/join-requests.routes.ts` | New | Routes | Plan API |
| `apps/api/src/modules/projects/notifications.ts` | Existing (PP1.6-S03) | Join handlers, resolver | Plan file table |
| `apps/api/src/jobs/teams-join-maintenance.ts`, `jobs/index.ts` | New/existing | Reminders, expiry notices, cleanup | Your decision |
| `packages/shared/src/notifications/types.ts` | Existing | Six types | Notifications |
| `packages/shared/src/errors/codes.ts`, `errors.json` | Existing | Codes | Error contract |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `join-request.service.ts` | New | 150 |
| `prisma-team.repository.ts` | New | 65 |
| `join-requests.routes.ts` | New | 55 |
| `notifications.ts` | Modified | 45 |
| `teams-join-maintenance.ts`, `jobs/index.ts` | New/modified | 40 |
| `types.ts` | Modified | 10 |
| `codes.ts`, `errors.json` | Modified | 20 |
| **Total** | | **~385** |

**6. Implementation steps:** integration tests first (`teams.join.test.ts`, §7) → repository → service → routes → handlers and types → maintenance job.

**7. Testing plan**
- **Integration:** [PRJ-10] request → owner and admins notified; non-owner/non-admin accept → 403 (plan); duplicate pending → 409 (plan); not visible → 404; not accepting → 409; [PRJ-11] accept → member row with role, requester notified (profile listing in S04); decline → neutral notice without decider identity, optional note shown; re-request within 30 days → 409 `JOIN_COOLDOWN`, after 30 days → allowed; withdraw → deciders' notification retracted; cap: 50th accept with no pending invitations → OK, 51st → `TEAM_FULL`; toggle off with close → pending closed with notice and revision recorded; toggle off keep → pending stay decidable; archive/delete closes pending with notice; job: reminder at day 27, expiry notice after day 30, rows older than 90 days removed; expired request → new request allowed immediately.
- **`[SEC-01] authorization`:** visitor → 401; unverified → 403; editor/member trying to accept/decline/toggle → 403; outsider listing requests → 404/403.

**8. Acceptance criteria**
- Join requests notify the owner and admins, who accept (within the cap) or decline with a neutral notice; cooldown, expiry, reminders and closures behave as specified (PRJ-10, PRJ-11).

**9. Dependencies and integration**
- **Prerequisites:** S01; P1.4 (notifications); P1.6 (visibility query, events, revisions).
- **Contracts provided:** join-request API, events, notification types, toggle.
- **Downstream:** S04 (block closure), S05; P1.11 (decline notes reportable).
- **Parallel:** with S03.
- **Unresolved:** A-1, A-3.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: see the built slices below.

**Approved (D-325, "aac").** **Built as S02 (2026-11-11, branch `slice/pp1.7-s02`, D-324):** about 399 production lines.
- `POST /projects/:id/join-requests` (`socialAction`; role up to 80, message up to 500): under the project row lock, in the order the Join button explains it: not visible, a draft or archived, deleted, or a block with the owner → 404 `PROJECT_NOT_FOUND`; already on the team → 409 `ALREADY_MEMBER`; pending → 409 `JOIN_REQUEST_PENDING`; within 30 days of a decline → 409 `JOIN_COOLDOWN` with `retryAt`; switched off → 409 `NOT_ACCEPTING_REQUESTS`; team full (members and pending invitations) → 409 `TEAM_FULL` with `cap`. An expired pending row gives its key up first (A-2). `ProjectJoinRequested`.
- `GET /projects/:id/my-join-status` (A-9): `can_request`, `pending` (with `requestId`), `cooldown` (with `until` and the team's optional note, never who declined), `not_accepting`, `team_full`, `member`; a project the member can't see is 404.
- `DELETE /projects/:id/join-requests/:rid`: the requester withdraws an open request (no wait after it); anyone else → 404.
- Notifications: `project.join_requested` to the owner and admins, except an admin in a block with the requester (A-3); withdrawing retracts it. Link target `join_request` → `/projects/:id/team?tab=requests` while the reader is still owner or admin (the page arrives with the web slices).
- `PrismaTeamRepository` and `TeamRepository`; `ProjectRecord` gains `acceptingJoinRequests` and `teamCapOverride`.
- Tests (`projects.join.test.ts`, 9): notified deciders and link, duplicate and member 409s, hidden/draft/blocked 404s, not accepting and team full, [SEC-01] (visitor, unverified, bad id, empty role), withdraw and retraction, expiry never blocks (A-2), A-3, the 30-day wait with the note and `retryAt`.


**Approved (D-326, "aac").** **Built as S03 (2026-11-11, branch `slice/pp1.7-s03`, D-324):** about 255 production lines, below 300 (the smaller half of the D-324 split).
- `GET /projects/:id/join-requests?status=pending|history`: pending (open, newest first, with `expiresAt`) or the 90-day history (accepted, declined, withdrawn, closed, and expired shown as "expired"). Requests from people in a block with the viewing admin are left out (A-3). Other teammates → 403, outsiders → 404.
- `POST …/:rid/accept`: under the project lock; the cap counts members and pending invitations → 409 `TEAM_FULL` with `cap`; the requester joins as `member` with their role title. An admin in a block with the requester → 404.
- `POST …/:rid/decline` `{ note? }` (up to 200): neutral; the note is stored for the requester (shown with the Join button state, S02), who declined is never shown.
- Notifications: `project.join_accepted` and the new `project.join_declined` to the requester, with no actor; the deciders' "asked to join" notices are marked read.
- Tests (`projects.join.test.ts` now 14): accept with member row, notice and marked-read; [SEC-01] editors 403 and outsiders 404 for list, accept and decline; the cap with a pending invitation; decline with the note, no decider ID, `retryAt`, the wait ending after 30 days; the 200-character note limit; the 90-day history; expired requests listed as expired and not answerable; A-3 for the list and accept.

**Approved (D-327, "aac").** **Built as S04 (2026-11-11, branch `slice/pp1.7-s04`, D-323, D-324):** about 324 production lines.
- `PUT /projects/:id/accepting-join-requests` `{ accepting, closePending }` (owner and admins; other teammates 403, outsiders 404): `closePending` defaults to keep. A change is recorded as a revision (`team_settings`, before and after); setting the same value again records nothing. Closing marks pending requests `closed` (`no_longer_accepting`) and releases their keys.
- Archive and delete (outbox handlers on `ProjectArchived`, `ProjectDeleted`) close pending requests the same way.
- Daily job `teams.join-requests-maintenance` (06:15 UTC): the owner and admins (A-3 applies) are reminded once, from 3 days before expiry; the requester is told once when the request expired, and its key is released (A-2); answered requests leave after 90 days, expired ones 90 days after they expired. Each row is marked before its event in one transaction, so a rerun never notifies twice.
- Notifications: `project.join_request_closed` and `project.join_request_expired` to the requester (no actor), `project.join_request_expiring` to the deciders; closing and expiry mark the deciders' "asked to join" notices read.
- Tests (`projects.join-settings.test.ts`, 6): keep and close, the revision, no revision on no change, [SEC-01]; archive and delete closures; reminder on day 27 and only once, expiry notice after day 30 and only once, a new request right after; the 90-day cleanup for both kinds.
- The account-deletion and block closures stay with the plan's S04 (now S05).
---

### PP1.7-S03 — Invitations and team membership

**1. Identity**
- **Feature:** owners and admins invite members (only the owner can invite admins) within the team cap (pending invitations count); invitees accept or decline; inviters revoke; invitations expire after 30 days with a notice to the invitee. Owners and admins change permissions within their powers (owner-only for admin), members edit their own contribution, admins step down, owners/admins remove members (with a notification), members leave. Members are listed with roles. Every role change is audited and recorded in the revision history, and the affected person is notified.
- **Value:** PRJ-12, PRJ-11 (team list), PRJ-06 (`invited` access via invitations), TRS-06 extension.

**2. Traceability**
- **SRS:** PRJ-12, PRJ-11, PRJ-06, PRF-03 (contribution), TRS-06 (your decision).
- **Plan tasks:** T3 (invite, respond, revoke, update member, remove, leave). API rows `POST /projects/:id/invitations`, `GET /me/invitations`, `POST /invitations/:iid/accept`, `/decline`, `DELETE /projects/:id/invitations/:iid`, `GET /projects/:id/members`, `PATCH /projects/:id/members/:userId`, `DELETE /projects/:id/members/:userId`.
- **Inherited acceptance:** "[PRJ-12] invite as editor → accept → can edit content but not visibility; remove → loses access to `invited` projects; an admin cannot remove the owner."

**3. Scope**
- **Included:**
  - `POST /projects/:id/invitations` (owner/admin, `socialAction`): `{ inviteeId, permission, roleTitle? }`; `admin` only by the owner (403 otherwise); invitee must exist, be verified/active, not blocked either way with the inviter (404), not already a member (409), no pending invitation (409); cap check including pending invitations → 409 `TEAM_FULL`; creates the invitation; `ProjectInvitationCreated` → `project.invited` notification. The invitee gains `invited` access while pending (S01 policy).
  - `GET /me/invitations` (pending non-expired + recent history 90 days); `POST /invitations/:iid/accept` (cap re-check; creates the member row with permission and role title); `POST /invitations/:iid/decline` (no notification to the inviter, A-4); `DELETE /projects/:id/invitations/:iid` (owner/admin; admins may revoke only non-admin invitations).
  - `GET /projects/:id/members` (viewers with `full`): `{ userId | null, displayName | 'a_team_member' | 'the_project_owner', avatarUrl | null, permission, roleTitle, contribution, joinedAt }` applying the display rule for blocked pairs (no profile link data).
  - `PATCH /projects/:id/members/:userId`: owner/admin change `permission` (policy: only owner for anything involving `admin`) and `roleTitle`; the member edits own `contribution` (≤ 300); an admin may set their own permission from `admin` to `editor`/`member` (step down).
  - `DELETE /projects/:id/members/:userId`: owner/admin remove (admins can't remove admins or the owner) → `project.member_removed` notification to the removed person; self → leave (owner → 409 `OWNER_MUST_TRANSFER`).
  - **Audit + revisions:** every permission grant/change/removal and member removal → `AuditService.record` (`action: project.member.<verb>`, `targetType: project_member`, IDs only; `actorRole: member` — the audit actor role is extended to `member` for project-level actions, A-5) and a project revision (`section: 'team'`); affected person notified (`project.role_changed`).
  - **Invitation expiry** in the daily job (shared with S02's job): invitee notified (`project.invitation_expired`) once; `activeKey` cleared; history cleanup after 90 days.
  - Invitation acceptance/removal emits events used by P1.8 (feed) and S04 (profile lists).
  - Notification types: `project.invited` (existing in registry), `project.member_removed`, `project.role_changed`, `project.invitation_expired`.
- **Excluded:** ownership offers and block cascade (S04); web (S06, S07).
- **Behavior after:** teams can be built and managed through the API with the owner-only admin rule.
- **Edge cases:** invite someone who has a pending join request → 409 `REQUEST_PENDING` with a hint to accept the request instead (A-6); accept an invitation after the project was deleted → 404; removed member loses `full` access to `invited`/`private` projects immediately.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/projects/application/team.service.ts` | New | Invitations, members, roles | T3 |
| `apps/api/src/modules/projects/infrastructure/prisma-team.repository.ts` | Existing (S02) | Invitations, member updates | T3 |
| `apps/api/src/modules/projects/http/team.routes.ts` | New | Routes | Plan file table |
| `apps/api/src/modules/projects/notifications.ts` | Existing | Handlers, resolver `invitation` | Plan |
| `apps/api/src/jobs/teams-join-maintenance.ts` | Existing (S02) | Invitation expiry | Your decision |
| `apps/api/src/modules/audit/domain/audit-chain.ts` | Existing (PP1.2-S01) | Allow `actorRole: member` | Your decision |
| `packages/shared/src/notifications/types.ts`, codes, `errors.json` | Existing | Types and codes | Contracts |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `team.service.ts` | New | 170 |
| `prisma-team.repository.ts` | Modified | 60 |
| `team.routes.ts` | New | 75 |
| `notifications.ts` | Modified | 40 |
| `teams-join-maintenance.ts` | Modified | 15 |
| `audit-chain.ts` | Modified | 5 |
| `types.ts`, codes, `errors.json` | Modified | 25 |
| `schemas/teams.ts` | Modified | 30 |
| **Total** | | **~420** |

**6. Implementation steps:** integration tests first (`teams.members.test.ts`, §7) using `expectAudited` → repository → service → routes → handlers → job extension.

**7. Testing plan**
- **Integration:** [PRJ-12] invite as editor → accept → can edit content sections, cannot change visibility (403) (plan); remove → loses access to an `invited` project (plan); admin cannot remove the owner (plan) or another admin; admin inviting an admin → 403; owner grants admin → audited, revision, notification; admin steps down → audited; member edits own contribution, cannot edit others'; leave works, owner leave → 409; invitations count toward the cap; invitee of an `invited` project sees full content while pending, loses it after decline/revoke/expiry; expiry notice once; blocked display rule in the members list (no IDs or links for the blocked teammate).
- **`[SEC-01] authorization`:** outsiders → 404 on member lists of projects they can't see; editors/members → 403 on invite/remove/permission; CSRF and `socialAction` enforced.

**8. Acceptance criteria**
- Owners add members by invitation, set admin or editor roles, and remove members; only the owner manages admins; every role change is audited, recorded and notified (PRJ-12).
- Team lists show roles and apply the blocked-teammate display rule.

**9. Dependencies and integration**
- **Prerequisites:** S01; P1.2 (`AuditService`); P1.4; P1.6 (revisions).
- **Contracts provided:** invitation and membership API; role-change audit actions; notification types.
- **Downstream:** S04, S06, S07; P1.8, P3.2.
- **Parallel:** with S02.
- **Unresolved:** A-4, A-5, A-6.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: see below.

**Approved (D-329, "aac").** **Built as S05 (2026-11-11, branch `slice/pp1.7-s05`, D-328):** about 972 production lines, well over the ~800 re-estimate the founder accepted as one slice.
- Invitations: `POST /projects/:id/invitations` (owner and admins; admin invitations by the owner only; unknown, unverified, blocked-either-way or self → 404 `PROFILE_NOT_FOUND`; on the team → 409 `ALREADY_ON_TEAM`; open invitation → 409 `INVITATION_PENDING`; open join request → 409 `HAS_JOIN_REQUEST` (A-6); cap → 409 `TEAM_FULL`; archived → 409 `PROJECT_ARCHIVED`), `GET /projects/:id/invitations?status=pending|history`, `DELETE /projects/:id/invitations/:iid` (admins can't revoke admin invitations), `GET /me/invitations`, `POST /invitations/:iid/accept` (cap re-checked without counting itself), `POST /invitations/:iid/decline` (nobody told, A-4).
- `GET /projects/:id/invite-lookup?email=…|name=…` (D-321): a full email finds any verified, active member; a name matches only the inviter's connections (matched in code, up to 500 connections read, so it works the same on PostgreSQL and MySQL); people in a block with the inviter never show; flags `onTeam`, `invited`. Rate limit `inviteLookup`: 30 per hour per member (new value).
- Members: `GET /projects/:id/members` (same 404/403 as the project; owner first; a teammate in a block either way shows as "A team member" or "the project owner" with no ID), `PATCH /projects/:id/members/:userId` (permission by the owner, or admins for editors and members; an admin steps down to editor or member; role title by the member or whoever manages them; contribution by the member only), `DELETE /projects/:id/members/:userId` (remove within powers; self = leave; the owner → 409 `OWNER_MUST_TRANSFER`).
- Audit (A-5): `project.member.joined`, `.permission_changed`, `.removed`, `.left` with role `member` for non-staff (new `memberAction` flag; the staff-only check stays for everything else), target `project_member` `<projectId>:<userId>`, IDs and permission codes only; each also a `team` revision.
- Notifications: `project.invited` (with the permission code), retracted on revoke and marked read on answer; new `project.role_changed`, `project.member_removed` (not on leaving), `project.invitation_expired` (daily job, once; key released; 90-day cleanup). Link target `invitation` → `/invitations` (page in a web slice).
- Tests (`projects.team.test.ts`, 14), including the plan's "invite as editor → accept → can edit content, not visibility", "remove → loses access to an invited project", "an admin cannot remove the owner".


---

### PP1.7-S04 — Ownership offers, block handling and profile projects

**1. Identity**
- **Feature:** (a) the owner (after re-authentication) offers ownership to a verified, active member; the member accepts within 14 days or the offer expires (both notified); the owner can cancel; on acceptance the old owner becomes an admin, recorded in the audit log and revisions. (b) Block handling: when an owner blocks a requester the pending join request closes silently; invitations between a blocked pair are revoked silently; membership is never changed by a block. (c) Platform admins can raise a project's team cap (audited). (d) Profiles list the projects a user created or joined, with role and contribution, filtered by visibility and the member's hide setting, which the member can toggle.
- **Value:** PRJ-12 (ownership), TRS-02 in teams, PRF-03, PRJ-11 (project on profile).

**2. Traceability**
- **SRS:** PRJ-11, PRJ-12, PRF-03, TRS-02, TRS-06.
- **Plan tasks:** T3 (transfer), T5 (profile projects via the port, honoring the projection). API row `POST /projects/:id/transfer-ownership` (changed to an offer flow). Plan TRS-02 row in P1.5 ("remove pending invitations and join requests between them").
- **Inherited acceptance:** "[PRF-03] a private project is not listed on the member's profile for third parties but is listed for the member themself"; "[PRJ-11] … the project appears on their profile with the role (UC-03)".

**3. Scope**
- **Included:**
  - `POST /projects/:id/ownership-offers` (owner, `requireRecentAuth`) `{ toUserId }`: target must be a verified, active team member; one pending offer (`activeKey`); `project.ownership_offered` to the target. `DELETE /projects/:id/ownership-offers/:oid` (owner cancel). `POST /ownership-offers/:oid/accept` (target, `requireRecentAuth`, A-7): in one transaction, swap `project_members` permissions (new owner `owner`, old owner `admin`), update `projects.ownerId`, audit (`project.ownership.transferred` with offer id) and revision; both notified (`project.ownership_accepted`). `POST …/decline` → status cancelled-by-target (notify owner). Expiry after 14 days in the daily job → `expired`, both notified (`project.ownership_offer_expired`).
  - **System path contract for P1.12:** `OwnershipService.systemTransferOnAccountDeletion(projectId, ownerId)` → longest-serving admin becomes owner (audited as `system`), or, with no admin, the project is archived and the team notified (your decision). Implemented and tested here; invoked by P1.12.
  - **Block handler** (`UserBlocked`): pending join requests between the pair where the blocker is the owner → `closed` (`blocked`) silently; pending invitations between the pair (either direction as inviter/invitee) → `revoked` silently; ownership offers between the pair → cancelled silently; memberships untouched.
  - **Platform cap override** `PUT /admin/projects/:id/team-cap` (`requireRole('admin')`, reason required) `{ cap, reason }` → sets `teamCapOverride`; audited (`project.team_cap.set`). UI deferred (A-8).
  - **Profile projects:** `ProfileService.getProfile` gains `projects` via `ProjectMembershipQuery.projectsOf(userId, viewer)`: projects the viewer may see (projection `summary`/`full`), excluding deleted, excluding `hiddenOnProfile` for other viewers; each `{ project: ProjectSummaryDTO, roleTitle, contribution, permission, archived, hiddenOnProfile (owner view only) }`. `PUT /me/projects/:id/profile-visibility` `{ hidden }` (member only; the owner of the project can't change someone else's flag).
  - Notification types: `project.ownership_offered`, `project.ownership_accepted`, `project.ownership_declined`, `project.ownership_offer_expired`.
- **Excluded:** web (S06, S07); account deletion itself (P1.12).
- **Behavior after:** ownership moves only by acceptance; blocks never alter membership; profiles show projects correctly.
- **Edge cases:** the offered member leaves the team → offer cancelled; owner's account suspended while an offer is pending → offer stays; target blocked by the owner → offer cancelled silently; private project → listed only on the member's own view.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/projects/application/ownership.service.ts` | New | Offers, system path | T3 + your decision |
| `apps/api/src/modules/projects/application/team-block.handlers.ts` | New | Block cascade | TRS-02 |
| `apps/api/src/modules/projects/http/ownership.routes.ts`, `admin-projects.routes.ts` | New | Routes | Plan + decisions |
| `apps/api/src/modules/profiles/application/profile.service.ts`, `profile.mapper.ts` | Existing (PP1.3-S02) | `projects` via port | T5 |
| `apps/api/src/modules/projects/http/team.routes.ts` | Existing (S03) | Profile-visibility toggle | Your decision |
| `apps/api/src/jobs/teams-join-maintenance.ts` | Existing | Offer expiry | Your decision |
| `packages/shared/src/notifications/types.ts`, schemas, codes | Existing | Contracts | — |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `ownership.service.ts` | New | 110 |
| `team-block.handlers.ts` | New | 30 |
| `ownership.routes.ts`, `admin-projects.routes.ts` | New | 50 |
| `profile.service.ts`, `profile.mapper.ts` | Modified | 40 |
| `team.routes.ts` | Modified | 15 |
| `teams-join-maintenance.ts` | Modified | 15 |
| Types, schemas, codes | Modified | 50 |
| **Total** | | **~310** |

**6. Implementation steps:** integration tests first (`teams.ownership.test.ts`, `teams.blocks.test.ts`, `profiles.projects.test.ts`) → ownership service and routes → block handlers → admin cap route → profile integration → job extension.

**7. Testing plan**
- **Integration:** offer → accept → owners swapped, old owner admin, audited with offer id, revision recorded, both notified; second offer while one is pending → 409; cancel; decline; expiry at 14 d + 1 s → both notified; offering to an unverified or non-member → 422/404; system path: with admins → longest-serving admin becomes owner (audited as system); without admins → archived + team notified; block: owner blocks requester → request closed silently (no notification); invitation between pair revoked silently; memberships unchanged; admin cap override audited and raises the cap; [PRF-03] private project not listed for third parties, listed for the member (plan); hidden project not listed for others, listed and flagged for the member; archived listed with the label.
- **`[SEC-01] authorization`:** non-owner offering → 403; non-target accepting → 404; no reauth → 403 `REAUTH_REQUIRED`; non-platform-admin cap override → 403; member toggling someone else's profile visibility → 404.

**8. Acceptance criteria**
- Ownership changes only when the offered member accepts; transfers are audited and recorded (PRJ-12).
- Blocks close or revoke pending items silently and never change membership.
- Profiles list visible projects with role and contribution, respecting the member's hide choice (PRF-03, PRJ-11).

**9. Dependencies and integration**
- **Prerequisites:** S01–S03; P1.1 (`requireRecentAuth`), P1.2 (audit, `requireRole`), P1.3 (`ProfileService`), P1.5 (`UserBlocked`).
- **Contracts provided:** ownership offer API; `systemTransferOnAccountDeletion` for P1.12; profile `projects`; profile-visibility toggle; cap override.
- **Downstream:** S06, S07; P1.12.
- **Parallel:** no.
- **Unresolved:** A-7, A-8.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: see below.

**Approved (D-331, "aac").** **Built as S06 (2026-11-11, branch `slice/pp1.7-s06`, D-330):** about 572 production lines, over the ~350 estimate and over 500.
- `POST /projects/:id/ownership-offers` (owner, re-authenticated): to a teammate (else 404 `MEMBER_NOT_FOUND`, also for a block either way) who is verified and active (else 409 `NOT_ELIGIBLE_FOR_OWNERSHIP`); one open offer (409 `OFFER_PENDING`; an expired one gives its key up). `GET /projects/:id/ownership-offer` (owner), `DELETE /projects/:id/ownership-offers/:oid` (owner cancels), `GET /me/ownership-offers`.
- `POST /ownership-offers/:oid/accept` (recipient, re-authenticated, A-7): still on the team and the sender still the owner, else 404; moves `projects.owner_id`, the recipient becomes `owner` and the old owner `admin`; audited `project.ownership.transferred` (role `member`) and a `team` revision. `POST …/decline` → `cancelled`, the owner told.
- A teammate who leaves or is removed loses any open offer silently (outbox handler on `ProjectMemberRemoved`).
- Daily job: offers past 14 days → `expired`, both told once.
- `systemTransferOnAccountDeletion(projectId, ownerId)` for P1.12: the longest-serving admin becomes the owner (audited as `system`, reason `account_deletion`); with no admin a published project is archived and the team told; a draft with no admin is left unchanged (decided in P1.12, D-331); open offers end.
- Notifications: `project.ownership_offered` (link target `ownership_offer` → `/invitations`), retracted on cancel; `project.ownership_accepted`, `project.ownership_declined` to the owner; `project.ownership_offer_expired` to both.
- Tests (`projects.ownership.test.ts`, 8).



**Approved (D-332, "aac").** **Built as S07 (2026-11-11, branch `slice/pp1.7-s07`, D-330):** about 301 production lines.
- Blocks inside teams (outbox handler on `UserBlocked`, TRS-02, D-d): the blocked person's pending join requests on projects the blocker owns close with `blocked`, silently (the owner's notices marked read); invitations either one sent the other are revoked and ownership offers between them cancelled, their notices taken back; nobody is told; membership never changes.
- `PUT /admin/projects/:id/team-cap` `{ cap | null, reason }` (platform admins; reason 5–500 characters): sets `teamCapOverride`, audited `project.team_cap.set` with the reason and before/after. API only (A-8).
- Profile projects: `GET /profiles/:userId/projects` (a separate endpoint instead of a field in the profile answer: profiles can't depend on projects, which already depends on profiles). It runs the profile's own check first (blocks, visibility: 404 like the profile), then `projectsOf`: projects the viewer may see, published or archived, hidden ones only on the member's own view (with `hiddenOnProfile`). Each: id, title, summary, permission, role title, contribution, archived.
- `PUT /me/projects/:id/profile-visibility` `{ hiddenOnProfile }`: the member's own row only; anyone else → 404.
- Tests (`projects.team-extras.test.ts`, 6), including the plan's "a private project is not listed for third parties but is listed for the member themself".
- Also: the P1.6 web test "needs all five fields…" waited 1 s for the lazy editor and failed twice under full-suite load; it now waits up to 15 s like the rest of the file (test only).
---

### PP1.7-S05 — Web join flow and requests panel

**1. Identity**
- **Feature:** on a project page, a "Request to join" button reflects the member's situation (can request, pending — with withdraw, declined — with the date requests reopen, not accepting — "Not accepting requests right now", team full, already a member) and opens a dialog for role (≤ 80) and message (≤ 500). Owners and admins get a requests panel listing pending requests (with "expires in N days"), accept, and decline with an optional short note; plus the "Accepting join requests" toggle with the close-or-keep choice and a suggestion to update "support needed".
- **Value:** PRJ-10, PRJ-11 in the UI; UC-03 steps "request to join with role, owner accepts".

**2. Traceability**
- **SRS:** PRJ-10, PRJ-11, ACC-03, UI-03, UI-05.
- **Plan tasks:** T6 (`JoinRequestDialog`, `JoinRequestsPanel`).
- **Inherited acceptance:** E2E `join-project.spec.ts` (UC-03) — request and accept part.

**3. Scope**
- **Included:** `JoinButton` (states from a small `GET /projects/:id/my-join-status` call added in S02's routes, A-9, or derived from the project DTO); `JoinRequestDialog` (React Hook Form, counters, `VerifyEmailPrompt`); `NotAcceptingNotice`; `JoinRequestsPanel` (owner/admin; tabs Pending / History; accept; decline dialog with optional note ≤ 200 and a hint "Keep it short and polite"; cap message on `TEAM_FULL`); `AcceptingToggle` with a dialog: "Close pending requests" vs "Keep reviewing them" (default keep) and a suggestion linking to the support-needed section; strings in `projects.json`; notification i18n keys for the join types.
- **Excluded:** team settings (S06).
- **Behavior after:** members request to join; deciders handle requests from the panel.
- **Edge cases:** cooldown shows the reopen date in local time; a request accepted in another tab → panel refreshes; `en-XA` and Ethiopic text in messages.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/projects/components/team/{JoinButton, JoinRequestDialog, NotAcceptingNotice, JoinRequestsPanel, DeclineRequestDialog, AcceptingToggle}.tsx` | New | Join UI | Plan file table + decisions |
| `apps/web/src/features/projects/api.ts`, `hooks.ts` | Existing | Join calls | Wiring |
| `apps/web/src/features/projects/pages/ProjectPage.tsx` | Existing (PP1.6-S08) | Place button/notice | Integration |
| `packages/shared/locales/en/projects.json`, `notifications.json` | Existing | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Six components | New | 290 |
| `api.ts`, `hooks.ts` | Modified | 45 |
| `ProjectPage.tsx` | Modified | 10 |
| Strings | Modified | 55 |
| **Total** | | **~400** |

**6. Implementation steps:** E2E (request + accept part of UC-03) and component tests → components → page integration → strings.

**7. Testing plan**
- **E2E (full stack):** member requests to join with a role → owner sees the bell and the panel → accepts → member sees the project as a member; decline with a note → requester sees the neutral notice with the note; toggle off with "close" → pending request closed and requester notified; project page shows "Not accepting requests right now".
- **Unit:** button states; dialog validation; panel actions and cap message.
- **Accessibility:** dialogs and toggle labelled; axe passes.

**8. Acceptance criteria**
- Members can request to join with a role and see their request's state; owners and admins accept or decline (optional note) and control whether requests are accepted (PRJ-10, PRJ-11).

**9. Dependencies and integration**
- **Prerequisites:** S02; PP1.6-S08 (project page).
- **Contracts provided:** join UI components.
- **Downstream:** S06 (settings page embeds the panel and toggle).
- **Parallel:** with S06/S07 after S03/S04.
- **Unresolved:** A-9.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: see below.

**Approved (D-333, "aac"):** Follow became an outline button; the wait, note, "not accepting" and "full" moved to a box below the summary; the join E2E allows 90 s per test. **Built as S08 (2026-11-11, branch `slice/pp1.7-s08`, D-330):** about 645 production lines (about 60 of them strings), over 500 and the ~400 estimate.
- Project page: "Request to join" next to Follow for members who aren't on the team (published projects); its states come from `my-join-status`: the dialog (role required, up to 80; message optional, up to 500 with a counter; the reopen date in the member's calendar on `JOIN_COOLDOWN`), "Your request is waiting for an answer." with Withdraw request, the reopen date with the team's note, "Not accepting requests right now", "This team is full right now." Teammates see Edit project (if they may edit) and, for owners and admins, Team.
- `/projects/:id/team` (owners and admins; others "not found"): the Join requests tab with the "Accepting join requests" switch (turning it off asks keep or close, keep by default, with a link to edit the project's support needed) and the requests panel (waiting, with the expiry date; accept; decline with an optional note up to 200 and "Keep it short and polite."; the 90-day history with each status). S09 adds members and invitations here.
- API: the project answer now has `acceptingJoinRequests` for everyone with the full view and `myPermission` for teammates; **every teammate who may edit gets `sectionVersions`** (P1.6 gave it to the owner only, so editors who joined couldn't use the editor).
- Web errors: numeric details fill the message (e.g. TEAM_FULL's `{{cap}}`).
- **Accessibility fix in the P1.4 bell:** with unread notifications on desktop, the visible text ("2" + "Notifications", no space) wasn't part of the name "Notifications, 2 new" (axe `label-content-name-mismatch`, WCAG 2.5.3). The word now comes first in the markup (second on screen) with a space. Above 9 the badge shows "9+" while the name gives the number; that case may still be flagged.
- Tests: web `Team.test.tsx` (7); API 1 (teammate fields); E2E `join-project.spec.ts` (2 × phone and desktop): request → accept from the team page; switched off, then a neutral decline with a note. Full browser suite: 146 passed, 4 failed (the known local PWA check twice; sign-up on phone and the network flow on desktop timed out and passed on rerun, 8/8). First load 188.54 kB of 250 kB. Screenshots: `docs/screenshots/pp1.7/`.


---

### PP1.7-S06 — Web team management

**1. Identity**
- **Feature:** `/projects/:id/team` (team settings) lets owners and admins manage the team: the members list with each person's role clearly labelled, invite people (search members; permission choice where only the owner sees "Admin"; for `invited` projects, a non-blocking tip "Share only with people you trust; consider an NDA for inventions" with a link to the IP guidance), change permissions and role titles, remove members (confirmation; the person is notified), revoke invitations; members can leave, admins can step down; the owner can offer ownership (re-authentication) and cancel the offer. It embeds the requests panel and the accepting toggle from S05.
- **Value:** PRJ-12 in the UI; your role and NDA-tip decisions.

**2. Traceability**
- **SRS:** PRJ-12, PRJ-07 (NDA tip for invited projects, from P1.6), SEC-03 (reauth on transfer), UI-05.
- **Plan tasks:** T6 (`InviteMemberDialog`, `MemberRow`, `ProjectTeamSettingsPage`).
- **Inherited acceptance:** plan test intent "[PRJ-12] invite as editor → accept → can edit content but not visibility" (UI side).

**3. Scope**
- **Included:** `ProjectTeamSettingsPage` (team viewers with `full`; actions shown per team policy); `MemberRow` (avatar/name or "A team member"/"the project owner" for blocked pairs; role badge; actions menu); `InviteMemberDialog` (member search using the P1.9-ready people lookup — until P1.9, a simple name/email-prefix lookup endpoint limited to verified members, A-10; permission radio with Admin only for the owner; role title; NDA tip when the project visibility is `invited`); `ChangeRoleDialog`; `RemoveMemberDialog`; `LeaveTeamDialog` (owner sees "Transfer ownership first"); `StepDownAction`; `OfferOwnershipDialog` (`withReauth`; eligible members only; pending offer banner with Cancel); pending invitations list with Revoke; strings.
- **Excluded:** inbox for invitees (S07).
- **Behavior after:** owners/admins manage the whole team from one page.
- **Edge cases:** cap reached → Invite disabled with the message; admin viewing another admin → no actions; a member removed while viewing → redirected with a notice.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/projects/pages/ProjectTeamSettingsPage.tsx` | New | Team settings | Plan file table |
| `apps/web/src/features/projects/components/team/{MemberRow, InviteMemberDialog, ChangeRoleDialog, RemoveMemberDialog, LeaveTeamDialog, OfferOwnershipDialog, PendingInvitationsList}.tsx` | New | Management UI | Plan + decisions |
| `apps/api/src/modules/projects/http/team.routes.ts` | Existing (S03) | Invitee lookup endpoint (A-10) | Invite dialog |
| `apps/web/src/features/projects/api.ts`, `hooks.ts` | Existing | Calls | Wiring |
| `apps/web/src/app/router.tsx` | Existing | Route | Wiring |
| `packages/shared/locales/en/projects.json` | Existing | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `ProjectTeamSettingsPage.tsx` | New | 70 |
| Seven components | New | 245 |
| Invitee lookup endpoint | Modified | 25 |
| `api.ts`, `hooks.ts` | Modified | 40 |
| `router.tsx` | Modified | 5 |
| `projects.json` | Modified | 35 |
| **Total** | | **~420** |

**6. Implementation steps:** E2E (invite → accept → permissions → remove; ownership offer) and component tests → components → page → route → strings.

**7. Testing plan**
- **E2E (full stack):** owner invites a member as editor (NDA tip visible on an `invited` project) → invitee accepts (S07 inbox) → editor can edit content but the visibility control is absent; admin cannot see "Admin" in the invite permissions; owner removes a member after confirmation → removed member notified; owner offers ownership → reauth → target accepts (S07) → old owner shown as admin.
- **Unit:** actions shown per role; dialogs' validation; blocked-teammate rendering.
- **Accessibility:** menus and dialogs keyboard-operable; axe passes.

**8. Acceptance criteria**
- Owners and admins manage invitations, roles and removals within their powers, with roles clearly shown; ownership is offered with re-authentication and can be cancelled (PRJ-12).

**9. Dependencies and integration**
- **Prerequisites:** S03, S04, S05; PP1.1-S13 (`withReauth`).
- **Contracts provided:** team settings page.
- **Downstream:** P3.2 (Lab permissions UI may link here).
- **Parallel:** with S07.
- **Unresolved:** A-10.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: see below.

**Approved (D-335, "aac").** **Built as S09 (2026-11-11, branch `slice/pp1.7-s09`, D-334):** about 479 production lines (web only; no API change).
- `/projects/:id/team` now opens to every teammate, on the **Members** tab; **Join requests** stays for owners and admins (a member asking for it gets Members). The project page shows "Team" to every teammate.
- Members tab: each person with avatar, name (profile link), permission badge (Owner, Admin, Editor, Member), role, contribution and joining date; "(you)" on your own row; a teammate in a block either way shows as "A team member" or "The project owner" with no link.
- Actions follow the server's rules: the owner may "Change role" (Admin, Editor or Member, each with a one-line description, plus the role title) and "Remove from team" for everyone else; admins for editors and members only; on your own row "Edit my role" (role title and what you contribute, up to 300, with a counter), "Step down as admin" (Editor or Member) and "Leave team" (leaving goes to the project page; the owner gets "As the owner, you need to hand over ownership before you can leave." with Close only). Removal asks first and names the person.
- Tests: web `Team.test.tsx` now 11 (4 new: owner change and remove, admin limits and step down, member's own role and leaving, owner leave message and the blocked teammate); the S08 ones open the Join requests tab directly. E2E `join-project.spec.ts` now 3 × phone and desktop: the new one changes a role, edits the contribution and leaves. Screenshots: `docs/screenshots/pp1.7/members-*`.



**Approved (D-336, "aac"; NDA tip added to the counsel review list).** **Built as S10 (2026-11-11, branch `slice/pp1.7-s10`, D-334):** about 511 production lines (web only), slightly over 500.
- **Invitations** tab (owners and admins): "Invite member" opens a dialog: one field for a full email address or a name (a name searches your connections only, D-321; at least 2 characters); people already on the team or invited are marked; choose one, pick the permission (Admin only for the owner, each with its description) and an optional role; "Send invitation". On "Invited people" projects the dialog starts with the NDA tip and "Read the IP notice" (`/legal/ip`, D-334). Below: invitations waiting for an answer (with expiry and "Revoke invitation"; admins can't revoke admin invitations) and the 90-day history (Accepted, Declined, Revoked, Expired).
- **Ownership offer** (owner, Members tab): "Offer ownership" on every other teammate's row opens a confirmation, then the password prompt ("Confirm it's you"); while the offer is open a banner says to whom and until when, with "Cancel offer". The recipient's side is S11.
- Tests: web `Team.test.tsx` now 16 (5 new: invite with Admin and the NDA tip, the admin's limits, revoke, offer, banner and cancel); E2E `join-project.spec.ts` now 4 × phone and desktop (the new one: invite by email and revoke; offer with the real password prompt, then cancel). Screenshots: `docs/screenshots/pp1.7/invit*`.
---

### PP1.7-S07 — Web team display, invitations inbox and profile projects

**1. Identity**
- **Feature:** the project page's Team section lists members with roles, role titles and contributions (blocked-teammate rule applied); members edit their own contribution inline. An invitations inbox (`/projects/invitations`, linked from notifications and the Network page) lists project invitations and ownership offers with Accept/Decline. Profiles show a Projects section (PRF-03) with each project's summary card, the person's role and contribution, an "Archived" label where relevant, and — on your own profile — a "Hide from my profile" toggle per project with hidden ones marked "Hidden from your profile".
- **Value:** PRJ-11 ("list the member on the project with their role and add the project to their profile"), PRF-03, PRJ-12 (accepting invitations and offers).

**2. Traceability**
- **SRS:** PRJ-11, PRJ-12, PRF-03, UI-03.
- **Plan tasks:** T6 (`TeamSection`, `ProfileProjects`).
- **Inherited acceptance:** E2E `join-project.spec.ts` (UC-03) final step "project appears on profile".

**3. Scope**
- **Included:** `TeamSection` (replaces the P1.6 placeholder on the project page; role badges; "Edit my contribution" for the current member; "Manage team" link for owner/admins); `InvitationsInboxPage` (pending invitations with project summary, permission, role title, inviter; ownership offers with Accept (`withReauth`)/Decline; history "Expired" for 90 days); `ProfileProjects` (replaces the P1.3 placeholder; `ProjectSummaryCard` + role + contribution + archived label; own view: hide toggle and "Hidden from your profile" marker); strings.
- **Excluded:** team management actions (S06).
- **Behavior after:** UC-03 completes visibly: the joined project appears on the member's profile with the role.
- **Edge cases:** a project that becomes private → disappears from others' views of the profile at once; deleted project → removed from lists; invitation accepted elsewhere → inbox refreshes.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/projects/components/team/{TeamSection, ContributionEditor}.tsx` | New | Team display | Plan file table |
| `apps/web/src/features/projects/pages/InvitationsInboxPage.tsx` | New | Invitations and offers | PRJ-12 + your decision |
| `apps/web/src/features/profile/components/ProfileProjects.tsx` | New | PRF-03 | Plan file table |
| `apps/web/src/features/projects/pages/ProjectPage.tsx`, `features/profile/pages/ProfilePage.tsx` | Existing | Replace placeholders | Integration |
| `apps/web/src/features/projects/api.ts`, `hooks.ts`; `features/profile/api.ts` | Existing | Calls | Wiring |
| `apps/web/src/app/router.tsx` | Existing | Inbox route | Wiring |
| `packages/shared/locales/en/projects.json`, `profile.json` | Existing | Strings | C-7 |
| `apps/web/e2e/join-project.spec.ts` | New (test, 0 LOC) | UC-03 | Plan |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `TeamSection.tsx`, `ContributionEditor.tsx` | New | 85 |
| `InvitationsInboxPage.tsx` | New | 75 |
| `ProfileProjects.tsx` | New | 65 |
| Page integrations | Modified | 15 |
| API/hooks | Modified | 30 |
| `router.tsx` | Modified | 4 |
| Strings | Modified | 26 |
| **Total** | | **~300** |

**6. Implementation steps:** write `join-project.spec.ts` (full UC-03) and component tests → team section → inbox → profile projects → strings.

**7. Testing plan**
- **E2E (full stack, UC-03):** a developer filters/opens a project (browse arrives in P1.9; the test opens the project URL directly), requests to join with a role → owner accepts → the project appears on the developer's profile with the role and on the project's team list (plan); member edits their contribution → shown on both; member hides the project → gone from a third party's view of the profile, shown as "Hidden from your profile" on their own; invitation accepted from the inbox; ownership offer accepted from the inbox.
- **Unit:** team section rendering incl. blocked-teammate rule; profile projects own vs others' view.
- **Accessibility:** axe on project page, inbox and profile.

**8. Acceptance criteria**
- Accepted members are listed on the project with their role, and the project appears on their profile with role and contribution, filtered by visibility and the member's hide choice (PRJ-11, PRF-03).
- Invitees and offered owners can accept or decline from one inbox.

**9. Dependencies and integration**
- **Prerequisites:** S03, S04; PP1.6-S08 (`ProjectSummaryCard`, page), PP1.3-S07 (profile page).
- **Contracts provided:** `TeamSection`, `ProfileProjects`, inbox.
- **Downstream:** P1.8 (activity next to projects on profiles), P1.9.
- **Parallel:** with S06.
- **Unresolved:** none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: see below.

**Approved (D-337, "aac"; "Invitations" added to the account menu).** **Built as S11 (2026-11-11, branch `slice/pp1.7-s11`, D-334):** about 349 production lines (web only).
- **Team on the project page:** a "Team" section for everyone with the full view: avatar, name (profile link), permission and role ("Editor · Hardware lead"); a teammate in a block either way as "A team member" or "The project owner", no link.
- **`/invitations`** (signed in; the target of the invitation and ownership notifications): "Ownership offers" (who offers which project, what changes, expiry; "Accept ownership" asks for the password, Decline tells the owner) and "Invitations to join a team" (project, permission, role, expiry; Accept opens the project; Decline tells nobody, A-4; View project). In the account menu after My projects (D-337).
- **Profile projects** (PRF-03, D-i): the "Projects" section of a profile (it said "coming soon") lists the projects the viewer may see with permission, summary, role, contribution and "Archived"; on your own profile, projects you hid are marked "Hidden from your profile" and each has a "Show on my profile" switch.
- Tests: web `Team.test.tsx` now 19 (inbox accept, decline and ownership; team section with a blocked teammate), `ProfilePage.test.tsx` +1 (others vs own view and the switch); E2E `join-project.spec.ts` now 5 × phone and desktop: invite → accept from the inbox → the team section → the profile; then an ownership offer accepted with the password (both password prompts are answered only when asked, since the saved test sessions are shared). Screenshots: `docs/screenshots/pp1.7/{inbox,project-team-section,profile-projects}-*`.


---

## 5. Slice dependency graph

```
P1.6 (projects, policy, events, revisions) + P1.5 (blocks) + P1.4 + P1.2 (audit) + P1.3 (profiles)
   └──▶ PP1.7-S01 (model, policy, membership query)
           ├──▶ PP1.7-S02 (join requests) ──▶ PP1.7-S05 (web join flow)
           └──▶ PP1.7-S03 (invitations, membership)
                    └──▶ PP1.7-S04 (ownership, blocks, profile projects) ◀── S02
                              ├──▶ PP1.7-S06 (web team management) ◀── S05
                              └──▶ PP1.7-S07 (web team display, inbox, profile projects)
```

- S01: P1.6 (P1.5)
- S02: S01
- S03: S01
- S04: S01, S02, S03
- S05: S02
- S06: S03, S04, S05
- S07: S03, S04

No cycles.

---

## 6. Parallelizable slices and required execution order

**Recommended order:** S01 → S02 → S03 → S04 → S05 → S06 → S07.

| Window | Slices in parallel | Condition |
|---|---|---|
| After S01 | S02, S03 | — |
| After S02 | S05 | — |
| After S04 | S06 (needs S05), S07 | — |

**Critical path:** S01 → S03 → S04 → S06.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Part | Slice(s) |
|---|---|---|
| PRJ-10 | Request with role; owner notified; accept/decline | S01 (rules), S02 (API), S05 (UI) |
| PRJ-11 | Listed on the project with role | S02 (member row), S03 (members list), S07 (team section) |
| PRJ-11 / PRF-03 | Project on the member's profile with role and contribution | S04 (API), S07 (UI) |
| PRJ-12 | Invitations; admin/editor roles; removal | S03 (API), S06 (UI), S07 (inbox) |
| PRJ-12 | Ownership (proposed transfer) | S04 (offers), S06/S07 (UI) |
| PRJ-06 | `invited` access via pending invitations; membership-based projection | S01 |
| TRS-02 | Blocks in teams | S01 (display rule), S04 (closures/revocations), S03/S07 (lists) |
| TRS-06 | Role changes and transfers audited | S03, S04 |

| Plan task | Slice(s) |
|---|---|
| T1: migration with `active_key` | S01 (+ ownership offers, toggle, cap override, hide flag) |
| T2: team policy tests | S01 |
| T3: `TeamService` (join … transfer) | S02 (join), S03 (invite, members), S04 (transfer as offers) |
| T4: extend projection policy | S01 |
| T5: profile projects via port | S04 |
| T6: web team UI and profile section | S05, S06, S07 |

| Plan test / DoD | Verified in |
|---|---|
| [PRJ-10] owner notified; non-owner can't accept; duplicate → 409 | S02 |
| [PRJ-11] member listed and on profile with role | S02, S04, S07 |
| [PRJ-12] editor permissions; removal loses access; admin can't remove owner | S03 |
| [PRF-03] private project listing rule | S04 |
| E2E UC-03 | S05 + S07 |
| DoD: team permission matrix fully tested | S01 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Team policy matrix and projection with membership/invites | S01 | All slices; P1.8 (who can post project updates), P3.2 |
| `ProjectMembershipQuery` (`membership`, `memberIds`, `projectsOf`) | S01 | P1.8, P3.2, P3.12, S04 |
| Teammate display rule for blocked pairs | S01 | S03, S07; P1.8 (comment collapsing "Comment from a blocked member") |
| Join-request API, toggle, events, notification types | S02 | S05; P1.11 (decline notes reportable) |
| Invitation and membership API; audit actions `project.member.*` (actor role `member`) | S03 | S06, S07; P1.12 export |
| Ownership offers; `systemTransferOnAccountDeletion` | S04 | P1.12 |
| Block handler for team items | S04 | — |
| Platform cap override (API) | S04 | Admin UI later (A-8) |
| Profile `projects` and per-member hide | S04 | S07; P1.9 (people results may show projects) |

**Boundary with P1.8:** project updates are posted by team members with content permission (policy); followers' feeds via `FollowQuery`; comments from a blocked teammate collapsed for the blocker; mentions between blocked teammates blocked.
**Boundary with P1.11:** decline notes and member-facing text are reportable; the block confirmation's report link becomes active.
**Boundary with P1.12:** account deletion calls `systemTransferOnAccountDeletion`; membership rows and team history are included in exports and removed on purge.

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? |
|---|---|---|
| S01 | ~330 | Yes |
| S02 | ~385 | Yes |
| S03 | ~420 | Yes |
| S04 | ~310 | Yes |
| S05 | ~400 | Yes |
| S06 | ~420 | Yes |
| S07 | ~300 | Yes |
| **Total** | **~2,565** | All in range; no exceptions |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: target phase P1.7; same conventions; 300–500 LOC sizing.
- D-b: neutral join decline (no decider identity; optional polite note), 30-day cooldown, neutral closure on archive/delete, silent closure on owner block.
- D-c: ownership offers must be accepted (eligibility, one pending, cancellable, 14-day expiry with notices, old owner → admin, audited and recorded); account-deletion system path defined for P1.12.
- D-d: blocks in teams: membership stays, contact stops, shared work visible, blocked comments collapsed, "A team member"/"the project owner" display, removal never a side effect, report link with block confirmation.
- D-e: 30-day expiry for requests and invitations with expiry notices, owner reminder 3 days before, "Expired" history for 90 days, no cooldown after expiry.
- D-f: owner manages admins; admins step down/leave; role changes audited, recorded, notified; owner untouchable except by transfer; roles clearly shown.
- D-g: accepting toggle with close-or-keep (default keep), visible notice, support-needed suggestion, revision recorded.
- D-h: team cap 50 (config), invitations count, requests only when accepted, clear message, platform-admin override audited.
- D-i: per-member "hide from my profile" with visibility always respected and own-view marker; archived follows the same rule.

**Assumptions (please confirm or correct):**
- **A-1:** the optional decline note is plain text up to 200 characters, stored on the join request, shown only to the requester, and reportable (P1.11) and scannable (P2.4).
- **A-2:** expired pending rows release their `activeKey` either in the daily job or lazily inside the next request/invitation transaction, so an expired item never blocks a new one.
- **A-3:** if a project admin and the requester are in a block relationship, that admin doesn't see the request (other deciders do); only an **owner** block closes the request.
- **A-4:** declining an invitation does not notify the inviter (the invitation simply shows "Declined" in the team's pending list).
- **A-5:** the audit log's `actorRole` gains the value `member` for project-level actions by regular users (role changes, transfers); the hash chain covers it as before.
- **A-6:** inviting someone who already has a pending join request returns 409 with a hint to accept the request instead.
- **A-7:** accepting an ownership offer also requires recent re-authentication (the plan only states it for the owner's side).
- **A-8:** the platform-admin team-cap override is API-only in P1.7 (`PUT /admin/projects/:id/team-cap`); an admin-console UI is added with the admin projects section later (P1.13 or when curation needs it).
- **A-9:** the join button state comes from a small `GET /projects/:id/my-join-status` endpoint (pending, cooldown until, not accepting, team full, member).
- **A-10:** until people search exists (P1.9), the invite dialog uses a minimal lookup endpoint (verified members by name or email prefix, rate-limited, block-aware); P1.9 replaces it with real search.

**Risks:**
- **R-1:** many configurable timers (expiry, cooldown, reminders, offer expiry, history cleanup) increase test surface; mitigated by derived states + one daily maintenance job with fake-clock tests.
- **R-2:** blocked-teammate display must be applied consistently in every list that shows team members (team section, settings, activity in P1.8); the display rule lives in one helper.
- **R-3:** the minimal invitee lookup could be used to enumerate members; mitigated by verified-only results, rate limiting and block awareness (A-10).

**Gaps:** **G-1** admin UI for team caps (A-8); **G-2** reporting (P1.11) — link only; **G-3** comment collapsing and mention blocking for teammates are implemented in P1.8 using the rules decided here.

**Unresolved questions:** none block S01–S07. A-1 to A-10 are open for your confirmation.

**Answers (D-321, 2026-11-11):** sizing as P1.6: each slice is re-estimated when it starts and split if over 500 lines. A-1, A-2, A-5 and A-9 confirmed as written. **A-10 changed:** the invite lookup finds any verified member only by exact email address, or by name among the inviter's own connections (no prefix search across all members); rate-limited and block-aware. A-3, A-4, A-6, A-7 and A-8 are asked when their slices start.

**Split and answer (D-323, 2026-11-11):** the plan's S02 is built as **S02** (ask, list, accept within the cap, decline, withdraw, and three notifications) and **S03** (the accepting switch, closures on archive and delete, the daily job and three notifications); the plan's S03–S07 become S04–S08. The sections below keep their original headings. **A-3 confirmed** as written.

**Split again (D-324, 2026-11-11):** S02 came out at about 647 lines. **S02** = ask to join, withdraw, the Join button state and the "asked to join" notice; **S03** = the requests list and history, accept, decline and their notices; **S04** = the switch, closures and daily job (D-323's S03). The plan's S03–S07 become S05–S09.

**S05 (D-328, 2026-11-11):** the plan's S03 (invitations and team membership) is built as one slice of about 800 lines (founder's choice, over 500). **A-4** and **A-6** confirmed as written.

**Split (D-330, 2026-11-11):** the plan's S04 is built as **S06** (ownership offers and the system handover) and **S07** (block handling, the admin team cap, profile projects and the hide switch); the web slices become S08–S10. **A-7** and **A-8** confirmed as written.

**Web split (D-334, 2026-11-11):** S08 = the plan's S05 (built); the plan's S06 is built as **S09** (Members tab) and **S10** (invite dialog, pending invitations, ownership offer); the plan's S07 is **S11** (team on the project page, the Invitations inbox, profile projects). The NDA tip links to the IP notice until counsel's guidance exists.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase P1.7 requirement mapped | Yes: PRJ-10, PRJ-11, PRJ-12, PRF-03, PRJ-06 extension, plus TRS-02/TRS-06 applications (§7) |
| Every plan task T1–T6 mapped | Yes (§7) |
| Every plan test and DoD item verified | Yes (§7) |
| Your decisions D-b to D-i reflected | Yes: S01 (rules, cap, display rule), S02 (decline, cooldown, expiry, toggle), S03 (owner-only admins, audit), S04 (offers, blocks, hide, cap override), S05–S07 (UI) |
| One cohesive feature per slice; 300–500 LOC | Yes (§9) |
| Clear scope boundaries | Yes |
| LOC excludes tests and generated SQL | Yes |
| Valid dependency order | Yes (§5) |
| No reliance on unimplemented functionality | Yes; invitee lookup bridges until P1.9; account-deletion path invoked by P1.12 |
| Observable acceptance criteria | Yes |
| No scope leakage | Yes; updates, messaging, reporting and admin UI excluded |
