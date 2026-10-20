# Phase P3.2 — Lab workspaces: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "P3.2 — Lab workspaces" (tasks T1–T10).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` (planned, **not built**).
**Slice ID format:** `PP3.2-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P3.2 scope summary

**Objective (from the plan, refined by your decisions):** each project team gets a private Lab with tasks, milestones, files (scanned, quota, trash), discussion threads and Markdown documents with version history, restore and an approval gate for AI Mentor proposals; content stays with the team when people leave; reports reach moderators only as frozen snapshots.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| SUP-04 | "Give each project team a private Lab workspace with tasks (assignee, due date, status), files, milestones and discussion threads." | S01–S04, S07, S08 |
| AI-17 (support) | "Co-create editable deliverables … save them to the project's Lab workspace with a version history." | S05, S09 |
| AI-19 (support) | Mentor creates Lab tasks after approval (P3.14) — `source`, `agent_action_id` fields | S02 |
| UI-01 | Lab tab and nav item | S07 |
| TRS-01 | Reports on Lab content (team members) | S04 |
| PRIV-01/02 | Export/erasure of Lab content | S06 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.6 | Project deletion purge (30 days, case holds); IP notice | S06 |
| P1.7 | `ProjectMembershipQuery`, roles owner/admin/editor/member, immediate removal effects | S01 |
| P1.8 | Mention tokens; edit any time with "Edited" label | S04 |
| P1.11 / P1.12 | Report adapters, frozen snapshots, audited evidence flow; export/erase adapters | S04, S06 |
| P2.1 | `lab` flag | all |
| P2.3 | Realtime presence (Redis TTL) | S05 |
| P2.4 | Upload pipeline, ClamAV, upload pause, scam detector | S03, S04 |
| P2.6 | Word-diff utility | S05 |
| P2.10 | Sanitized Markdown renderer, version-check pattern | S05 |
| P3.1 | Native camera/uploads, deep links (`/projects/:id/lab…`) | S08 |

**Your decisions for this phase (2026-10-19):**

- **Documents:** editing uses a version check (stale save → 409, the user's text kept). Autosave every 30 s writes a **private draft per editor** (not visible to others until saved). A new version is created on explicit Save (optional change note) or when the editor's last version is older than 10 minutes (coalescing, like P1.6). History lists versions with editor and date, side-by-side word diff (P2.6), and **"Restore this version"** for editors and above — with confirmation, creating a new version whose change note records the restored version number. Markdown only, sanitized (P2.10). **AI Mentor edits are always proposals**: they appear as a suggested version that a human must Accept or Reject; only on acceptance is a version created, labelled "Mentor (accepted by [name])". Show who else is editing ("Hana is editing") using the P2.3 presence mechanism; the version check remains the safety net.
- **Files:** same types and processing as P2.4 attachments (images re-encoded, PDF/Office via P1.6 validator, TXT/CSV; SVG disallowed), ClamAV before access, ≤ 10 MB each, private bucket with 10-minute signed URLs and download headers; **team quota 2 GB per workspace** (config) with usage shown and a **warning at 80%**; uploader or editor+ can delete; deleted files go to a **workspace trash for 30 days** (restorable by editors+) before purge; upload pause (P2.4) applies; no file versioning (re-upload = new file); all files purged when the workspace is purged; workspace files excluded from personal data export except files the user uploaded. Backlog: engineering formats (STL, DXF, STEP) after a security review.
- **Threads and moderation:** posts ≤ 3,000 characters, mentions of team members only (P1.8 tokens), **edit any time with an "Edited" label** (one rule across the product, P1.8), delete by author or owner/admin; scam detector on posts. Team members can report a thread post, a document version or a **file** (new P1.11 targets); moderators see only frozen snapshots — posts with ±3 posts of context; files with reference, scan result and filename only (opening the file only through the audited P1.11 evidence flow); never the live Lab; no other staff browsing. Reporting a member doesn't remove them; owners manage membership; moderators can suspend accounts (P1.11). **Requests from authorities for Lab content follow a separate documented legal process** (counsel list), not handled by moderators.
- **Lifecycle:** leaving or being removed → immediate loss of access; their tasks unassigned; **their private autosave drafts deleted immediately**; their documents, files and posts stay with the team. Account deletion: authored thread posts deleted (plan); document versions kept with editor "Former member" (personal data inside kept documents isn't edited automatically); a **review step lists Lab files the user uploaded, with "Also delete my uploaded files" (default off)** — owners get an in-app notice if files are removed; export includes own authored items and own uploaded files. Project deletion: the Lab is hidden and purged with the project after 30 days (P1.6) unless under an open case. Owner/admin can delete any Lab item (audited). **Counsel list:** team-content retention after account deletion, and contribution/IP ownership in Labs (whether the P1.6 IP notice covers Lab contributions).

**Out of scope:** WYSIWYG editing; real-time co-editing (CRDT); file versioning; engineering file formats (backlog); AI features themselves (P3.10+ use the proposal mechanism).

**Phase dependants:** P3.12 (Mentor deliverables saved as document proposals), P3.14 (agent creates tasks with `source = mentor`, `agent_action_id`, after approval), P3.3 (challenge submissions may link Lab documents — optional).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Model and policy → tasks/milestones → files → threads and reports → documents → privacy/lifecycle → three web slices. TDD with the full permission matrix (owner, admin, editor, member, removed member, outsider, blocked × every action), `[SEC-01]` on every route (non-members always 404), fake-clock tests for trash and coalescing.

**LOC methodology:** unchanged — production TS/TSX, `schema.prisma`, translation JSON count; tests, fixtures, generated SQL and docs excluded. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP3.2-S01 | Lab data model, policy and workspace | P1.7, P2.1 | ~420 | Migration, permission matrix, lazy workspace, `LabQuery` (for AI), Lab home API. |
| PP3.2-S02 | Tasks and milestones | S01 | ~450 | CRUD, reorder, assignee rules, statuses, `source`/`agent_action_id`, `lab.task_assigned`. |
| PP3.2-S03 | Lab files | S01, P2.4 | ~450 | Upload pipeline, ClamAV, quota with 80% warning, signed URLs, trash 30 days + restore, purge. |
| PP3.2-S04 | Threads, mentions and Lab reports | S01, P1.8, P1.11 | ~480 | Threads/posts, mentions, edit/delete, detector, notifications, report targets (post, document version, file) with snapshot rules. |
| PP3.2-S05 | Documents, versions and proposals | S01, P2.3, P2.6, P2.10 | ~490 | Version check, private autosave drafts, coalescing, restore, history + diff, proposals (accept/reject), presence. |
| PP3.2-S06 | Lab privacy and lifecycle | S01–S05, P1.12, P1.6 | ~400 | Member removal effects, account-deletion review step, export/erase adapters, project purge, audited owner/admin deletes. |
| PP3.2-S07 | Web Lab home, board and milestones | S01, S02 | ~480 | `LabHomePage`, `LabBoardPage` (kanban + accessible list), `LabMilestonesPage`, project Lab tab, nav. |
| PP3.2-S08 | Web files and threads | S03, S04 | ~450 | `LabFilesPage` (quota, trash), `LabThreadsPage` (mentions, edit, report). |
| PP3.2-S09 | Web documents | S05 | ~450 | `LabDocumentPage` (editor + preview, presence, history, diff, restore, proposals). |

---

## 4. Shared definitions

**Data model (`p3_2_lab`):**
- `lab_workspaces`: `id`, `project_id` UNIQUE, `quota_bytes`, `used_bytes`, `created_at`, `hidden_at?` (project deleted).
- `lab_milestones`: `id`, `workspace_id`, `title`, `due_date?`, `status` `{ open, done }`, `position`, `version` (content edits), timestamps.
- `lab_tasks`: `id`, `workspace_id`, `title`, `description?`, `assignee_id?`, `due_date?`, `status` `{ todo, in_progress, done }`, `milestone_id?`, `position`, `source` `{ user, mentor }`, `created_by`, `agent_action_id?`, `version` (content edits), timestamps.
- `lab_thread_reads`: (`thread_id`, `user_id`) PK, `last_read_post_id`, `updated_at` (unread marker).
- `lab_files`: `id`, `workspace_id`, `storage_key`, `thumb_key?`, `filename`, `mime`, `size_bytes`, `scan_status`, `uploaded_by?`, `created_at`, `trashed_at?`, `trashed_by?`.
- `lab_threads`: `id`, `workspace_id`, `title`, `created_by?`, `created_at`.
- `lab_thread_posts`: `id`, `thread_id`, `author_id?`, `body`, `risk_flags`, `moderation_status`, `created_at`, `edited_at?`, `deleted_at?`.
- `lab_documents`: `id`, `workspace_id`, `title`, `kind` (deliverable type code), `current_version_id?`, `version_no`, `created_by?`, `source` `{ user, mentor }`, `deleted_at?`.
- `lab_document_versions`: `id`, `document_id`, `version_no`, `content_md`, `editor_id?`, `editor_kind` `{ user, mentor }`, `accepted_by?`, `change_note?`, `restored_from_version?`, `moderation_status`, `created_at`.
- `lab_document_drafts`: (`document_id`, `user_id`) PK, `content_md`, `base_version_no`, `updated_at` (private).
- `lab_document_proposals`: `id`, `document_id`, `content_md`, `base_version_no`, `proposed_by_kind` `{ mentor }`, `requested_by` (the user who asked the Mentor), `status` `{ pending, accepted, rejected }`, `decided_by?`, `decided_at?`, `created_at`.

**Permission matrix (lab.policy):** read everything — owner, admin, editor, member; create/edit tasks, threads, posts, files, documents — member+; manage milestones, restore document versions, restore trashed files, empty trash (confirmed, audited) — editor+; delete any item, permanently delete a single file — owner/admin; delete own post/file — author/uploader; non-members (incl. removed, outsiders, blocked) — 404 everywhere.

**Error codes:** `404` (non-member), `422 ASSIGNEE_NOT_MEMBER`, `409 EDIT_CONFLICT`, `413 QUOTA_EXCEEDED`, `409 PROPOSAL_STALE`, `403 FORBIDDEN_ROLE`, `422 VALIDATION_FAILED`.

**Notification types (P2.2 row "Lab"):** `lab.task_assigned`, `lab.thread_reply`, `lab.mention`, `lab.proposal_ready` (to the requesting user), `lab.files_removed_by_deletion` (owners) — all non-urgent.

---

## 5. Detailed slice specifications

### PP3.2-S01 — Lab data model, policy and workspace

**1. Identity**
- **Feature:** the migration; a policy tested against the full team matrix; a workspace created lazily on first open; a Lab home API listing the user's workspaces; `LabQuery` exported for the AI phases.
- **Value:** SUP-04 foundation; plan T1, T2, T10.

**2. Traceability:** SRS SUP-04, UI-01; plan T1, T2, T10; plan test "a non-member → 404 on all lab endpoints; a removed team member loses access immediately".

**3. Scope**
- **Included:** §4 migration + P1.12 classification; `domain/lab.policy.ts` (§4 matrix, using P1.7 `ProjectMembershipQuery` with no caching beyond the request so removal is immediate — A-1); `requireLabAccess(action)` middleware (flag `lab` + membership → else 404); `GET /projects/:projectId/lab` (lazy create; returns counts and the viewer's capabilities); `GET /me/labs` (workspaces of current memberships, not hidden); `LabQuery` (`tasksFor`, `documentsFor`, `summary` — read-only, policy-enforced for a given actor, used by P3.11/P3.12); P2.1 registry key `lab` (release flag); authz matrix entries; on `ProjectMemberRemoved/Left` the member's sockets are removed from the Lab presence/document rooms immediately (P2.3 `RealtimePublisher`), and no new file URLs are issued (already-issued 10-minute URLs simply expire — A-1).
- **Excluded:** feature services (S02–S05).
- **Edge cases:** project archived → Lab read-only: downloads allowed, uploads and edits rejected (409 `LAB_READ_ONLY`), trash purge continues on schedule (A-2); project soft-deleted → Lab hidden (404).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration + classification | Modified/new | 120 |
| `lab.policy.ts` + middleware | New | 100 |
| Workspace service + routes | New | 90 |
| `LabQuery` | New | 70 |
| Flag registry, wiring | Modified | 40 |
| **Total** | | **~420** |

**6. Steps:** matrix tests → policy → middleware → workspace → `LabQuery`.

**7. Testing plan:** full matrix; non-member → 404 on every lab route; removed member loses access on the next request and their sockets leave the Lab rooms at once; archived project → uploads/edits 409, downloads still work; `LabQuery` refuses non-members; `[SEC-01]`.

**8. Acceptance criteria:** Lab access is exactly the team, enforced everywhere.

**9. Dependencies:** P1.7, P1.6, P2.1. **Unresolved:** A-1, A-2.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.2-S02 — Tasks and milestones

**1. Identity**
- **Feature:** team members create, edit, assign (to team members only), reorder and move tasks between statuses; editors+ manage milestones; tasks can carry a source (`user`/`mentor`) and an agent action id for P3.14; assignment notifies the assignee.
- **Value:** SUP-04 tasks and milestones; plan T3, T7 (task notifications).

**2. Traceability:** SRS SUP-04, AI-19 (support); plan T3; plan test "assigning a non-member → 422".

**3. Scope**
- **Included:** `lab-task.service.ts` (create/update/delete; `assignee_id` must be a current member → 422; `status` transitions free; `due_date` (date only); `milestone_id` in the same workspace; `position` reorder via `PUT /tasks/order` with fractional or index positions, last write wins for ordering only (A-3); **content edits** (title, description, assignee, dates, milestone, status) send the `version` they started from → stale → 409 `EDIT_CONFLICT` (A-3); `source` set by the caller context (`mentor` only through the P3.14 approved-action service, not via the public API)); `lab-milestone.service.ts` (editor+; reorder; status; deleting a milestone unlinks its tasks); routes under `/projects/:projectId/lab/tasks` and `/milestones`; filters (status, assignee, milestone, due before); `lab.task_assigned` notification (not for self-assignment); no scam detector on tasks (team-private working content — A-4).
- **Excluded:** UI (S07).
- **Edge cases:** assignee removed from team → task unassigned (S06 handler); concurrent reorder → last write wins on positions; concurrent content edits → version check (A-3).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `lab-task.service.ts` + repository | New | 160 |
| `lab-milestone.service.ts` + repository | New | 100 |
| Routes + Zod (tasks, milestones, reorder, filters) | New | 120 |
| Notifications | New | 40 |
| Shared schemas | New | 30 |
| **Total** | | **~450** |

**6. Steps:** service tests → services → routes → notifications.

**7. Testing plan:** assigning a non-member → 422; member creates/moves tasks; member can't manage milestones (403); reorder persists; stale content edit on a task or milestone → 409; milestone delete unlinks tasks; assignment notifies once; `source = mentor` not settable through the public API; `[SEC-01]`.

**8. Acceptance criteria:** tasks and milestones work under the policy.

**9. Dependencies:** S01. **Unresolved:** A-3, A-4.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.2-S03 — Lab files

**1. Identity**
- **Feature:** team members upload files (P2.4 types and processing, ClamAV before access) within a 2 GB workspace quota with an 80% warning; download via signed URLs; delete to a 30-day trash restorable by editors+; purge on expiry or workspace purge.
- **Value:** SUP-04 files; plan T4; plan test "file signed URL only for the team".

**2. Traceability:** SRS SUP-04, SEC-04; plan T4.

**3. Scope**
- **Included:** `POST /projects/:projectId/lab/files` (member+, `UploadPauseQuery`, `upload` rate limit; P2.4 processing incl. image re-encode and P1.6 validator, SVG rejected; ≤ 10 MB; quota check counting pending and trashed files — A-5 → 413 `QUOTA_EXCEEDED`; scan job generalized with target `lab_file`); `GET …/files` (list with status, uploader, size; trash view for editors+); `GET …/files/:id/url` (clean only; member; 10-minute signed URL; `Content-Disposition: attachment`, `nosniff`); `DELETE …/files/:id` (uploader or editor+ → trash); `POST …/files/:id/restore` (editor+); `DELETE …/files/:id/permanent` (owner/admin); `POST …/files/trash/empty` (editor+, confirmation token, audited `lab.trash_emptied` with count) (A-5); jobs: trash purge after 30 days, workspace purge (S06); `GET …/usage` → `{ used, quota, warn: ≥ 80% }`; notification to owners/admins at 80% (once per crossing).
- **Excluded:** UI (S08).
- **Edge cases:** infected → deleted, uploader notified, P2.4 signals; trashed files count toward the quota (A-5) — when full, editors+ are prompted to empty the trash.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `lab-file.service.ts` + repository | New | 150 |
| Routes (upload, list, url, delete, restore, permanent, usage) | New | 120 |
| Scan target generalization | Modified | 30 |
| Quota + 80% notice | New | 60 |
| Purge jobs | New | 60 |
| Strings/config | Modified | 30 |
| **Total** | | **~450** |

**6. Steps:** upload tests → service → url → trash/restore tests → jobs → quota notice.

**7. Testing plan:** signed URL only for team members (outsider 404); SVG/EXE rejected; EICAR blocked; quota exceeded → 413; 80% notice once; trash → restore by editor works, by member 403; trashed files count toward quota; "Empty trash" by editor (confirmed, audited), by member 403; purge after 30 days (fake clock); `[SEC-01]`.

**8. Acceptance criteria:** files are safe, private, within quota and recoverable for 30 days.

**9. Dependencies:** S01, P2.4, P1.6. **Unresolved:** A-5.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.2-S04 — Threads, mentions and Lab reports

**1. Identity**
- **Feature:** team members open threads and post (≤ 3,000 characters) with mentions of team members; authors edit any time ("Edited") and delete; owners/admins delete any post; replies and mentions notify; team members can report posts, document versions and files, which moderators see only as frozen snapshots.
- **Value:** SUP-04 threads; TRS-01 within the Lab; plan T5, T7.

**2. Traceability:** SRS SUP-04, TRS-01, TRS-07 (detector); plan T5, T7, moderation adapter [PROPOSED → confirmed].

**3. Scope**
- **Included:** `lab-thread.service.ts` (threads CRUD — title edit by creator or owner/admin; posts create/edit/delete; mentions parsed with P1.8 tokens, restricted to current members — non-members ignored (A-6); P2.4 `scamSignals.detect` → `risk_flags` and warnings; `lab.thread_reply` to thread participants (not self), `lab.mention` to mentioned members); routes under `/threads`, `/threads/:id/posts` (cursor pagination, oldest first within a thread, with `firstUnreadPostId` from `lab_thread_reads`; `POST /threads/:id/read { postId }` updates the marker; threads list shows unread counts — A-7); **report targets** (P1.11 adapters): `lab_thread_post` (snapshot: the post + up to 3 posts before and after, author ids), `lab_document_version` (snapshot: that version's content, editor), `lab_file` (snapshot: file reference, filename, scan result only; opening the file only via the audited P1.11 evidence flow) — reporter must be a current member; `ContentModerationPort` hide/remove for posts and document versions ("Removed by moderators"); no live-Lab access route for staff (authz matrix asserts 404); docs note: authority requests handled by the legal process (counsel list), not moderators.
- **Excluded:** UI (S08).
- **Edge cases:** author removed from team → their posts stay; author deleted → posts deleted (S06).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `lab-thread.service.ts` + repository | New | 150 |
| Routes + Zod | New | 90 |
| Mentions + notifications | New | 60 |
| Report adapters (3 targets) + snapshots | New | 140 |
| Detector integration, strings | Modified | 40 |
| **Total** | | **~480** |

**6. Steps:** service tests → service → routes → mention/notification tests → adapters (snapshot tests) → detector.

**7. Testing plan:** non-member can't read or post (404); mention of a non-member ignored; edit any time shows "Edited"; owner deletes another's post; reply/mention notifications; report a post → case with ±3 context frozen; file report snapshot has no content, file opened only via evidence flow (audited); moderators have no live-Lab route; scam warning on flagged post; `[SEC-01]`.

**8. Acceptance criteria:** threads work privately; reports expose only frozen snapshots.

**9. Dependencies:** S01, P1.8, P1.11, P2.4. **Unresolved:** A-6, A-7.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.2-S05 — Documents, versions and proposals

**1. Identity**
- **Feature:** team members create and edit Markdown documents with private autosave drafts and a version check; versions are created on Save or after 10 minutes (coalescing); history shows editors and word diffs; editors+ restore a version (confirmed, noted); AI Mentor edits arrive as proposals that a human accepts or rejects; "X is editing" presence.
- **Value:** AI-17 support; SUP-04; plan T6; plan test "a document save creates version N+1".

**2. Traceability:** SRS AI-17, SUP-04; plan T6; P2.6 diff; P2.10 renderer/version check; P2.3 presence.

**3. Scope**
- **Included:** `lab-document.service.ts`: `create({ title, kind, content })` (version 1); `saveDraft(docId, userId, content, baseVersionNo)` (private, upsert, every 30 s from the client); `save(docId, { content, baseVersionNo, changeNote? })` → stale base → 409 `EDIT_CONFLICT` (text kept client-side); creates version N+1 if explicit Save **or** the editor's last version is older than 10 minutes, else updates that editor's latest version (coalescing — only when it is still the current version, otherwise a new version — A-8); deletes the editor's draft; `restore(docId, versionNo)` (editor+; creates a new version with `restored_from_version` and change note "Restored version N"); `history(docId, cursor)`; `diff(docId, a, b)` (P2.6 word diff, cached by version pair); **proposals**: `createProposal(docId, content, baseVersionNo, requestedBy)` (internal API for P3.12 — not public), `GET …/documents/:id/proposals`, `POST …/proposals/:pid/accept` (member+; if `base_version_no` ≠ current → 409 `PROPOSAL_STALE` with a diff against current; else creates a version with `editor_kind = mentor`, `accepted_by` = user, label "Mentor (accepted by <name>)"), `POST …/reject`; `lab.proposal_ready` to the requesting user; **presence**: socket events `lab:doc:open/close` + heartbeat using P2.3 `PresenceQuery` (per document), `GET …/documents/:id/presence` → editors currently open (names of team members only); content stored as Markdown, HTML stripped on save (P2.10); routes under `/documents`, `/documents/:id/versions`, `/drafts`, `/proposals`.
- **Excluded:** UI (S09); the AI that creates proposals (P3.12).
- **Edge cases:** two editors save at once → second gets 409; restoring the current version → no-op 409; proposal against a deleted document → rejected automatically.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `lab-document.service.ts` (versions, drafts, coalescing, restore) | New | 170 |
| Proposals (internal API + accept/reject) | New | 100 |
| Routes + Zod | New | 100 |
| Presence events | New | 60 |
| Diff caching, HTML strip, notifications | Modified/new | 60 |
| **Total** | | **~490** |

**6. Steps:** version/coalescing tests (fake clock) → service → drafts → restore → proposal tests → proposals → presence → routes.

**7. Testing plan:** explicit save creates N+1; autosave draft invisible to others; coalescing within 10 min updates the same version, after 10 min creates N+1; stale save → 409; restore creates a new version with the note; member can't restore (403); proposal accept creates "Mentor (accepted by …)" version; stale proposal → 409 with diff; reject leaves versions unchanged; presence shows the other editor; HTML stripped; `[SEC-01]`.

**8. Acceptance criteria:** documents keep a trustworthy version history, and AI changes need human acceptance.

**9. Dependencies:** S01, P2.3, P2.6, P2.10. **Unresolved:** A-8.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.2-S06 — Lab privacy and lifecycle

**1. Identity**
- **Feature:** removal from a team unassigns tasks and deletes private drafts immediately; account deletion deletes authored posts, keeps document versions as "Former member", and offers an opt-in review step to delete uploaded Lab files (owners notified); export covers own authored items and own uploaded files; project deletion hides and later purges the Lab; owner/admin deletions are audited.
- **Value:** PRIV-02; plan T8; your lifecycle decisions.

**2. Traceability:** SRS PRIV-01, PRIV-02, SUP-04; plan T8; P1.6 purge; P1.12 adapters.

**3. Scope**
- **Included:** handler on `ProjectMemberRemoved/Left`: unassign their tasks, delete their `lab_document_drafts`, disconnect Lab presence; P1.12 deletion flow review step: `GET /me/deletion/lab-files` (files uploaded by the user across Labs) + option `deleteLabFiles: boolean` (default false) in the deletion request; erasure adapter: delete authored thread posts, null `uploaded_by`/`created_by`/`editor_id` (shown as "Former member"), delete drafts and pending proposals they requested, delete uploaded files if opted in (+ `lab.files_removed_by_deletion` notice to owners/admins), keep everything else; export adapter: own tasks created/assigned, own posts, own document versions (content), own uploaded files (ZIP via P1.12 job), excluding others' files; project deletion: `ProjectDeleted` → `lab_workspaces.hidden_at`; `ProjectPurged` → delete all Lab rows and objects (files incl. trash) unless a P1.12/P1.11 hold exists; owner/admin deletes of tasks/milestones/threads/documents audited (`lab.item_deleted`); docs: data inventory rows; counsel items recorded (PM0.4-S22, S23).
- **Excluded:** UI for the review step beyond a section in the P1.12 deletion page (included here, small).
- **Edge cases:** user is the only owner → P1.7 ownership rules apply before deletion; held content kept until release.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Member removal handler | New | 50 |
| Deletion review endpoint + option + UI section | New/modified | 90 |
| Erasure adapter | New | 100 |
| Export adapter | New | 80 |
| Project hide/purge handlers | New | 50 |
| Audit hooks | Modified | 30 |
| **Total** | | **~400** |

**6. Steps:** handler tests → removal → erasure tests → adapter → review step → export → purge.

**7. Testing plan:** removed member: tasks unassigned, drafts gone, access 404; deletion without opt-in keeps files, with opt-in deletes them and notifies owners; posts deleted; versions show "Former member"; export contains own items and own files only; project purge removes Lab rows and objects; hold prevents purge; deletes audited; DMMF coverage.

**8. Acceptance criteria:** Lab content follows the decided lifecycle and privacy rules.

**9. Dependencies:** S01–S05, P1.6, P1.7, P1.12. **Unresolved:** none.

**10. DoD:** global DoD + criteria; counsel items recorded; actual LOC recorded.

---

### PP3.2-S07 — Web Lab home, board and milestones

**1. Identity**
- **Feature:** a "Lab" nav item listing the user's workspaces; a Lab tab on the project page for team members; a task board (kanban by status) with an accessible list alternative, filters, assignment and due dates; a milestones page.
- **Value:** SUP-04 and UI-01 in the UI; plan T9 (part).

**2. Traceability:** SRS SUP-04, UI-01, ACC-A-01; plan T9; files `LabHomePage`, `LabBoardPage`, `LabMilestonesPage`.

**3. Scope**
- **Included:** nav item (`flag: 'lab'`); `LabHomePage` (`/lab`; cards per workspace with counts and due-soon tasks); project page Lab tab (members only); `LabBoardPage` (`/projects/:id/lab`; three columns with drag-and-drop via dnd-kit incl. keyboard sensor; list view toggle with status select per row — the accessible alternative; filters assignee/milestone/due; task drawer: title, description, assignee picker (team members), due date with `useFormat`, milestone, status; "Created by Mentor" badge for `source = mentor`); `LabMilestonesPage` (list with progress counts, reorder, status; editors+ only actions); empty states; strings.
- **Excluded:** files, threads, documents UI (S08, S09).
- **Edge cases:** mobile: list view default on small screens, with the user's choice remembered per device in browser storage (fails safely) (A-9); task drawer handles 409 on stale edits (reload with the user's changes shown); archived project → read-only; offline: read-only with banner.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `LabHomePage.tsx` + nav + project tab | New/modified | 90 |
| `LabBoardPage.tsx` (kanban + list) | New | 170 |
| `TaskDrawer.tsx` | New | 100 |
| `LabMilestonesPage.tsx` | New | 80 |
| Hooks, strings | New | 40 |
| **Total** | | **~480** |

**6. Steps:** component tests → home → board → drawer → milestones → E2E.

**7. Testing plan:** E2E — create a task, assign it, move it to done (drag and keyboard); milestones managed by an editor, read-only for a member; outsider gets the 404 page; axe passes (list view and keyboard drag).

**8. Acceptance criteria:** teams manage tasks and milestones accessibly on web and mobile.

**9. Dependencies:** S01, S02. **Unresolved:** A-9.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.2-S08 — Web files and threads

**1. Identity**
- **Feature:** a Files page (upload with progress and scan status, quota bar with 80% warning, download, delete to trash, trash view with restore for editors+) and a Threads page (thread list, posts with mentions, edit with "Edited", delete, report menu, scam warnings).
- **Value:** SUP-04 files and threads in the UI; plan T9 (part).

**2. Traceability:** SRS SUP-04, TRS-01; plan T9; files `LabFilesPage`, `LabThreadsPage`.

**3. Scope**
- **Included:** `LabFilesPage` (upload via P2.4 picker components / P3.1 native camera wrapper; chips for checking/blocked; list with type, size, uploader ("Former member" when null); download; delete → trash; trash tab with restore (editors+), "Empty trash" (editors+, confirmation dialog) and permanent delete of single files (owner/admin); usage bar + 80% warning; read-only state for archived projects); `LabThreadsPage` (list, new thread, `ThreadView` (oldest first, unread marker line, "Jump to latest" button) with composer using P1.8 mention picker limited to team members, edit/delete, report dialog (P1.11) for posts and files, `ScamWarning`); report actions also on document versions (menu in S09); strings.
- **Excluded:** documents (S09).
- **Edge cases:** upload paused (P2.4) banner; quota exceeded message.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `LabFilesPage.tsx` (+ trash, usage) | New | 180 |
| `LabThreadsPage.tsx` + `ThreadView` + composer | New | 200 |
| Report integrations, hooks, strings | Modified | 70 |
| **Total** | | **~450** |

**6. Steps:** component tests → files page → threads → reports → E2E.

**7. Testing plan:** E2E — upload a file (scan → ready) and download; delete and restore from trash; thread with a mention notifies the mentioned member; edit shows "Edited"; report a post; axe passes.

**8. Acceptance criteria:** teams share files and discuss in threads as decided.

**9. Dependencies:** S03, S04, P2.4 web, P1.8 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.2-S09 — Web documents

**1. Identity**
- **Feature:** a document page with a Markdown textarea and live sanitized preview, private autosave, Save with change note, conflict handling that keeps the user's text, "X is editing" presence, version history with side-by-side word diff, restore with confirmation, and a proposals panel to accept or reject Mentor suggestions.
- **Value:** AI-17 support and SUP-04 in the UI; plan T9 (part).

**2. Traceability:** SRS AI-17, SUP-04; plan T9; file `LabDocumentPage`.

**3. Scope**
- **Included:** documents list (in Lab nav: title, kind, last edited, pending proposals badge); `LabDocumentPage` (textarea + preview toggle/split, toolbar for basic Markdown; autosave indicator "Draft saved privately"; Save dialog with change note; 409 → banner "Someone saved a newer version" with options "View their changes" (diff) and "Keep editing" (text kept); presence chips; `VersionHistory` (list with editor or "Mentor (accepted by …)", date, note; `DiffView` reusing P2.6 `WordDiffView`; "Restore this version" with confirmation dialog for editors+); `ProposalsPanel` (pending proposals with diff against current, Accept / Reject; stale proposal message); report menu on versions; strings.
- **Excluded:** WYSIWYG; co-editing.
- **Edge cases:** leaving the page with unsaved changes → guard; offline → read-only cached view (P3.1) with drafts disabled.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Documents list | New | 50 |
| `LabDocumentPage.tsx` (editor, autosave, save, conflict) | New | 170 |
| `VersionHistory` + restore | New | 90 |
| `ProposalsPanel` | New | 80 |
| Presence chips, hooks, strings | New | 60 |
| **Total** | | **~450** |

**6. Steps:** component tests → editor → conflict handling → history/restore → proposals → presence → E2E.

**7. Testing plan:** E2E — two members edit: presence shown; second save gets the conflict banner with text kept; history shows versions and diff; editor restores a version (confirmation, note); a test-seeded Mentor proposal is accepted → version labelled "Mentor (accepted by …)"; member can't restore; axe passes.

**8. Acceptance criteria:** documents are editable with safe history, restore and human-approved AI proposals.

**9. Dependencies:** S05, P2.6 web, P2.10 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; Lab usable by pilot teams (plan DoD); actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──┬──▶ S02 ──▶ S07
      ├──▶ S03 ──┐
      ├──▶ S04 ──┼──▶ S08
      ├──▶ S05 ──┼──▶ S09
      └──────────┴──▶ S06 (after S02–S05)
```

**Order:** S01 → S02, S03, S04, S05 in parallel → S06, S07, S08, S09.
**Critical path:** S01 → S05 → S09.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| SUP-04 | S01–S04, S07, S08 | non-member 404; assignee rule; signed URLs; removal |
| AI-17 (support) | S05, S09 | version N+1; proposals accepted by a human |
| AI-19 (support) | S02 | `source`, `agent_action_id` fields; not settable publicly |
| UI-01 | S07 | nav item and Lab tab |
| TRS-01 | S04 | Lab report targets, snapshots |
| PRIV-01/02 | S06 | export/erase, deletion review |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01 |
| T3 | S02 |
| T4 | S03 |
| T5 | S04 |
| T6 | S05 |
| T7 | S02, S04, S05 |
| T8 | S06 |
| T9 | S07, S08, S09 |
| T10 | S01 |

| Plan test | Slice |
|---|---|
| Non-member → 404 on all lab endpoints | S01 (all slices) |
| Assigning a non-member → 422 | S02 |
| File signed URL only for the team | S03 |
| Document save creates version N+1 | S05 |
| Removed member loses access immediately | S01, S06 |
| E2E: task create/assign/done; upload; thread with mention | S07, S08 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `lab.policy`, `requireLabAccess`, `LabQuery` | S01 | P3.11/P3.12 (AI read access with actor checks) |
| Task `source`/`agent_action_id` | S02 | P3.14 approved agent actions |
| Document proposals internal API (accept/reject, "Mentor (accepted by …)") | S05 | P3.12 deliverables, P3.14 drafts |
| Lab report targets and snapshot rules | S04 | P1.11 queue |
| Workspace trash and quota | S03 | — |

**Boundaries / backlog:**
- **P3.12 / P3.14:** the Mentor never writes versions or tasks directly; it creates proposals (documents) or approved actions (tasks) that humans accept.
- **Backlog:** engineering file formats (STL, DXF, STEP) after a security review; real-time co-editing.
- **Counsel list (M0.4):** authority requests for Lab content (PM0.4-S22); team-content retention after account deletion and Lab contribution/IP ownership (PM0.4-S23).

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~420 | Yes |
| S02 | ~450 | Yes |
| S03 | ~450 | Yes |
| S04 | ~480 | Yes |
| S05 | ~490 | Yes |
| S06 | ~400 | Yes |
| S07 | ~480 | Yes |
| S08 | ~450 | Yes |
| S09 | ~450 | Yes |
| **Total** | **~4,070** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: documents with version check, private autosave drafts, checkpoint/coalescing, history + diff, confirmed restore with note, AI edits as proposals accepted by a human, presence.
- D-b: files with P2.4 rules, 2 GB quota with 80% warning, 30-day trash, purge with workspace, export limited to own uploads, engineering formats backlog, SVG disallowed.
- D-c: threads with edit-any-time "Edited" (P1.8 rule), reports on posts, document versions and files with snapshot rules, no staff browsing, authority requests via legal process.
- D-d: lifecycle — content stays with the team, drafts deleted on leave, account deletion review step for files (default keep), owners notified, "Former member", project purge, counsel items.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-049 to D-052. **M0.4:** PM0.4-S22, PM0.4-S23.

**Assumptions (please confirm or correct):**
- **A-1 (confirmed, extended):** access checked on every request; on removal the member's sockets leave the Lab rooms immediately; no new file URLs are issued (existing 10-minute URLs expire).
- **A-2 (confirmed, extended):** archived Labs are read-only — downloads allowed, uploads and edits not; trash purge continues on schedule.
- **A-3 (confirmed for ordering only):** reordering is last-write-wins; content edits of tasks and milestones use the version check (409 on stale).
- **A-4 (confirmed):** detector on thread posts only; documents and tasks excluded deliberately (business plans normally mention investment, valuation and payments).
- **A-5 (confirmed, extended):** trash counts toward the quota; "Empty trash" for editors+ with confirmation, audited.
- **A-6 (confirmed):** mentions of non-members are plain text without notification.
- **A-7 (confirmed, extended):** oldest first with a "Jump to latest" button and an unread marker.
- **A-8 (confirmed):** merge only if nobody else saved since; otherwise a new version.
- **A-9 (confirmed, extended):** list view by default on phones; the user's choice remembered per device.

**Founder / counsel actions:** counsel items PM0.4-S22 (authority requests process) and PM0.4-S23 (team-content retention after deletion; Lab contribution/IP ownership and the P1.6 IP notice).

**Risks:**
- **R-1:** storage costs from Lab files; quota and trash purge mitigate.
- **R-2:** document conflicts without co-editing; presence and the version check mitigate.
- **R-3:** private content and moderation tension; snapshot-only access and the legal process for authorities.

**Gaps:** co-editing, file versioning, engineering formats (backlog).

**Unresolved questions:** none. A-1 to A-9 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T10 mapped | Yes (§7) |
| Plan tests mapped | Yes (§7) |
| SUP-04, AI-17/AI-19 support, UI-01 covered | Yes |
| Earlier commitments (P1.6–P1.8, P1.11, P1.12, P2.1, P2.3, P2.4, P2.6, P2.10, P3.1) covered | Yes (§1) |
| Your decisions D-a to D-d reflected | Yes |
| Decision log and M0.4 updated | Yes (D-049 – D-052; PM0.4-S22, S23) |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; AI features, co-editing, engineering formats excluded |
