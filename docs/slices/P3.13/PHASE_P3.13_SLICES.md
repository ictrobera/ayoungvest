# Phase P3.13 — Journey Plan, weekly check-ins, personal dashboard: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "P3.13 — Journey Plan, weekly check-ins, personal dashboard" (tasks T1–T6).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.12/` (planned, **not built**).
**Slice ID format:** `PP3.13-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P3.13 scope summary

**Objective (from the plan, refined by your decisions):** each user gets a private Journey Plan per project (or project-less) with weekly goals and Mentor-proposed items they accept, edit or reject, optionally shared to the team's Lab with approval; gentle, user-controlled check-ins that review planned vs done; and a personal dashboard with eight independently loading sections.

**Requirements covered:**

| ID | SRS text (short) | Covered by |
|---|---|---|
| AI-10 | Journey Plan with stage, goals, milestones; user edits/reorders/rejects | S01, S02, S05 |
| AI-21 | Check-ins on a chosen cadence reviewing progress | S03, S05 |
| AI-13 | Personal dashboard (Mentor panel, recommendations, deadlines, people, projects/challenges, saved, applications, news) | S04, S06 |
| AI-14 / AI-19 | Approval before items visible to others | S02 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P3.2 | Lab tasks/milestones with `source = mentor`; shared items become team content | S02 |
| P3.4 | Tracker for "My applications"; current news | S04 |
| P3.10 | Consent/limited mode; quota (care exempt) | S01, S03, S04 |
| P3.11 | `recommend_opportunities`, people retrieval rules, retrieval of projects/challenges | S04 |
| P3.12 | Stage triage, briefs (project-less), onboarding, care state, memory | S01, S03 |
| P2.2 / P2.7 | Notification channels, quiet hours | S03 |
| P2.12 | Meaningful-activity metric | S03 |
| P1.10 | Saved listings, deadlines | S04 |

**Your decisions for this phase (2026-10-19):**

- **Plan and Lab:** weekly goals and Mentor-proposed items live in the user's **private** Journey Plan by default; per item **"Add to Lab"**; creating Lab items visible to others needs explicit approval (P3.14 policy) and they carry "Created with AI Mentor"; users with a project-less brief have only the private plan; status changes of shared Lab items sync back. **A shared item becomes team content and follows Lab rules** (stays if the user leaves, P3.2); the private plan keeps only a link; **removing the link never deletes the Lab item**; **Mentor proposals never assign Lab tasks to other members without that person's own acceptance**.
- **Check-ins:** cadence weekly (default), biweekly, monthly or off, plus day and time — **chosen during onboarding** (weekly suggested, "off" easy to pick); quiet hours respected; in-app notification plus email/push per P2.2 settings, but **email and push only say "Your weekly check-in is ready"** (no plan details); after 2 skipped check-ins in a row the Mentor asks once whether to change cadence or pause, then stops reminding; no streaks, scores or guilt language; shows planned vs done counts and recognizes completed work; plan changes proposed per item (accept/edit/reject); **after a care-path conversation, check-ins pause until the user resumes them**; check-ins use the interface language; **counted as meaningful activity only when the user responds**.
- **Dashboard:** a separate "Dashboard" nav entry (Home stays the feed); setting **"Start on: Home feed / Dashboard"** (default Home); on mobile in the main navigation if there's room, otherwise under "More"; eight independent sections; personalized sections only with personalization consent (limited mode shows non-personalized versions); all P3.11 rules apply; users can hide and reorder sections (remembered); each section loads independently with UI-03 states and 5-minute caching; **sections below the first screen load only when scrolled into view**; **empty sections show one helpful action** instead of a blank box.
- **Proposals and history:** a rejected goal/task is deleted and its fingerprint stored so it isn't re-proposed in the same week, and only later if the situation changed (with "You skipped this before"); rejecting offers **"Don't suggest this again"** (permanent, removable in Mentor settings); plan changes versioned (who, when) and viewable as history; history and plans exported and erased with the account; **fingerprints deleted when personalization consent is withdrawn**; **when a user leaves a project, ask whether to keep their personal plan items (moved to the project-less plan) or delete them**; shared Lab items follow Lab rules; when a project is deleted (30-day restore window, P1.6), its private plans are hidden and restored with it, each affected user is notified once with an offer to move their personal items to the project-less plan, and plans are purged only with the project (A-1).

**Out of scope:** agent execution of plan steps (P3.14); deliverables (P3.15); evaluation (P3.16).

**Phase dependants:** P3.14 (approval and execution of "Add to Lab" and plan updates), P3.16 (completion rate and stage progress metrics).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Plan model and service → proposals and Lab sharing → check-ins → dashboard API → two web slices. TDD with fake clock (cadences, skips, same-week rule), Lab integration tests acting as the user, section independence tests.

**LOC methodology:** unchanged. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP3.13-S01 | Journey Plan model and service | P3.12, P3.10 | ~470 | Migration; private plans per project/project-less; weekly goals and items; stage; Lab links; versioned history; rejection fingerprints and "don't suggest" list; privacy adapters. |
| PP3.13-S02 | Plan proposals and Lab sharing | S01, P3.2 | ~460 | `propose_plan_update` structured output, per-item accept/edit/reject, "Add to Lab" through approval, assignment acceptance, link semantics, status sync, leave-project prompt. |
| PP3.13-S03 | Check-ins | S01, P2.2, P3.12 | ~450 | Settings (incl. onboarding step), due job with quiet hours, private notification text, skip handling, care pause, seeded check-in turn with planned vs done, meaningful-activity on response. |
| PP3.13-S04 | Dashboard API | P3.11, P3.4, P1.10 | ~450 | Eight independent section endpoints, consent-aware, P3.11 rules, 5-min cache, section preferences, start-on setting, empty-state hints. |
| PP3.13-S05 | Web Journey Plan and check-ins | S01–S03 | ~480 | `JourneyPlanPage`, `PlanDiff`, `WeeklyGoals`, `StageIndicator`, `CheckinPage`, history, "Add to Lab", reject options, settings. |
| PP3.13-S06 | Web dashboard | S04 | ~420 | `DashboardPage` with lazy sections, hide/reorder, empty-state actions, start-on setting, nav placement. |

---

## 4. Shared definitions

**Data model (`p3_13_journey`):**
- `journey_plans`: `id`, `user_id`, `project_id?` (null = project-less), `current_stage`, `week_start`, `updated_at`; UNIQUE (`user_id`, `project_id`).
- `journey_plan_items`: `id`, `plan_id`, `kind` `{ weekly_goal, task, milestone }`, `text`, `status` `{ open, done, dropped }`, `position`, `due_date?`, `source` `{ user, mentor }`, `lab_item_type?` `{ task, milestone }`, `lab_item_id?` (link only), `week_start?`, timestamps.
- `journey_plan_versions`: `id`, `plan_id`, `changed_by` `{ user, mentor_accepted }`, `actor_user_id`, `diff` Json, `created_at`.
- `journey_rejections`: `id`, `user_id`, `project_id?`, `fingerprint`, `rejected_at`, `never_suggest` bool.
- `mentor_checkins`: `id`, `user_id`, `project_id?`, `cadence` `{ weekly, biweekly, monthly, off }`, `day_of_week?`, `time_local?`, `next_due_at?`, `last_completed_at?`, `consecutive_skips`, `paused_reason?` `{ care, user, skips }`.
- `user_preferences.settings.dashboard = { startOn: 'home' | 'dashboard', sections: [{ key, hidden, position }] }`.

**Fingerprint:** normalized text + kind + project (hash) for rejected proposals.

---

## 5. Detailed slice specifications

### PP3.13-S01 — Journey Plan model and service

**1. Identity**
- **Feature:** a private Journey Plan per project or project-less brief holds the current stage, weekly goals and plan items (tasks, milestones) with versioned history, links to shared Lab items, rejection fingerprints and a permanent "don't suggest" list; plans are exported and erased.
- **Value:** AI-10; plan T1, T2, T6.

**2. Traceability:** SRS AI-10; plan T1, T2, T6; plan test "the plan is per project".

**3. Scope**
- **Included:** §4 migration + classification; `domain/journey-plan.ts` (week computation in the user's time zone, item rules, fingerprinting); `journey-plan.service.ts`: `get(userId, projectId?)` (creates on first use; **without personalization consent, users can still create and edit their own items by hand, saved as ordinary user content — the Mentor doesn't read or propose changes; stage guidance shown as a non-personalized preview** — A-2; plan records `mentor_access` derived from consent), `editItem`, `reorder`, `markDone`, `reject(itemId, { neverSuggest })` (delete + fingerprint; same-week block; never-suggest list), `history(planId)`, `removeNeverSuggest(id)`; access: owner only (project membership required for project plans); routes `GET /mentor/journey?projectId=`, `PATCH/DELETE /mentor/journey/items/:id`, `PUT /mentor/journey/order`, `GET /mentor/journey/history`, `GET/DELETE /mentor/journey/never-suggest`; consent withdrawal hook → always delete Mentor memory and rejection fingerprints and stop the Mentor reading the plan; ask the user "Keep my Journey Plan as a manual plan, or delete it?" (default keep) for plans and history (A-3); privacy adapters (export plans, items, history; erase all); project soft-deletion (P1.6) → that project's plans are hidden and restored if the project is restored; each affected user is notified once with an option to move their personal plan items to their project-less plan before purge; plans purged only when the project is purged (A-1).
- **Excluded:** proposals and Lab sharing (S02).
- **Edge cases:** current stage from P3.12 triage/brief; user removed from project → handled by S02 leave prompt.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Migration + classification | New | 90 |
| `journey-plan.ts` domain | New | 90 |
| `journey-plan.service.ts` + repository | New | 160 |
| Routes + Zod | New | 80 |
| Privacy + consent + project deletion hooks | New | 50 |
| **Total** | | **~470** |

**6. Steps:** domain tests → service → routes → hooks.

**7. Testing plan:** `[AI-10]` reorder and reject Mentor-proposed items; rejected item deleted and not re-proposed the same week; never-suggest permanent until removed; plan per project; another user → 404; without personalization, manual items can be created and edited but the Mentor neither reads nor proposes; consent withdrawal deletes memory and fingerprints and asks keep/delete for the plan (default keep); project soft-delete hides plans, restore brings them back, purge deletes them, and the one-time move offer works; export/erase.

**8. Acceptance criteria:** the plan is private, per project and fully editable.

**9. Dependencies:** P3.12, P3.10. **Unresolved:** A-2, A-3.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.13-S02 — Plan proposals and Lab sharing

**1. Identity**
- **Feature:** the Mentor proposes plan updates as a structured diff that the user accepts, edits or rejects per item; items can be shared to the team's Lab through the approval policy, becoming team content (link kept in the plan); assignments to other members wait for their acceptance; shared item status syncs back; leaving a project asks whether to keep personal items (moved to project-less) or delete them.
- **Value:** AI-10, AI-14/AI-19; plan T3.

**2. Traceability:** SRS AI-10, AI-14, AI-19; plan T3 (proposal + diff UI per item).

**3. Scope**
- **Included:** `propose_plan_update` structured output (Zod: add/change/remove items with reasons) — filtered against fingerprints and never-suggest list; `POST /mentor/journey/proposals/:id/apply { decisions: [{ itemRef, action: accept|edit|reject, text? }] }` → applies accepted items to the private plan (version `mentor_accepted`), rejected ones fingerprinted; `POST /mentor/journey/items/:id/add-to-lab` → creates a P3.14 pending action (`effect: visible_to_others`) requiring explicit approval (approval stub until P3.14 — the action is shown for confirmation and executed through the Lab public service as the user); created Lab item `source = mentor` "Created with AI Mentor"; plan item stores `lab_item_id`; Mentor-proposed Lab assignment to another member → Lab task created unassigned with an "assignment request" notification to that member, assigned only on their acceptance; `DELETE /mentor/journey/items/:id/lab-link` removes the link only; sync: Lab task status events update linked plan items; `ProjectMemberRemoved/Left` → prompt (notification + in-app dialog): "Keep my personal plan items (move to project-less plan)" / "Delete them"; shared Lab items untouched (P3.2 rules).
- **Excluded:** generic agent runtime (P3.14).
- **Edge cases:** linked Lab item deleted by the team → link cleared, plan item kept as private; proposal applied twice → idempotent by proposal id.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Proposal schema + filter + apply | New | 150 |
| Add-to-Lab via approval + assignment requests | New | 140 |
| Link semantics + status sync | New | 80 |
| Leave-project prompt + move/delete | New | 60 |
| Routes | New | 30 |
| **Total** | | **~460** |

**6. Steps:** proposal tests → apply → add-to-Lab with approval stub → assignment requests → sync → leave prompt.

**7. Testing plan:** per-item accept/edit/reject; rejected item not re-proposed same week; add-to-Lab requires approval and creates "Created with AI Mentor"; assignment to another member waits for acceptance; removing the link keeps the Lab item; Lab status change syncs; leaving offers keep/delete; shared items stay in the Lab.

**8. Acceptance criteria:** nothing reaches the team without approval, and plans stay consistent with the Lab.

**9. Dependencies:** S01, P3.2, P3.14 (approval — stubbed until built). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.13-S03 — Check-ins

**1. Identity**
- **Feature:** users choose a check-in cadence, day and time (also during onboarding); an hourly job creates due check-ins respecting quiet hours, with private notification text for email/push; the check-in turn reviews planned vs done, recognizes completed work and proposes next-week changes; skipped check-ins are handled gently; check-ins pause after care conversations; responses count as meaningful activity.
- **Value:** AI-21; plan T4.

**2. Traceability:** SRS AI-21; plan T4; plan tests (weekly → due after 7 days; off → none; planned vs done text).

**3. Scope**
- **Included:** settings `PUT /mentor/checkins { projectId?, cadence, dayOfWeek, timeLocal }` and the onboarding step (P3.12 S03 adds one question: cadence + day, weekly suggested, "off" visible); `domain/checkin.ts` (next due in the user's time zone; quiet hours from P2.7 config); `jobs/mentor-checkins.ts` (hourly): due and not paused → notification `mentor.checkin_due` (in-app full text; email/push body only "Your weekly check-in is ready") and a pre-seeded check-in conversation (P3.10 conversation with a system note); response → `last_completed_at`, `consecutive_skips = 0`, P2.12 meaningful activity recorded; no response within the period → `consecutive_skips++`; at 2 → one message asking to change cadence or pause, then `paused_reason = skips` (no more reminders until the user acts); care path (P3.12 `care_state = active`) → `paused_reason = care` until the user resumes check-ins; check-in content: planned vs done counts from plan items and linked Lab tasks ("Last week you planned 5 interviews and did 3"), recognition of completed items, blockers question, `propose_plan_update` (S02) — no streaks or scores, no guilt language (prompt rules); interface language; quota counted normally (care exempt).
- **Excluded:** UI (S05).
- **Edge cases:** cadence changed mid-period → recomputed next due; DST-free EAT default; user without projects → project-less check-in.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Check-in domain (due, quiet hours) | New | 70 |
| Settings routes + onboarding step | New/modified | 70 |
| Due job + notifications + seeded conversation | New | 120 |
| Skip handling + care pause | New | 70 |
| Check-in prompt + planned vs done builder | New | 120 |
| **Total** | | **~450** |

**6. Steps:** due tests (fake clock) → domain → settings → job → skips/pause → prompt.

**7. Testing plan:** `[AI-21]` weekly → due after 7 days; off → no notifications; email/push contain no plan details; planned vs done text from Lab task statuses; 2 skips → one ask then silence; care conversation pauses check-ins until resumed; response counts as meaningful activity, notification alone doesn't; quiet hours respected.

**8. Acceptance criteria:** check-ins are helpful, private and never nagging.

**9. Dependencies:** S01, S02, P2.2, P2.7, P2.12, P3.12. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.13-S04 — Dashboard API

**1. Identity**
- **Feature:** eight independent dashboard sections — Mentor panel, Recommended for you, Closing soon, People who can help, Relevant projects and challenges, Saved, My applications, News and policy — each its own endpoint with 5-minute caching, consent-aware personalization, P3.11 rules, empty-state hints, and user preferences for hiding/reordering sections and the start page.
- **Value:** AI-13; plan T5.

**2. Traceability:** SRS AI-13; plan T5; plan tests (all eight sections; no closed opportunity; limited mode works without a profile).

**3. Scope**
- **Included:** `dashboard.query.ts` + `GET /dashboard/sections/:name`: `mentor` (stage, this week's goals, next step — requires personalization; limited → prompt to start the Mentor), `recommended` (`recommend_opportunities` top 5; limited → non-personalized verified-first list), `closing_soon` (saved, deadline ≤ 14 d, open), `people` (P3.11 people retrieval for current need, top 3 with reasons; opted-in only), `projects_challenges` (vector + filters, visible only), `saved` (P1.10), `applications` (P3.4 tracker), `news` (current, ≤ 12 months); each response includes `emptyHint` (action key) when empty; cache per user/section 5 min (invalidated on relevant events, e.g. save/unsave); `GET/PUT /me/dashboard-preferences` (hidden, order, `startOn`); no sponsored boost (shared rules); closed opportunities never included (read-time check).
- **Excluded:** UI (S06).
- **Edge cases:** one section errors → only that section returns an error; others unaffected.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Section resolvers (8) | New | 240 |
| Section route + caching + invalidation | New | 90 |
| Preferences routes | New | 50 |
| Empty-hint mapping, consent handling | New | 70 |
| **Total** | | **~450** |

**6. Steps:** section tests → resolvers → caching → preferences.

**7. Testing plan:** `[AI-13]` all eight sections available; a closed opportunity never appears; limited mode works without a profile; one failing section doesn't affect others; preferences persisted; empty sections return hints; sponsored has no effect.

**8. Acceptance criteria:** the dashboard is fast, resilient and respects consent and grounding rules.

**9. Dependencies:** P3.11, P3.4, P1.10, P3.10, S01. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.13-S05 — Web Journey Plan and check-ins

**1. Identity**
- **Feature:** a Journey Plan page per project (or project-less) with stage indicator, weekly goals, items (edit, reorder, done, reject with "Don't suggest this again"), "Add to Lab" with approval, history; a plan diff for Mentor proposals with per-item accept/edit/reject; a check-in page; check-in and never-suggest settings; the leave-project keep/delete dialog.
- **Value:** AI-10, AI-21 in the UI; plan T3, T4 UI.

**2. Traceability:** plan files `JourneyPlanPage`, `CheckinPage`, `StageIndicator`, `WeeklyGoals`, `PlanDiff`.

**3. Scope**
- **Included:** `JourneyPlanPage` (`/mentor/journey`; project switcher incl. project-less; `StageIndicator` (9 stages, current highlighted); `WeeklyGoals`; items with drag/keyboard reorder, done checkbox, reject menu ("Not now" / "Don't suggest this again"), "Add to Lab" → approval dialog listing what will be visible to the team, linked badge with "Open in Lab" and "Remove link"; history drawer); `PlanDiff` (proposal items with accept/edit/reject per item); `CheckinPage` (planned vs done summary, recognition, blockers, plan diff); Mentor settings: check-in cadence/day/time, paused state with "Resume check-ins", never-suggest list with remove; leave-project dialog (keep → project-less / delete); strings (en/am/om).
- **Excluded:** dashboard (S06).
- **Edge cases:** limited mode → manual plan editing works, a notice explains the Mentor won't read or suggest changes, stage guidance shown as a general preview; consent-withdrawal dialog "Keep my Journey Plan as a manual plan, or delete it?" (default keep); project-deleted notice with "Move my items to my project-less plan".

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `JourneyPlanPage` + `StageIndicator` + `WeeklyGoals` | New | 180 |
| `PlanDiff` | New | 80 |
| `CheckinPage` | New | 90 |
| Settings (check-ins, never-suggest), leave dialog | New | 80 |
| Hooks, strings | New | 50 |
| **Total** | | **~480** |

**6. Steps:** component tests → plan page → diff → check-in → settings → E2E.

**7. Testing plan:** E2E with fake LLM — accept two proposed tasks, reject one with "Don't suggest this again"; add one to Lab with approval → appears in Lab with "Created with AI Mentor"; check-in shows planned vs done; skip twice → one prompt; leave project → keep moves items to project-less plan; axe passes.

**8. Acceptance criteria:** users steer their plan and check-ins fully.

**9. Dependencies:** S01–S03, P3.2 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.13-S06 — Web dashboard

**1. Identity**
- **Feature:** a Dashboard page with eight sections loading independently (lazy below the first screen), hide/reorder controls, helpful empty states, a "Start on" setting, and nav placement (main nav on mobile if room, else "More").
- **Value:** AI-13 in the UI; plan T5 UI.

**2. Traceability:** plan file `DashboardPage`; UI-01, UI-03.

**3. Scope**
- **Included:** `DashboardPage` (`/dashboard`; section components with skeleton/error/empty states per UI-03; `IntersectionObserver` lazy loading below the first screen; empty-state actions (e.g. "Save an opportunity to see it here"); "Customize" mode to hide/reorder sections (keyboard accessible)); setting "Start on: Home feed / Dashboard" (default Home) applied by the router after sign-in; nav entry placement logic (main nav if space per M0.3 nav rules, else More); limited-mode banner inviting personalization; strings.
- **Excluded:** API (S04).
- **Edge cases:** slow connection → first screen only; section error shows retry for that section.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `DashboardPage` + layout + lazy loading | New | 120 |
| Section components (8) | New | 200 |
| Customize mode + preferences | New | 60 |
| Start-on setting + nav placement | Modified | 40 |
| **Total** | | **~420** |

**6. Steps:** component tests → sections → lazy loading → customize → setting → E2E.

**7. Testing plan:** E2E — all sections render with independent states; a section error doesn't block others; hide/reorder persists; start-on Dashboard lands there after sign-in; empty states show actions; limited mode works; axe passes.

**8. Acceptance criteria:** the dashboard is useful, fast on slow networks and customizable.

**9. Dependencies:** S04, M0.3 nav. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S02 ──▶ S03 ──▶ S05
S04 ──────────────────▶ S06
```

**Order:** S01 and S04 in parallel → S02 → S03 → S05; S06 after S04.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| AI-10 | S01, S02, S05 | reorder/reject; same-week rule; per project |
| AI-21 | S03, S05 | weekly due; off; planned vs done |
| AI-13 | S04, S06 | eight sections; no closed opportunities; limited mode |
| AI-14/AI-19 | S02 | add-to-Lab approval |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01, S02 |
| T3 | S02, S05 |
| T4 | S03, S05 |
| T5 | S04, S06 |
| T6 | S01 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Journey Plan service + fingerprints | S01 | P3.14 tools, P3.16 metrics |
| `propose_plan_update` schema + per-item apply | S02 | P3.14 agent plans |
| Add-to-Lab pending action (approval) | S02 | P3.14 approval runtime |
| Check-in scheduling | S03 | P3.16 completion-rate metric |
| Dashboard section endpoints | S04 | Future sections |

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~470 | Yes |
| S02 | ~460 | Yes |
| S03 | ~450 | Yes |
| S04 | ~450 | Yes |
| S05 | ~480 | Yes |
| S06 | ~420 | Yes |
| **Total** | **~2,730** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: private plan with optional, approved sharing to the Lab; shared items become team content; link-only removal; no assignment without the assignee's acceptance.
- D-b: gentle check-ins chosen at onboarding, private email/push text, skip handling, care pause, interface language, meaningful activity only on response.
- D-c: separate Dashboard with "Start on" setting, mobile placement, lazy sections, helpful empty states, consent-aware sections and P3.11 rules.
- D-d: rejection fingerprints, "Don't suggest this again", versioned history, consent-withdrawal cleanup, keep/delete prompt on leaving a project.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-090 to D-093.

**Assumptions (please confirm or correct):**
- **A-1 (corrected):** project deletion hides private plans during the 30-day restore window and restores them with the project; affected users are notified once with an offer to move personal items to their project-less plan; purge only with the project. Leaving a project asks keep or delete.
- **A-2 (corrected):** without personalization, users can still create and edit their own plan items by hand (ordinary user content); the Mentor doesn't read or propose changes; stage guidance is a non-personalized preview.
- **A-3 (corrected):** withdrawing personalization always deletes Mentor memory and rejection records and stops the Mentor reading the plan; the user is asked "Keep my Journey Plan as a manual plan, or delete it?" (default keep); check-in settings kept but paused.

**Risks:**
- **R-1:** plan/Lab divergence; links and status sync mitigate.
- **R-2:** notification fatigue; gentle cadence and skip handling.

**Gaps:** agent execution (P3.14).

**Unresolved questions:** none. A-1 to A-3 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T6 mapped | Yes (§7) |
| Plan tests mapped | Yes (S01, S03, S04) |
| AI-10, AI-21, AI-13 covered | Yes |
| Earlier commitments covered | Yes (§1) |
| Your decisions D-a to D-d reflected | Yes |
| Decision log updated | Yes (D-090 – D-093) |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes |
