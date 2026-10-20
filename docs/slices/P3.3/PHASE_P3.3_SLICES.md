# Phase P3.3 — Challenges: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "P3.3 — Challenges" (tasks T1–T8).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/`, `P3.2/` (planned, **not built**).
**Slice ID format:** `PP3.3-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P3.3 scope summary

**Objective (from the plan, refined by your decisions):** verified organizations publish curator-reviewed challenges with a problem statement, eligibility, deadline, a locked judging rubric, rewards and clear organizer terms; eligible members submit one private entry each (contents visible to the organizer only after the deadline unless rolling review is announced); invited judges score entries under conflict, confidentiality and optional blind rules; results reach every entrant at once and only consenting entrants are listed publicly.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| SUP-05 | "When an organization publishes a challenge with problem statement, eligibility, deadline, judging criteria and rewards, let eligible members submit entries and let the organization review and score them." | S01–S07 |
| TRS-01 | Report on challenges and submissions | S05 |
| TRS-09 | Sponsored label on challenges | S02, S06 |
| UI-01 | "Challenges" nav item | S06 |
| ORG-02 | Challenges section on the organization page | S02, S06 |
| LEG-02 | No securities/investment as rewards | S02 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.6 | IP notice approach (information) | S03, S04 |
| P1.10 / P2.7 | Deadline/time-zone rules, close-job pattern, reminders and quiet hours | S02, S05 |
| P1.11 | Report targets (`challenge`, submission), reasons, snapshots | S05 |
| P1.12 | Export/erase adapters | S05 |
| P2.1 | `challenges` flag | all |
| P2.4 | Upload pipeline + ClamAV, scam/investment detector | S02, S03 |
| P2.8 | Verified orgs, partner submission terms, curator conflict-of-interest rule, sponsored contract (`is_sponsored`, end date ≤ 90 days, no ranking boost), org page sections, org posts | S02, S05, S06 |
| P2.11 | Amharic UI; dates with Gregorian brackets for deadlines | S06, S07 |
| P2.12 | Gate template; meaningful actions (challenge submission added) | S03 |

**Your decisions for this phase (2026-10-19):**

- **Judges:** org admins plus judges invited per challenge (existing members who accept). Judges see only that challenge's entries, and only after the deadline (or during rolling review). Conflicts: a judge who submitted or is a member of a submitting project is auto-excluded from that entry; judges also **self-declare other conflicts per entry** (friend, investor, employer…), which excludes them (audited). Before seeing entries, judges accept a **confidentiality notice** (information only, P1.6 approach; counsel reviews the wording). Optional **blind judging** per challenge (names and project hidden until results). Final score = weighted average across judges. Org admins see all scores and comments; entrants see their own feedback only if the org enables it. **The rubric (criteria and weights) locks when the first submission arrives**; later changes need curator re-review and notify entrants; if weights change, entrants may edit or withdraw until the deadline.
- **Access timing:** before the deadline, org admins see only the count and eligibility status; contents become visible **after the deadline**. Optional **"rolling review"** (early review) must be shown on the challenge page and submit screen and **locks once the first submission arrives**. Entrants edit or withdraw until the deadline; after it, entries are **frozen (snapshot kept for judges)**. Org access to submission contents is audited.
- **Publishing:** only verified organizations create challenges; a **curator reviews before publishing** (P2.8 conflict-of-interest rule) for clarity of eligibility, deadline, rewards and terms. Rewards are text only — no payments or prize handling through the platform, and **no investment, equity or securities as rewards** (detector on rewards text). Each challenge includes **organizer terms** (rules, IP/ownership of entries, judging, privacy contact); the org has accepted the partner submission terms (P2.8). **Ownership default:** "You keep ownership of your entry; the organizer may use it only to judge this challenge". If the organizer claims any rights beyond a judging license, a **prominent warning** shows on the challenge page and submit screen. Changes after publishing need curator re-review, and entrants are notified.
- **Inclusive targeting:** organizers may state inclusive targeting (e.g. women-led teams, youth, persons with disabilities, specific regions) as program information; the platform **never filters or ranks users by protected attributes**; the curator rejects discriminatory exclusion (counsel reviews this rule — M0.4). Only structured criteria (country, stage, sector) are checked automatically (403 `NOT_ELIGIBLE` with reasons). For stated targeting, the entrant ticks a **self-attestation that quotes the organizer's exact criteria**; only the tick is stored, never the attribute; the platform never asks for proof. A false attestation can be reported by the organizer (new P1.11 reason **"Eligibility misrepresentation"**), and the org admin can **disqualify** the entry with a reason (audited, entrant notified). Further verification happens directly between organizer and entrant under the organizer's terms.
- **Results and retention:** public-listing consent asked at submission (opt-in, changeable until results); winners can remove themselves from the public list at any time afterwards. When results are announced, **all entrants are notified the same moment** (winner / not selected, neutral wording; no early leaks; quiet hours apply to email and push); the public list shows only consenting entrants (name, project title, placement); the org may publish an announcement post (P2.8). Corrections after announcement: the org admin amends with a reason (audited) and affected entrants are notified. Submissions, files and scores kept **2 years after results** (config; counsel item), then deleted; aggregates kept. Withdrawal before the deadline removes the entry; after the deadline it hides the entry from public results but keeps it for the org's records until retention ends. Erasure after results removes the person from the public list and the org's view of their identity; scores remain only as anonymous numbers in aggregates.

**Out of scope:** prize payments, paid challenge listings (P3.7/ORG-04 after legal review), custom question forms, team-based entries beyond the project link, ORG-03 reach reports.

**Phase dependants:** P3.7 (paid listings may sponsor challenges), ORG-03 (R3 reports), P3.12 (AI may suggest challenges using the eligibility domain).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Domain (eligibility, scoring, rubric lock) → authoring and curator review → submissions → judging → results/moderation/privacy → two web slices. TDD: pure eligibility and weighted-score tests, deadline lock with fake clock, access-timing matrix (org admin, judge, entrant, other org admin, curator, moderator, member, visitor), `[SEC-01]` everywhere.

**LOC methodology:** unchanged — production TS/TSX, `schema.prisma`, translation JSON count; tests, fixtures, generated SQL and docs excluded. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP3.3-S01 | Challenge data model and domain | P2.8, P1.10 | ~430 | Migration; eligibility (structured + attestation text), weighted scoring, rubric lock, state machine, protected-attribute guard. |
| PP3.3-S02 | Challenge authoring and curator review | S01, P2.4, P2.8 | ~490 | CRUD for verified-org admins, organizer terms with ownership warning, rewards detector, curator review and re-review, rolling-review lock, close job, sponsored, org section API. |
| PP3.3-S03 | Submissions | S01, S02, P2.4 | ~480 | Eligibility gate, attestation, one entry per user, files, project link, consent, edit/withdraw until deadline, freeze snapshot, timed org access (audited). |
| PP3.3-S04 | Judging | S03 | ~470 | Judge invites, confidentiality acceptance, conflicts (auto + declared), blind mode, scores and comments, weighted ranking, feedback toggle, disqualification. |
| PP3.3-S05 | Results, notifications, moderation and privacy | S04, P1.11, P1.12 | ~450 | Simultaneous results notification, consented public list, self-removal, audited amendments, announcement post, report targets/reason, retention, export/erase. |
| PP3.3-S06 | Web challenges, organizer editor and curator review | S02 | ~480 | `ChallengesPage`, `ChallengePage`, `ChallengeEditPage`, curator review UI, org page section, nav. |
| PP3.3-S07 | Web submission, judging and results | S03–S05 | ~480 | `SubmissionPage`, `JudgingPage`, `ResultsPage`, disqualification and amendment UI. |

---

## 4. Shared definitions

**Data model (`p3_3_challenges`):**
- `challenges`: `id`, `organization_id`, `title`, `problem_statement`, `eligibility_text`, `inclusive_targeting_text?`, `deadline_at`, `deadline_timezone`, `rewards_text`, `rewards_risk_flags`, `organizer_terms_md`, `ownership_mode` `{ default_judging_license, organizer_claims_rights }`, `rolling_review` bool, `rolling_review_locked` bool, `blind_judging` bool, `feedback_to_entrants` bool, `status` `{ draft, in_review, open, closed, judged }`, `review_state` `{ none, pending, approved, rejected }`, `review_note?`, `rubric_locked_at?`, `results_announced_at?`, `is_sponsored`, `sponsored_until?`, `version`, `created_by`, timestamps.
- `challenge_tags` (`kind` `{ country, stage, sector }`, `code`).
- `challenge_criteria`: `id`, `challenge_id`, `name`, `description`, `weight`, `position`.
- `challenge_judges`: (`challenge_id`, `user_id`) PK, `status` `{ invited, active, removed }`, `confidentiality_accepted_at?`, `invited_by`.
- `challenge_conflicts`: (`challenge_id`, `judge_id`, `submission_id`) PK, `kind` `{ auto_submitter, auto_project_member, declared }`, `declared_reason?` `{ friend, investor, employer, other }`, `created_at`.
- `challenge_submissions`: `id`, `challenge_id`, `user_id?`, `project_id?`, `title`, `summary`, `description` (≤ 5,000), `attestation_text?` (quoted criteria), `attested_at?`, `consent_public_results` bool, `status` `{ draft, submitted, withdrawn, disqualified }`, `disqualify_reason?`, `frozen_snapshot` Json?, `placement?`, `public_removed_at?`, `version`, timestamps.
- `challenge_submission_files` (P2.4 pipeline fields).
- `challenge_scores`: UNIQUE (`submission_id`, `criterion_id`, `judge_id`), `score` 0–10, `comment?`.
- `challenge_result_amendments`: `id`, `challenge_id`, `reason`, `changed_by`, `created_at`, `diff` Json.

**State machine:** `draft → in_review → (approved) open → closed (deadline job) → judged (results announced)`; post-publish edits → `in_review` for the changed fields (challenge stays open with the previous approved content until re-approved — A-1).

**Error codes:** `403 ORG_NOT_VERIFIED`, `403 NOT_ELIGIBLE` (with reasons), `409 DEADLINE_PASSED`, `409 SUBMISSION_EXISTS`, `409 RUBRIC_LOCKED`, `409 ROLLING_REVIEW_LOCKED`, `403 CONFLICT_OF_INTEREST`, `403 CONFIDENTIALITY_NOT_ACCEPTED`, `403 CONTENT_NOT_YET_AVAILABLE`, `422 ATTESTATION_REQUIRED`, `422 VALIDATION_FAILED`.

**Notification types (P2.2 row "Challenges"):** `challenge.new_submission` (org admins; count only before deadline), `challenge.updated` (entrants, after re-approved changes), `challenge.judge_invited`, `challenge.results` (all entrants, simultaneous), `challenge.results_amended`, `challenge.disqualified`, `challenge.review_decided` (org admins), `challenge.deadline_reminder` (entrants with drafts — P2.7 schedule rules, A-2).

---

## 5. Detailed slice specifications

### PP3.3-S01 — Challenge data model and domain

**1. Identity**
- **Feature:** the migration and pure rules: structured eligibility (country, stage, sector) with reasons, attestation requirement when inclusive targeting is stated, weighted scoring and ranking, rubric lock rules, state machine, and a guard that eligibility can never reference protected attributes.
- **Value:** SUP-05 core; plan T1, T2.

**2. Traceability:** SRS SUP-05; plan T1, T2 (eligibility and scoring, pure, unit tests); plan tests (ineligible → 403 with reasons; weighted score correct).

**3. Scope**
- **Included:** §4 migration + P1.12 classification; `domain/eligibility.ts` (`checkEligibility(challengeTags, profileFacts, projectFacts?) → { eligible, reasons[] }` — country via P2.7 region rules, stage from the linked project or profile, sector from profile/project; `attestationRequired(challenge)`); type-level guard: eligibility inputs accept only country/stage/sector (no protected attributes — compile-time and schema test); `domain/scoring.ts` (`weightedScore(scores, criteria)` = Σ(weight × judge-mean per criterion)/Σweight; judges excluded by conflicts don't count; `rank(submissions)` — equal weighted scores are reported as **tied** (no automatic tie-break); the org admin breaks a tie manually for placement with a reason (audited, S05) — A-3); `domain/challenge.ts` (state machine, `canEditRubric(challenge, submissionCount)`, `canChangeRollingReview(...)`, `contentVisibleToOrg(challenge, now)` = rolling_review || now ≥ deadline).
- **Excluded:** services.
- **Edge cases:** criteria weights summing to zero → invalid; no judges scored an entry → unscored, ranked last.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration + classification | Modified/new | 130 |
| `eligibility.ts` | New | 90 |
| `scoring.ts` | New | 70 |
| `challenge.ts` (state, locks, visibility) | New | 90 |
| Shared schemas | New | 50 |
| **Total** | | **~430** |

**6. Steps:** pure tests → domain files → schema → classification.

**7. Testing plan:** `[SUP-05]` ineligible member → reasons per dimension; region match; weighted score example (criteria 0.5/0.3/0.2, two judges) exact; conflicted judge excluded from the mean; rubric editable only with zero submissions; rolling review change only with zero submissions; content visibility before/after deadline; protected-attribute guard test.

**8. Acceptance criteria:** eligibility, scoring and locks behave exactly as decided.

**9. Dependencies:** P2.7 (regions), P1.10 (deadline rules), P2.8. **Unresolved:** A-3.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.3-S02 — Challenge authoring and curator review

**1. Identity**
- **Feature:** admins of verified organizations draft challenges (structured eligibility, inclusive targeting text, deadline, rubric, rewards, organizer terms, rolling review, blind judging, feedback setting); curators review before publication and re-review post-publish changes (entrants notified); rewards are scanned for investment/securities terms; an expiry job closes challenges at the deadline; sponsored labels follow P2.8; organization pages list challenges.
- **Value:** SUP-05 authoring; ORG-02; TRS-09; LEG-02; plan T3.

**2. Traceability:** SRS SUP-05, ORG-02, TRS-09, LEG-02; plan T3, expiry job (`challenges.close-expired`).

**3. Scope**
- **Included:** `challenge.service.ts`: create/update draft (org admin of a verified, active org; `version` check), `submitForReview` (requires the org's accepted partner terms; organizer terms present; `ownership_mode` set — default text inserted for `default_judging_license`; detector on rewards/problem text with investment/securities categories → blocks submit with reason (A-4)); curator queue (`GET /curation/challenges?state=pending`), `approve`/`reject { reason }` (P2.8 conflict-of-interest: a curator who administers the org can't decide); post-publish edits create a pending revision (`challenge_revisions` pending fields) → curator re-review → applied and entrants notified (`challenge.updated`); rubric edits blocked after the first submission unless via re-review (then entrants notified and allowed to edit/withdraw); rolling review toggle blocked after the first submission (`409 ROLLING_REVIEW_LOCKED`); `jobs/challenges-close-expired.ts` (every 15 min, P1.10 pattern) → `closed`, freeze trigger (S03); sponsored setter (platform admin, end date ≤ 90 days — P2.8 contract, `isSponsored` in DTOs); public list `GET /challenges?status=open|closed|judged&sector=&country=&cursor=` (verified-first order not applicable; ordered by deadline — no sponsored boost); `GET /challenges/:id` (terms, ownership warning flag, rolling review flag, eligibility, criteria); `GET /organizations/:id/challenges` (P2.8 section); P2.1 flag `challenges`.
- **Excluded:** submissions (S03); UI (S06).
- **Edge cases:** org loses verification → open challenges go to curator review and stop accepting submissions; entrants notified; existing entries kept (A-5); deadline extended after publishing → re-review + entrants notified.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `challenge.service.ts` + repository | New | 170 |
| Curator review (queue, decide, revisions) | New | 110 |
| Routes + Zod (org, curator, public) | New | 110 |
| Close job + sponsored + org section | New | 60 |
| Notifications | New | 40 |
| **Total** | | **~490** |

**6. Steps:** service tests → service → curator review tests → review → public routes → job → sponsored/org section.

**7. Testing plan:** unverified org → 403; submit without partner terms → 409; rewards mentioning equity/securities → blocked with reason; curator who is an org admin → 403; approve publishes; post-publish edit → pending re-review, entrants notified on approval; rubric locked after first submission; rolling review locked after first submission; close job at deadline; sponsored label in DTOs; org page lists challenges.

**8. Acceptance criteria:** only reviewed, compliant challenges are public, and changes are re-reviewed and announced.

**9. Dependencies:** S01, P2.4, P2.8, P1.10. **Unresolved:** A-1, A-4, A-5.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.3-S03 — Submissions

**1. Identity**
- **Feature:** eligible verified members submit one entry per challenge (title, summary, description ≤ 5,000, optional project they belong to, up to 3 scanned files), see the IP notice, the organizer terms and any ownership warning, tick the attestation quoting the organizer's criteria when targeting is stated, choose public-listing consent, and edit or withdraw until the deadline; at the deadline entries freeze into snapshots; organizers see contents only after the deadline (or during announced rolling review), with every access audited.
- **Value:** SUP-05 submissions; plan T4; plan tests (ineligible → 403 with reasons; after deadline → 409).

**2. Traceability:** SRS SUP-05; plan T4; P1.6 IP notice; P2.4 files.

**3. Scope**
- **Included:** `submission.service.ts`: `createOrUpdate(challengeId, input)` (verified member; challenge `open`; before deadline → else 409 `DEADLINE_PASSED`; eligibility gate → 403 `NOT_ELIGIBLE` with reasons; one per user → 409 `SUBMISSION_EXISTS` on second create; `project_id` must be a project the user belongs to; attestation required when `inclusive_targeting_text` exists → 422 `ATTESTATION_REQUIRED`; stored `attestation_text` = exact quoted criteria at that time; consent opt-in (changeable until results); scam detector on text (warning only); `version` check), files (P2.4 pipeline, ClamAV, ≤ 3 × 10 MB, private bucket), `withdraw` (before deadline → `withdrawn`, removed from judging; after deadline → hidden from public results only), weight-change allowance (after re-approved rubric change, entrants may edit/withdraw until deadline — already true); **freeze** on close: `frozen_snapshot` (all fields + file refs) written; judges and org see the snapshot; org access: `GET /challenges/:id/submissions` returns counts and eligibility statuses before the deadline (contents → 403 `CONTENT_NOT_YET_AVAILABLE`), full contents after the deadline or with rolling review; each contents read audited (`challenge.submission_viewed`); file URLs (10 min, signed, audited); `challenge.new_submission` to org admins (count only); P2.12 meaningful action registered (submission).
- **Excluded:** judging (S04).
- **Edge cases:** project member removed after submitting → entry keeps the project reference as of submission; user loses eligibility after submitting (profile change) → entry stands (eligibility checked at submit — A-6).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `submission.service.ts` + repository | New | 170 |
| Files (pipeline reuse) | New | 70 |
| Freeze on close + snapshot | New | 60 |
| Org access endpoints + audit | New | 90 |
| Routes + Zod | New | 90 |
| **Total** | | **~480** |

**6. Steps:** gate tests → service → files → freeze (fake clock) → org access tests → endpoints.

**7. Testing plan:** `[SUP-05]` ineligible → 403 with reasons; after deadline → 409; second create → 409; attestation required and quoted text stored; project not mine → 422; org admin before deadline sees count only (403 on contents) unless rolling review; after deadline sees frozen snapshot; edits after deadline impossible; access audited; org admin of another org can't see submissions (404).

**8. Acceptance criteria:** entries are private, fair (no early peeking), frozen at the deadline and audited.

**9. Dependencies:** S01, S02, P2.4, P1.6. **Unresolved:** A-6.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.3-S04 — Judging

**1. Identity**
- **Feature:** org admins invite judges per challenge; judges accept a confidentiality notice before seeing entries; conflicts are excluded automatically (submitter, project member) or by declaration (audited); blind judging hides identities until results; judges and org admins score each criterion 0–10 with comments; entries are ranked by weighted average; org admins can disqualify entries with a reason; entrants see feedback only if enabled.
- **Value:** SUP-05 "review and score"; plan T5 (judging).

**2. Traceability:** SRS SUP-05; plan T5; plan test "weighted score computed correctly".

**3. Scope**
- **Included:** `POST /challenges/:id/judges { userId }` (org admin; invite → `challenge.judge_invited`), accept/decline; `POST /challenges/:id/confidentiality/accept` (judge or org admin who scores; versioned notice text — legal document type `judge_confidentiality_notice`, counsel wording); scoring access only after deadline or rolling review **and** after confidentiality acceptance → else 403; auto-conflicts computed when entries freeze (judge = submitter or member of the linked project → `auto_*`); `POST /challenges/:id/submissions/:sid/conflict { reason }` (declare; audited; excludes from that entry); blind mode: judge DTOs omit name, avatar, project title/link, and file names are replaced with "File 1, File 2…" until results; for blind challenges, entry files have document metadata stripped on upload (P2.10 `MetadataStripper`: author, company, Office docProps, PDF Info/XMP) and entrants are warned that names written inside their files aren't hidden (A-7); `PUT /challenges/:id/submissions/:sid/scores` (`{ criterionId: { score 0–10, comment? } }`; conflicted → 403 `CONFLICT_OF_INTEREST`); ranking endpoint `GET /challenges/:id/ranking` (org admins; weighted averages, judge counts, unscored entries last); `POST /challenges/:id/submissions/:sid/disqualify { reason }` (org admin; audited; entrant notified `challenge.disqualified`; excluded from ranking); judges never see other judges' scores, even after results (A-8); feedback toggle `feedback_to_entrants` (org admin) controls whether entrants later see criterion scores/comments (anonymised judge labels).
- **Excluded:** results announcement (S05); UI (S07).
- **Edge cases:** judge removed → their scores kept unless the org admin discards them (audited); removal with reason "conflict of interest" or "misconduct" discards their scores automatically (audited) (A-9); a criterion with no scores → excluded from that entry's average with a warning.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Judge invites + confidentiality acceptance | New | 100 |
| Conflicts (auto + declared) | New | 80 |
| Blind projection | New | 60 |
| Scoring + ranking | New | 130 |
| Disqualification + feedback toggle | New | 60 |
| Notifications | Modified | 40 |
| **Total** | | **~470** |

**6. Steps:** conflict tests → conflicts → access tests (deadline, confidentiality) → scoring → ranking (weighted examples) → blind → disqualify.

**7. Testing plan:** judge can't score before accepting confidentiality (403); auto-conflict for a submitter-judge; declared conflict excludes and is audited; blind mode hides identity fields; weighted ranking correct with conflicted judges excluded; disqualified entry excluded and entrant notified; other org admins have no access; judges don't see others' scores; `[SEC-01]`.

**8. Acceptance criteria:** judging is fair, confidential and auditable.

**9. Dependencies:** S03, P1.1 (legal document types). **Unresolved:** A-7, A-8, A-9.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.3-S05 — Results, notifications, moderation and privacy

**1. Identity**
- **Feature:** org admins assign placements and announce results; every entrant is notified at the same moment (quiet hours for email/push); the public results list shows only consenting entrants, who can later remove themselves; amendments are audited and notified; the org can publish an announcement post; challenges and submissions are reportable (incl. "Eligibility misrepresentation"); retention 2 years after results; export and erasure.
- **Value:** SUP-05 results; TRS-01; PRIV-02; plan T5 (results), T6.

**2. Traceability:** SRS SUP-05, TRS-01, PRIV-02; plan T5, T6; plan test "results show only consenting submitters".

**3. Scope**
- **Included:** `POST /challenges/:id/results { placements: [{ submissionId, placement }], tieBreaks?: [{ submissionIds, reason }] }` (org admin; challenge closed; at least one entry scored or explicit confirmation — A-10; tied entries placed differently require a tie-break reason, audited — A-3) → `judged`, `results_announced_at`; notification fan-out in one batch with the same timestamp to all entrants (`challenge.results` with neutral text; push/email via P2.2 with quiet-hours deferral for email/push only); public `GET /challenges/:id/results` (consenting, non-removed, non-disqualified entrants: name, project title, placement); `POST /me/challenge-submissions/:sid/remove-from-public` (any time after results); `POST /challenges/:id/results/amend { changes, reason }` (org admin; audited; `challenge_result_amendments`; affected entrants notified `challenge.results_amended`); announcement post via P2.8 org post (prefilled with consenting winners only); P1.11 targets `challenge` and `challenge_submission` (snapshot: challenge fields / frozen submission + file refs; evidence flow for files), new reason `eligibility_misrepresentation` (available to org admins on submissions); retention job: 2 years after `results_announced_at` (config `CHALLENGE_RETENTION_DAYS`) → delete submissions, files, scores, conflicts; keep aggregates (counts, average scores); P1.12: export own submissions (frozen snapshot, placement, feedback if enabled, own files) and, for judges, their scores; erasure before results → delete the entry; after results → remove from public list, null `user_id` (org sees "Former participant"), scores kept as anonymous numbers; counsel items recorded.
- **Excluded:** UI (S07).
- **Edge cases:** entrant changes consent after results → not allowed except removal (consent changeable until results); erasure of a judge → scores kept with judge anonymised.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Results announce + simultaneous fan-out | New | 100 |
| Public results + self-removal | New | 60 |
| Amendments + notifications | New | 60 |
| Report adapters + reason | New | 90 |
| Retention job + privacy adapters | New | 110 |
| Announcement post integration | New | 30 |
| **Total** | | **~450** |

**6. Steps:** announce tests → fan-out → public list → amendments → reports → retention (fake clock) → privacy.

**7. Testing plan:** `[SUP-05]` results list only consenting entrants; all entrants notified with the same timestamp, none earlier; quiet hours defer email/push only; winner removes self from list; amendment audited and notified; report on a submission with "Eligibility misrepresentation"; retention deletes after 2 years and keeps aggregates; erasure before/after results behaves as decided; DMMF coverage.

**8. Acceptance criteria:** results are fair, consented and correctable; data is retained and erased as decided.

**9. Dependencies:** S04, P1.11, P1.12, P2.2, P2.8. **Unresolved:** A-10.

**10. DoD:** global DoD + criteria; counsel items recorded; actual LOC recorded.

---

### PP3.3-S06 — Web challenges, organizer editor and curator review

**1. Identity**
- **Feature:** a "Challenges" nav item and list (filters, sponsored label, deadlines with Gregorian brackets in Amharic); a challenge page showing problem, eligibility (structured + inclusive targeting info), rubric, rewards, organizer terms, ownership warning and rolling-review notice; an organizer editor (draft, rubric builder, terms with default ownership text, review status, post-publish change requests); a curator review screen; the organization page's Challenges section.
- **Value:** SUP-05, UI-01, ORG-02 in the UI; plan T7 (part).

**2. Traceability:** SRS SUP-05, UI-01, ORG-02, TRS-09; plan T7; files `ChallengesPage`, `ChallengePage`, `ChallengeEditPage`.

**3. Scope**
- **Included:** nav (`flag: 'challenges'`); `ChallengesPage` (filters status/sector/country; cards with org, deadline, rewards summary, `SponsoredLabel`); `ChallengePage` (sections; eligibility check preview for signed-in users "You meet the criteria" / reasons; prominent ownership warning when `organizer_claims_rights`; rolling-review banner; Submit/Continue entry button); `ChallengeEditPage` (org admins: fields, `TagPicker` for structured eligibility, inclusive targeting text with guidance "Shown as information; the platform doesn't check protected attributes", rubric builder with weights summing to 100% and lock indicator, rewards with P2.4 pre-send notice, terms editor with default ownership text and rights claim toggle (shows the warning preview), rolling review and blind judging toggles with lock indicators, judges management link, submit for review, review status/reason, pending change requests); curator `ChallengeReviewPage` (queue, side-by-side changes for re-review, approve/reject with reason, conflict message); org page Challenges tab (P2.8); strings (en/am).
- **Excluded:** submission/judging/results UI (S07).
- **Edge cases:** long terms → collapsible; deadline displays in viewer's zone with EAT note.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `ChallengesPage.tsx` + cards | New | 80 |
| `ChallengePage.tsx` (+ eligibility preview, warnings) | New | 120 |
| `ChallengeEditPage.tsx` (+ rubric builder, terms) | New | 170 |
| `ChallengeReviewPage.tsx` | New | 70 |
| Org tab, nav, hooks, strings | Modified | 40 |
| **Total** | | **~480** |

**6. Steps:** component tests → list → page → editor → review → org tab → E2E.

**7. Testing plan:** E2E — org admin drafts a challenge, submits for review; curator approves; challenge listed with sponsored label when set; ownership warning shown when rights are claimed; rubric lock indicator after a submission; axe passes.

**8. Acceptance criteria:** organizers create and curators review challenges as decided; members browse them.

**9. Dependencies:** S02, P2.8 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.3-S07 — Web submission, judging and results

**1. Identity**
- **Feature:** entrants submit and edit entries (eligibility reasons, IP notice, terms and ownership warning, attestation quoting criteria, consent, files, project link, withdraw); judges accept confidentiality, declare conflicts and score in a (blind) judging view; org admins see the ranking, disqualify, set placements, announce and amend results; a public results page; entrants see their result and feedback (if enabled) and can remove themselves from the public list.
- **Value:** SUP-05 end to end; plan T7 (part); DoD E2E lifecycle.

**2. Traceability:** SRS SUP-05; plan T7, DoD; files `SubmissionPage`, `JudgingPage`, `ResultsPage`.

**3. Scope**
- **Included:** `SubmissionPage` (`/challenges/:id/submit`; eligibility gate message with reasons; IP notice; organizer terms + ownership warning; attestation checkbox with the quoted criteria; consent checkbox (opt-in); title/summary/description with counters; project picker (own projects); file uploads (P2.4 chips); save/edit until deadline; withdraw with confirmation; frozen state after deadline); `JudgingPage` (`/challenges/:id/judging`; confidentiality notice step; entries list (blind labels when enabled); per-entry rubric scoring 0–10 + comments; "I have a conflict" with reason; ranking view for org admins; disqualify dialog with reason); results management (placements, announce confirmation "All entrants will be notified at once", amend with reason); `ResultsPage` (public consented list); entrant "My entries" with result, feedback (if enabled) and "Remove me from the public list"; strings (en/am).
- **Excluded:** authoring (S06).
- **Edge cases:** deadline passes while editing → save blocked with message, draft kept locally; blind mode labels consistent per judge.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `SubmissionPage.tsx` | New | 160 |
| `JudgingPage.tsx` (+ confidentiality, conflicts, ranking, disqualify) | New | 170 |
| Results management + `ResultsPage.tsx` | New | 100 |
| My entries, hooks, strings | New | 50 |
| **Total** | | **~480** |

**6. Steps:** component tests → submission → judging → results → E2E lifecycle.

**7. Testing plan:** E2E lifecycle — challenge published → eligible member submits with attestation and consent → ineligible member sees reasons → deadline passes (fake clock) → org admin now sees contents → invited judge accepts confidentiality, declares a conflict on one entry, scores others (blind) → ranking → results announced → all entrants notified at once → public list shows only consenting entrants → winner removes themself; axe passes.

**8. Acceptance criteria:** the full challenge lifecycle works end to end as decided.

**9. Dependencies:** S03–S05, P2.4 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; E2E lifecycle passes; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S02 ──▶ S03 ──▶ S04 ──▶ S05
          └──▶ S06            └──▶ S07
```

**Order:** S01 → S02 → S03 and S06 in parallel → S04 → S05 → S07.
**Critical path:** S01 → S02 → S03 → S04 → S05 → S07.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| SUP-05 | S01–S07 | eligibility 403 with reasons; deadline 409; other org no access; weighted score; consented results |
| TRS-01 | S05 | challenge and submission reports |
| TRS-09 | S02, S06 | sponsored label |
| UI-01, ORG-02 | S02, S06 | nav, org section |
| LEG-02 | S02 | rewards detector |
| PRIV-02 | S05 | export, erasure, retention |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01 |
| T3 | S02 |
| T4 | S03 |
| T5 | S04, S05 |
| T6 | S02–S05 |
| T7 | S06, S07 |
| T8 | S02 |

| Plan test | Slice |
|---|---|
| Ineligible member → 403 with reasons | S03 |
| Submit after the deadline → 409 | S03 |
| Org admin of another org can't see submissions | S03 |
| Weighted score correct | S01, S04 |
| Results show only consenting submitters | S05 |
| E2E lifecycle | S07 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `checkEligibility` (structured only, protected-attribute guard) | S01 | P3.11/P3.12 AI suggestions |
| Weighted scoring + ranking | S01, S04 | — |
| Curator review/re-review with conflict rule | S02 | Later org-published content types |
| Timed access + audited reads pattern | S03 | — |
| Confidentiality notice legal type | S04 | — |
| Simultaneous results fan-out | S05 | — |

**Boundaries / counsel:**
- **P3.7:** paid sponsorship of challenges only after the paid-sponsorship legal review (D-023).
- **Counsel list (M0.4):** judge confidentiality notice wording and the inclusive-targeting/non-discrimination rule (PM0.4-S24); 2-year retention of challenge submissions (PM0.4-S25).

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~430 | Yes |
| S02 | ~490 | Yes |
| S03 | ~480 | Yes |
| S04 | ~470 | Yes |
| S05 | ~450 | Yes |
| S06 | ~480 | Yes |
| S07 | ~480 | Yes |
| **Total** | **~3,280** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: org admins + invited judges, auto and declared conflicts (audited), confidentiality notice, optional blind judging, feedback toggle, rubric lock at the first submission with re-review and edit/withdraw allowance.
- D-b: contents visible to the org only after the deadline unless announced rolling review (locked at first submission); edit/withdraw until deadline; freeze snapshot; audited access.
- D-c: verified orgs, curator review and re-review (entrants notified), text-only rewards without investment/securities, organizer terms with default ownership text and a prominent warning for rights claims.
- D-d: inclusive targeting as information, never filtering by protected attributes, curator rejects discriminatory exclusion (counsel), attestation quoting criteria, "Eligibility misrepresentation" reports and audited disqualification.
- D-e: opt-in public listing changeable until results, self-removal later, simultaneous neutral notifications with quiet hours, audited amendments, 2-year retention (counsel), erasure rules.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-053 to D-057. **M0.4:** PM0.4-S24, PM0.4-S25.

**Assumptions (please confirm or correct):**
- **A-1 (confirmed):** during re-review the challenge stays open with the previously approved content.
- **A-2 (confirmed):** draft reminder 1 day before the deadline; quiet hours apply to email and push.
- **A-3 (corrected):** no automatic tie-break; tied entries shown as tied; the org admin breaks ties manually for placement with a reason (audited).
- **A-4 (confirmed):** rewards with investment/securities terms block submission for review until reworded.
- **A-5 (confirmed, extended):** open challenges stop taking entries and go to curator review; entrants notified; existing entries kept.
- **A-6 (confirmed):** eligibility checked at submit/edit only.
- **A-7 (confirmed, extended):** blind mode shows "File 1, File 2"; entry files in blind challenges have document metadata stripped on upload; entrants warned that names inside files aren't hidden.
- **A-8 (confirmed, strengthened):** judges never see other judges' scores, even after results.
- **A-9 (confirmed, extended):** removed judges' scores stay unless discarded (audited); removal for conflict of interest or misconduct discards them automatically (audited).
- **A-10 (confirmed).**

**Founder / counsel actions:** counsel wording for the judge confidentiality notice and review of the inclusive-targeting rule (PM0.4-S24); counsel review of the 2-year retention (PM0.4-S25).

**Risks:**
- **R-1:** organizers wanting early access to entries; rolling review must be announced and locked.
- **R-2:** discriminatory eligibility; curator review and counsel rule.
- **R-3:** judging disputes; audited amendments and conflicts.

**Gaps:** prize payments and paid listings (P3.7 after legal review); ORG-03 reports.

**Unresolved questions:** none. A-1 to A-10 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T8 mapped | Yes (§7) |
| Plan tests mapped | Yes (§7) |
| SUP-05, TRS-01, TRS-09, UI-01, ORG-02, LEG-02 covered | Yes |
| Earlier commitments (P1.6, P1.10–P1.12, P2.1, P2.4, P2.7, P2.8, P2.11, P2.12) covered | Yes (§1) |
| Your decisions D-a to D-e reflected | Yes |
| Decision log and M0.4 updated | Yes (D-053 – D-057; PM0.4-S24, S25) |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; payments, custom forms, ORG-03 excluded |
