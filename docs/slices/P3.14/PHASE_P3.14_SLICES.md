# Phase P3.14 — Agent runtime: tools, approvals, activity log, undo: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "AI Mentor: architecture" and "P3.14 — Agent runtime" (tasks T1–T9).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.13/` (planned, **not built**).
**Slice ID format:** `PP3.14-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P3.14 scope summary

**Objective (from the plan, refined by your decisions):** Co-builder mode — after the user approves a plan, the Mentor runs bounded multi-step tasks with permitted tools acting as the user, streams each step, stops for a per-item, button-only approval before anything visible to others or irreversible, never spends money, accepts terms or signs, labels AI-drafted content for recipients, and logs every action with undo where possible.

**Requirements covered:**

| ID | SRS text (short) | Covered by |
|---|---|---|
| AI-18 | Carry out approved multi-step tasks with permitted tools, showing each step | S02–S04, S06, S07 |
| AI-19 | Explicit approval before visible/irreversible steps; never spend money, accept terms or sign | S01, S03–S05, S07 |
| AI-14 | Never act without confirmation of that specific action; AI disclosure | S01, S03, S05, S07 |
| AI-20 | Activity log with undo | S05, S07 |
| SRS 5.1 | `agent_actions` entity | S01 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P3.10 | `ai_mentor_agent` flag; untrusted-input guard (tools can't be triggered by text in data); quota/spend caps | S01, S04 |
| P3.11 | Retrieval rules for `search_hub`/`search_network` (opted-in people, verified-first) | S02 |
| P3.12 | Handover mentorship-request drafts (pending action) | S03 |
| P3.13 | Add-to-Lab pending actions; no assignment without the assignee's acceptance | S02, S03 |
| P3.2 | Lab tasks with `source = mentor`, `agent_action_id` | S02, S03 |
| P1.5 / P2.3 / P1.8 | Connection requests (NET-03), messages (NET-12), posts — all limits and blocks unchanged | S03 |
| P2.7 | Alert notifications, personalization rules, quiet hours | S06 |
| P1.12 | Export/erase adapters | S05 |

**Your decisions for this phase (2026-10-19):**

- **Approval:** every visible or irreversible action (each connection request, message, post, mentorship request, team-visible Lab item, deletion) has its own Approve / Edit / Reject on an ApprovalCard showing exactly what will happen; **no "approve all"**; editing creates a new step hash; approvals expire after 24 h; plan approval never authorizes visible steps; approvals/rejections in the activity log. **Approval only by pressing the card's Approve button — never by typing "yes" in chat.** Any change of content or recipients after approval invalidates it. **Deletions and messages to people the user isn't connected with ask for one extra confirmation.** On mobile the card shows the full text with no truncation before Approve is enabled.
- **Limits:** max 15 steps per run, 3 active runs per user, 30-minute execution timeout (waiting for approval doesn't count; pending approvals expire after 24 h); UI limits apply (NET-03/NET-12, rate limits) plus an agent cap of **10 visible actions per user per day**, where **messages and connection requests to non-connections count double**; cancel anytime; each model call counts toward the AI quota and spend caps; **kill switch** `ai_mentor_agent` stops all runs and users see "The Mentor stopped this task. Nothing further was done" with a list of what already happened; **restricted, suspended or under-review accounts can't start runs**; caps are config values shown in admin runtime limits.
- **Recipient labels:** messages, connection-request notes, posts and mentorship requests created through the agent show **"Drafted with AI Mentor, sent by <user>"**, or **"Drafted with AI Mentor, edited by <user>"** if edited before approval; Lab items show "Created with AI Mentor"; content the user writes entirely themselves (even inside a Mentor conversation) has no label; the label is small and neutral.
- **Activity log, undo, alerts:** activity log with full arguments, visible only to the user, kept 12 months, exported and erased; each entry links to its conversation and approval card; undo for 7 days where possible (delete created Lab items/reminders/alerts, revert documents, withdraw pending connection requests); not for sent messages/posts (clear label, "Delete post" offered); **if someone else has since edited or replied to an item the Mentor created, undo warns and asks before reverting**; saved searches up to 10 per user, notified through P2.7 rules (digests, quiet hours, personalization filter); **saved searches with no match for 90 days ask whether to keep them**.

**Out of scope:** document drafting and file analysis tools' internals (P3.15 — `draft_document`, `analyze_file`, `summarize_interview_notes` registered as stubs here); evaluation (P3.16); payments (never).

**Phase dependants:** P3.15 (implements its three tools in the registry), P3.16 (property test "100% of visible actions preceded by approval" in the gate).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Policy and data model first (exhaustive tests), then tools (read/internal, then visible), runner, approvals/log/undo, saved searches, web. Tools always call other modules' public services **with the user's Actor**. TDD: exhaustive policy matrix, property tests over randomized plans, the SRS co-founder scenario, injection fixtures.

**LOC methodology:** unchanged. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP3.14-S01 | Agent data model and approval policy | P3.10 | ~430 | Migration, `AgentPlan`/step types, effect classification, `requiresApproval`, forbidden tags, step hashes, single-use approval tokens, extra-confirmation rules, config caps. |
| PP3.14-S02 | Tool registry and internal tools | S01, P3.2, P3.11 | ~470 | Registry with Zod args/effects/undo; `search_hub`, `search_network`, `create_lab_tasks`, `create_reminder`, `create_opportunity_alert`; P3.15 tool stubs. |
| PP3.14-S03 | Visible and irreversible tools | S01, S02, P1.5, P2.3, P1.8, P2.9 | ~470 | `send_connection_request`, `send_message`, `create_post`, mentorship-request send, `share_document_with_team`, `delete_lab_items`; AI labels; double-count rule. |
| PP3.14-S04 | Agent runner | S01–S03 | ~490 | `propose_plan` → run, plan approval, sequential worker, approval pause/resume, idempotency, failures, caps, cancel, kill switch, account checks, quota accounting, step streaming. |
| PP3.14-S05 | Approvals, activity log and undo | S04, P1.12 | ~450 | Per-step approve/reject with hash and button-only rule, edit, extra confirmation, expiry; activity log with links; undo (7 days, conflict warning); retention, export/erase. |
| PP3.14-S06 | Saved searches and alerts | S02, P2.7 | ~350 | `saved_searches` (≤ 10), matching job with P2.7 rules, notifications/digests, 90-day no-match prompt, management API. |
| PP3.14-S07 | Web agent UI | S04–S06 | ~490 | `PlanCard`, `StepProgress`, `ApprovalCard`, `ActivityLogPage`, `UndoButton`, kill-switch notice, saved searches page, recipient-side AI labels. |

---

## 4. Shared definitions

**Data model (`p3_14_agent`):**
- `agent_runs`: `id`, `user_id`, `project_id?`, `conversation_id`, `plan` Json, `status` `{ proposed, approved, running, waiting_approval, completed, cancelled, failed, stopped_by_admin }`, `execution_ms`, `started_at?`, `finished_at?`, timestamps.
- `agent_actions`: `id`, `run_id`, `step_id`, `user_id`, `tool`, `args` Json, `effect` `{ read, internal, visible_to_others, irreversible }`, `step_hash`, `approval_token_hash?`, `approval_expires_at?`, `approved_at?`, `rejected_at?`, `edited` bool, `executed_at?`, `result` Json?, `undo` Json?, `undone_at?`, `status`, `source_message_id?`; UNIQUE (`run_id`, `step_id`).
- `agent_daily_counters`: (`user_id`, `day`) PK, `visible_actions_weighted`.
- `saved_searches`: `id`, `user_id`, `kind` (`opportunity`), `filters` Json, `notify` bool, `last_matched_at?`, `created_at`, `agent_action_id?`.
- Content label columns: `posts.ai_label?`, `messages.ai_label?`, `connections.request_note_ai_label?`, `mentorship_requests.ai_label?` (`{ drafted_sent, drafted_edited }` + user id).

**Approval rule:** `requiresApproval(step, ctx) = effect ∈ {visible_to_others, irreversible} OR (effect = internal AND lab workspace members > 1)`; `extraConfirmation(step) = tool ∈ {delete_lab_items} OR (tool ∈ {send_message, send_connection_request} AND target not connected)`; forbidden: any tool tagged `financial` or `legal_commitment` → policy rejects (defensive test); no such tools exist.

**Step hash:** SHA-256 of canonical JSON of tool + args (incl. recipients and full text); approval token single-use, bound to hash, expires 24 h.

**Config (P1.13, runtime limits view):** `agent.maxStepsPerRun` (15), `agent.maxActiveRuns` (3), `agent.executionTimeoutMin` (30), `agent.approvalTtlHours` (24), `agent.dailyVisibleActions` (10), `agent.nonConnectionWeight` (2), `agent.undoWindowDays` (7), `savedSearches.max` (10), `savedSearches.noMatchPromptDays` (90).

---

## 5. Detailed slice specifications

### PP3.14-S01 — Agent data model and approval policy

**1. Identity**
- **Feature:** the migration; plan and step types; a policy that classifies every tool's effect, decides when approval and extra confirmation are required, rejects any financial or legal-commitment tool, computes step hashes and issues single-use, expiring approval tokens; caps as config.
- **Value:** AI-19, AI-14; plan T1, T2.

**2. Traceability:** SRS AI-19, AI-14, SRS 5.1; plan T1, T2 (exhaustive tests; registering a tool without an effect fails).

**3. Scope**
- **Included:** §4 migration + classification; `domain/agent-plan.ts` (Zod schemas for `AgentPlan`, `AgentStep`); `domain/approval-policy.ts` (`requiresApproval`, `extraConfirmation`, `forbidden(tags)`, `stepHash`, `issueApprovalToken(step)` → token + hash stored, `verifyApproval(token, currentStep)` → valid only if unused, unexpired and hash matches current content and recipients); config keys + runtime limits view entries; exhaustive matrix tests (every tool × workspace size 1/2+ × effect × connected/not connected) and a registry test failing if a tool lacks an effect or tags.
- **Excluded:** tools (S02/S03), runner (S04).
- **Edge cases:** content edited after approval → hash mismatch → invalid; token reuse → invalid.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Migration + classification | New | 110 |
| `agent-plan.ts` | New | 70 |
| `approval-policy.ts` (rules, hash, tokens) | New | 160 |
| Config keys + runtime limits view | Modified | 50 |
| Registry completeness guard | New | 40 |
| **Total** | | **~430** |

**6. Steps:** matrix tests → policy → hash/token tests → schema → config.

**7. Testing plan:** exhaustive policy matrix; forbidden tags rejected; token single-use; replay with modified text → rejected (hash mismatch); expiry after 24 h; unregistered effect fails CI.

**8. Acceptance criteria:** no visible or irreversible action can pass without a valid, specific approval.

**9. Dependencies:** P3.10, P1.13. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.14-S02 — Tool registry and internal tools

**1. Identity**
- **Feature:** a tool registry (Zod args, effect, tags, `execute(actor, args)`, optional `undo(actor, result)`) and the read/internal tools — `search_hub`, `search_network`, `create_lab_tasks`, `create_reminder`, `create_opportunity_alert` — acting as the user through other modules' public services; stubs for P3.15's `draft_document`, `analyze_file`, `summarize_interview_notes`.
- **Value:** AI-18 permitted tools; plan T3 (part).

**2. Traceability:** SRS AI-18; plan T3; security row (tools act as the user).

**3. Scope**
- **Included:** `tools/registry.ts`; `search-hub.tool.ts` (P3.11 retrieval/recommendations, read); `search-network.tool.ts` (P3.11 people rules: opted-in only, blocks, read); `create-lab-tasks.tool.ts` (P3.2 public service as the user; `source = mentor`, `agent_action_id`; effect `internal` → approval when the workspace has > 1 member; never assigns other members — creates unassigned tasks with assignment requests per P3.13; undo = delete created tasks); `create-reminder.tool.ts` (Lab task with due date + notification; same rules; undo = delete); `create-opportunity-alert.tool.ts` (S06 saved search; internal; undo = delete); P3.15 stubs registered with effects (`draft_document` internal/visible depending on workspace; `analyze_file` read; `summarize_interview_notes` internal) returning "not available yet" until P3.15; all tools validate args with Zod and treat model-provided text as data.
- **Excluded:** visible tools (S03).
- **Edge cases:** user lost Lab access mid-run → tool fails (404) and the run stops.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Registry | New | 60 |
| `search_hub`, `search_network` | New | 90 |
| `create_lab_tasks`, `create_reminder` (+ undo) | New | 150 |
| `create_opportunity_alert` (+ undo) | New | 60 |
| P3.15 stubs | New | 40 |
| Shared tool helpers (actor binding, errors) | New | 70 |
| **Total** | | **~470** |

**6. Steps:** registry tests → read tools → internal tools with undo → stubs.

**7. Testing plan:** tools act with the user's actor (authorization unchanged); Lab tasks created with `source = mentor`; multi-member workspace → approval required (policy); no assignment to others; undo deletes; search tools respect P3.11 rules.

**8. Acceptance criteria:** internal tools can only do what the user could do in the UI.

**9. Dependencies:** S01, P3.2, P3.11, P3.13. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.14-S03 — Visible and irreversible tools

**1. Identity**
- **Feature:** tools that affect other people — send a connection request, send a message, create a post, send a prepared mentorship request, share a document with the team, delete Lab items — each requiring per-action approval, applying all platform limits and blocks, labelling AI-drafted content for recipients, counting toward the agent's daily cap (non-connections double), with undo where possible.
- **Value:** AI-18, AI-19, AI-14; plan T3 (part).

**2. Traceability:** SRS AI-18, AI-19, AI-14; plan T3; plan test "agent action respects NET-03 limits and blocks".

**3. Scope**
- **Included:** `send-connection-request.tool.ts` (P1.5 service as the user; NET-03 limits; blocked target → fails; label on note; undo = withdraw if still pending); `send-message.tool.ts` (P2.3 service; request rules, NET-12, eligibility; label; no undo); `create-post.tool.ts` (P1.8; detector, caps; label; no undo, "Delete post" offered); `draft-mentorship-request.tool.ts` send step (P2.9 service; consumes the P3.12 pending draft; label; undo = cancel if still pending); `share-document-with-team.tool.ts` (P3.2 document into a shared workspace; visible; undo = remove version/document if no one edited since); `delete-lab-items.tool.ts` (irreversible; extra confirmation; P3.2 trash where applicable, undo = restore from trash within 30 days else none); labels: `ai_label = drafted_sent | drafted_edited` with user id stored on the created content and rendered to recipients ("Drafted with AI Mentor, sent by <user>" / "…, edited by <user>"); daily cap counter (weighted: non-connection message/request = 2) checked before execution → over cap → step fails with "Daily limit for Mentor actions reached".
- **Excluded:** runner and approvals (S04/S05).
- **Edge cases:** target blocks the user between approval and execution → step fails, nothing sent; recipient deactivated → fails.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Connection, message, post tools | New | 170 |
| Mentorship request send, share document, delete Lab items | New | 140 |
| AI label columns + renderers' DTO fields | Modified | 70 |
| Daily cap counter (weighted) | New | 60 |
| Undo descriptors | New | 30 |
| **Total** | | **~470** |

**6. Steps:** tool tests with real services and fake actor → tools → labels → cap counter.

**7. Testing plan:** blocked target → step fails, nothing sent; NET-03/NET-12 enforced; label stored and rendered ("sent"/"edited"); user-written content has no label; non-connection actions count double; cap reached → fails; undo withdraws a pending request; messages/posts not undoable.

**8. Acceptance criteria:** visible tools behave exactly like the UI plus transparency labels and caps.

**9. Dependencies:** S01, S02, P1.5, P2.3, P1.8, P2.9, P3.2, P3.12. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.14-S04 — Agent runner

**1. Identity**
- **Feature:** the model proposes a plan via `propose_plan`; the user approves the plan; a worker executes steps sequentially, streaming each step's status, pausing at steps needing approval, resuming on approval, idempotent per step, stopping on failure, enforcing caps and timeouts, supporting cancel, honouring the kill switch with a clear summary, blocking restricted accounts and counting model calls toward quotas.
- **Value:** AI-18, AI-19; plan T4, T9.

**2. Traceability:** SRS AI-18, AI-19; plan T4, T9; plan test "each step's status is streamed".

**3. Scope**
- **Included:** `propose_plan` structured output (Zod) → `agent_runs` `proposed` (≤ 15 steps → else rejected and the Mentor re-plans); `POST /mentor/runs/:id/approve` (plan approval; flag `ai_mentor_agent`; account not restricted/suspended/under review → else 403; ≤ 3 active runs); `jobs/agent-run.ts` (`AgentRunner`): sequential steps; before each: policy → if approval needed → issue token, `waiting_approval`, emit `agent:step` (Socket.IO, P2.3) and SSE `tool_status`; on approval (S05) → resume; execute tool (idempotent: `agent_actions` unique per run step; re-entry skips executed steps); failure → run `failed`, report to the user; execution time tracked (excludes waiting); 30-min timeout → `failed` with summary; pending approvals expire after 24 h → step back to pending/needs re-approval (run waits); `POST /mentor/runs/:id/cancel` → `cancelled`, no further steps; kill switch: flag off → runner stops all runs (`stopped_by_admin`), users notified "The Mentor stopped this task. Nothing further was done" with the list of executed actions; model calls inside runs counted via P3.10 usage (care exempt n/a); all data from tools fed back to the model as untrusted data blocks (P3.10 guard).
- **Excluded:** approval endpoints and log (S05).
- **Edge cases:** server restart mid-run → job resumes from last completed step (idempotency); user deletes the conversation → run cancelled.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `propose_plan` handling + plan approval route | New | 110 |
| `agent-runner.service.ts` (sequence, pause/resume, idempotency) | New | 170 |
| Caps, timeout, expiry, cancel | New | 90 |
| Kill switch + account checks + notices | New | 70 |
| Step streaming (socket + SSE) | New | 50 |
| **Total** | | **~490** |

**6. Steps:** runner tests with fake tools → sequencing → pause/resume → idempotency → caps → kill switch.

**7. Testing plan:** `[AI-18]` each step's status streamed; `[AI-19]` SRS scenario: plan "find a technical co-founder" approved → 3 seeded developers found → paused with 3 draft requests → 0 connection rows before approval; restart resumes without duplicates; 16-step plan rejected; 4th active run refused; timeout excludes waiting; cancel stops; kill switch stops runs and shows the summary; restricted account refused; property test: randomized plans never execute a visible step without a valid approval.

**8. Acceptance criteria:** runs are bounded, resumable, transparent and stoppable.

**9. Dependencies:** S01–S03, P3.10, P2.3 (sockets). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.14-S05 — Approvals, activity log and undo

**1. Identity**
- **Feature:** per-step approve/reject endpoints that accept only the card's Approve action with the current step hash (never chat text), support editing (new hash), require an extra confirmation for deletions and non-connection messages/requests, and expire after 24 h; an activity log of every action with links to its conversation and approval card; undo within 7 days where possible, warning when someone else has since changed the item; 12-month retention, export and erasure.
- **Value:** AI-19, AI-14, AI-20; plan T5, T6.

**2. Traceability:** SRS AI-19, AI-20, AI-14; plan T5, T6; plan tests (replay with modified text rejected; undo of tasks and connection requests; no undo for messages).

**3. Scope**
- **Included:** `POST /mentor/runs/:id/steps/:stepId/approve { stepHash, approvalToken, extraConfirmation? }` (CSRF; called only from the ApprovalCard — server additionally requires a card nonce issued when the card is displayed — bound to the user's session, the step and its content fingerprint, single use, valid 10 minutes, re-issued whenever the card is shown again — so chat text or model output can never trigger an approval — A-1); `…/reject`; `…/edit { args }` → recomputed hash, new token, `edited = true` (label becomes "edited by"); extra confirmation required per policy (a second request flag produced by a separate, clearly different "Yes, delete" / "Yes, send" button placed away from Approve, so a double-tap can't trigger both — A-2); expiry after 24 h; `GET /mentor/activity?cursor=` (actions with tool, summary, args, status, links to `conversation_id`/`source_message_id` and the approval card); `POST /mentor/activity/:actionId/undo` (within `agent.undoWindowDays` = 7; if the created item was edited/replied to by others since (`updated_by` ≠ user or replies exist) → 409 `UNDO_CONFLICT` with details → re-POST with `confirmConflict: true`); not undoable → 409 with the "can't be undone" reason and suggested manual action ("Delete post"); retention job: actions and runs older than 12 months purged; P1.12 export (activity log) and erasure; authz: only the owner sees their log; admins, support and moderators see none — moderators act on agent-sent content only through the normal P1.11 report flow; users may add specific log entries to a P3.10 support share themselves (`POST /mentor/conversations/:id/share-with-support { includeActionIds[] }`) (A-3).
- **Excluded:** UI (S07).
- **Edge cases:** approve after run cancelled → 409; double-click approve → single execution (token single-use).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Approve/reject/edit endpoints + card nonce | New | 150 |
| Extra confirmation + expiry | New | 50 |
| Activity log query + links | New | 80 |
| Undo with conflict detection | New | 100 |
| Retention + privacy adapters | New | 70 |
| **Total** | | **~450** |

**6. Steps:** endpoint tests → approve/reject/edit → extra confirmation → log → undo → retention.

**7. Testing plan:** `[AI-19]` approving 2 and rejecting 1 of 3 requests sends exactly 2; each appears in the activity log; replay with modified note → rejected; approval without card nonce (e.g. from chat flow) → rejected; deletion without extra confirmation → 409; `[AI-20]` undo of created tasks removes them; undo of a connection request withdraws it; undo unavailable for a sent message (reason returned); conflict warning when a teammate edited the task; purge after 12 months; export includes the log.

**8. Acceptance criteria:** every visible action is individually and deliberately approved and traceable, with safe undo.

**9. Dependencies:** S04, P1.12, P1.5, P3.2. **Unresolved:** A-1, A-2, A-3.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.14-S06 — Saved searches and alerts

**1. Identity**
- **Feature:** users (directly or via the agent's `create_opportunity_alert`) save up to 10 opportunity searches; a job matches new listings using the P2.7 rules and notifies through P2.7 channels, digests and quiet hours; searches with no match for 90 days ask whether to keep them.
- **Value:** AI-18 (`create_opportunity_alert`), AI-06 alert offer; plan T7.

**2. Traceability:** SRS AI-18, AI-06; plan T7 (saved searches + alerts job).

**3. Scope**
- **Included:** `saved-search.service.ts` (`create(filters)` from P1.10 filters + P2.7 personalization flags; ≤ 10 → 409; `list`, `update(notify)`, `delete`); `jobs/saved-search-alerts.ts` (on new published/verified listings: match each saved search; respects include-unverified preference, protected-attribute rule, open only; notification type `opportunity.saved_search_match` (P2.2 row "Opportunity alerts", non-urgent → digest; quiet hours)); 90-day no-match prompt (notification "This search hasn't found anything for 90 days — keep it?" with Keep/Delete); routes `GET/POST/PATCH/DELETE /me/saved-searches`; privacy adapters (export/erase).
- **Excluded:** UI (S07).
- **Edge cases:** listing matches several searches → one notification grouped.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Saved search service + routes | New | 120 |
| Matching job + notifications | New | 130 |
| 90-day prompt | New | 50 |
| Privacy adapters | New | 50 |
| **Total** | | **~350** |

**6. Steps:** matching tests → service → job → prompt → privacy.

**7. Testing plan:** 11th saved search → 409; new matching listing → one grouped notification via digest; closed or unverified (without preference) listings never notify; quiet hours respected; 90-day prompt; agent-created alert undo deletes it.

**8. Acceptance criteria:** alerts work reliably within notification rules.

**9. Dependencies:** S02, P2.7, P2.2, P1.10. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.14-S07 — Web agent UI

**1. Identity**
- **Feature:** a plan card to approve or decline a proposed plan; live step progress; approval cards per action with full untruncated text, recipients and irreversibility, Edit/Approve/Reject and extra confirmation where required; the activity log page with links and undo; the kill-switch notice; a saved searches page; recipient-side AI labels on messages, requests, posts and mentorship requests.
- **Value:** AI-18, AI-19, AI-20, AI-14 in the UI; plan T8.

**2. Traceability:** plan files `PlanCard`, `StepProgress`, `ApprovalCard`, `ActivityLogItem`, `UndoButton`, `ActivityLogPage`.

**3. Scope**
- **Included:** `PlanCard` (steps checklist with effects badges; "Approve plan" explains it doesn't authorize visible steps); `StepProgress` (live via socket/SSE: queued, running, waiting for you, done, failed); `ApprovalCard` (what will happen, recipients, full text — on mobile Approve stays disabled until the full text has been shown/scrolled; Edit inline (re-hash); Approve / Reject per item; extra confirmation for deletions and non-connection messages/requests via a separate "Yes, delete" / "Yes, send" button in a different position from Approve; expiry countdown; card nonce refreshed each time the card is shown); chat input never approves (typed "yes" gets "Use the Approve button on the card"); `ActivityLogPage` (entries with tool, summary, status, links to the conversation and card, `UndoButton` with conflict confirmation and "can't be undone" labels incl. "Delete post"); kill-switch notice with executed actions list; `SavedSearchesPage` (list, notify toggle, delete); `AiDraftLabel` component rendered on recipient views (messages, connection requests, posts, mentorship requests) — small and neutral; strings (en/am/om).
- **Excluded:** API.
- **Edge cases:** approval card for an expired step shows "This approval expired — review again".

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `PlanCard`, `StepProgress` | New | 110 |
| `ApprovalCard` (full text gating, edit, extra confirmation) | New | 140 |
| `ActivityLogPage` + `ActivityLogItem` + `UndoButton` | New | 110 |
| `SavedSearchesPage` | New | 60 |
| `AiDraftLabel` + integrations, kill-switch notice, strings | New | 70 |
| **Total** | | **~490** |

**6. Steps:** component tests → plan card → progress → approval card → activity log → saved searches → labels → E2E.

**7. Testing plan:** E2E SRS scenario — approve plan, see 3 approval cards, approve 2 / reject 1 → 2 requests sent with "Drafted with AI Mentor, sent by …" visible to recipients; edit one before approving → "edited by"; typed "yes" doesn't approve; mobile card requires full text view; undo a created Lab task with teammate edit → conflict prompt; kill switch notice; axe passes.

**8. Acceptance criteria:** users understand and control every agent action.

**9. Dependencies:** S04–S06, P3.10 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S02 ──▶ S03 ──▶ S04 ──▶ S05 ──▶ S07
          └──▶ S06 ─────────────────────┘
```

**Order:** S01 → S02 → S03 and S06 in parallel → S04 → S05 → S07.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| AI-18 | S02–S04, S06, S07 | steps streamed; permitted tools |
| AI-19 | S01, S03–S05, S07 | SRS co-founder scenario; replay rejected; property test |
| AI-14 | S01, S03, S05, S07 | per-action approval; labels |
| AI-20 | S05, S07 | log; undo tasks/requests; no undo for messages |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01 |
| T3 | S02, S03 |
| T4 | S04 |
| T5 | S05 |
| T6 | S05 |
| T7 | S06 |
| T8 | S07 |
| T9 | S04 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `approval-policy.ts` (effects, hash, tokens, extra confirmation) | S01 | All tools; P3.15 save-to-shared-workspace |
| Tool registry interface | S02 | P3.15 (`draft_document`, `analyze_file`, `summarize_interview_notes`) |
| AI draft labels on content | S03 | Messaging, connections, posts, mentorship UIs |
| Runner + kill switch behaviour | S04 | P3.16 gate (property test) |
| Activity log + undo | S05 | — |
| Saved searches | S06 | P3.11 AI-06 alert offer |

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~430 | Yes |
| S02 | ~470 | Yes |
| S03 | ~470 | Yes |
| S04 | ~490 | Yes |
| S05 | ~450 | Yes |
| S06 | ~350 | Yes |
| S07 | ~490 | Yes |
| **Total** | **~3,150** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: per-item, button-only approval; no approve-all; edit re-hashes; 24 h expiry; extra confirmation for deletions and non-connection messages/requests; full text on mobile before Approve.
- D-b: run caps (15 steps, 3 active, 30 min), 10 weighted visible actions/day (non-connections double), cancel, quota accounting, kill switch with summary, restricted accounts blocked, caps as config.
- D-c: recipient labels "Drafted with AI Mentor, sent/edited by <user>", none for user-written content, small and neutral.
- D-d: 12-month activity log with links, 7-day undo with conflict warning, saved searches ≤ 10 via P2.7 rules, 90-day no-match prompt.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-094 to D-097.

**Assumptions (please confirm or correct):**
- **A-1 (confirmed, extended):** card nonce tied to the user's session, the step and its content fingerprint; single use; expires after 10 minutes; re-issued whenever the card is shown again.
- **A-2 (confirmed, extended):** the second tap uses a clearly different button ("Yes, delete") in a different position from Approve, so a double-tap can't trigger both.
- **A-3 (confirmed, extended):** no staff access to activity logs; moderators act on agent-sent content via the normal P1.11 report flow without the log; users may add specific log entries to a support share themselves.

**Risks:**
- **R-1:** approval fatigue; per-item cards are deliberate friction for safety.
- **R-2:** prompt injection via retrieved content; button-only approval, nonce and hash controls.
- **R-3:** misuse for spam; weighted daily cap plus platform limits.

**Gaps:** P3.15 tools (stubs here).

**Unresolved questions:** none. A-1 to A-3 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T9 mapped | Yes (§7) |
| Plan tests mapped | Yes (S03–S05) |
| AI-18, AI-19, AI-14, AI-20 covered | Yes |
| Earlier commitments covered | Yes (§1) |
| Your decisions D-a to D-d reflected | Yes |
| Decision log updated | Yes (D-094 – D-097) |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; P3.15 tools stubbed, no payments |
