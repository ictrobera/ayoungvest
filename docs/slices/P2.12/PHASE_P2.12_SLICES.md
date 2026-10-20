# Phase P2.12 — R2 quality gate: implementation and readiness slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §6 "P2.12 — R2 quality gate" (tasks T1–T5) and the R2 gate in §6 intro ("40% of pilot users return monthly; no open critical security issues").
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026), §7.4 R2 gate.
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.11/` (planned, **not built**).
**Slice ID format:** `PP2.12-Sxx`.
**Format:** mixed, like P1.14 — code slices use the normal template; readiness slices use the adapted template with owner role, pass/fail criteria and evidence location (`docs/launch/r2/<slice>.md`); the gate slices list each evidence link as a checkbox.
**Status:** planning only. No code has been written; no reviews or tests have been run.

---

## 1. Phase P2.12 scope summary

**Objective (from the plan, refined by your decisions):** two gates. **Gate R2-A (readiness)** — technical, security, privacy, legal, localization and operations checks pass; R2 flags are then enabled for all pilot cohorts (flag by flag where only a feature-specific item fails). **Gate R2-B (outcome)** — after at least 2 full months, the meaningful monthly returning rate is ≥ 40% and there are no open critical/high security issues; R2 is complete and R3 may start.

**Items deferred to P2.12 by earlier phases (all covered):**

| From | Item | Slice |
|---|---|---|
| P2.5 / D-007 | TOTP 2FA required for all staff before the R2 pilot | S01, S02 |
| P2.1 | Enable R2 flags for pilot users via cohorts; kill switches | S10 |
| P2.3 | k6 messaging scenario; authz for socket events | S04, S05 |
| P2.4 | ClamAV throughput; Amharic scam list sign-off | S05, S07 |
| P2.5 | `google_sign_in` verified on staging with real credentials | S07, S10 |
| P2.8 | Partner submission terms before `org_opportunity_submissions` | S07, S10 |
| P2.11 | `am` E2E green; S05 pass criteria before `lang_am` | S07, S10 |
| P1.14 | Gate template, staging scale script, ZAP, authz inventory, Lighthouse CI | S04–S11 |
| P1.13 | Metrics page | S03 |

**Requirements in scope:** SRS §7.4 R2 gate; all R2 (P1) requirements as acceptance evidence; PERF-01/02/04, SEC-01–SEC-08, PRIV-01/03, AVL-02, ACC-A-01, L10N-01 (R2), COM-02, MNT-02 re-verified on R2 surfaces.

**Your decisions for this phase (2026-10-19):**

- **Two gates**, founder signs both in `docs/launch/r2-gate.md`, reusing the P1.14 template and exception rule (security, privacy and legal items can't be waived; only usability or performance items may be accepted with a reason and a fix date).
- **Gate R2-B metric:** monthly returning rate = members **meaningfully** active in month N who are also meaningfully active in month N+1, divided by members meaningfully active in month N; excludes staff, test and seeded accounts and actions done by automated jobs. **Meaningful actions:** post, comment, like, share, message sent, connection request/accept, project create/edit/publish, join request/invite accept, opportunity save or outdated flag, **click on an opportunity's official source/apply link** (server-side redirect, at most once per listing per day), mentorship request/response, checklist progress, organization action (post, submission, member invite). Recorded as a daily meaningful-activity flag per user. The dashboard shows both rates (any signed-in activity from P1.13, and meaningful); **R2-B uses the meaningful rate only**. Cohort size shown beside the rate; **indicative only if fewer than 50 users**. Measured after at least 2 full months. If R2-B fails, the founder chooses **extend the pilot, revise and re-measure, or pause**, recorded with the reason in `r2-gate.md` and the §13.4 decision log.
- **Staff TOTP 2FA:** admins, moderators, curators and translators enrol TOTP plus 10 one-time recovery codes; required at sign-in and for staff reauth; 7-day enrolment grace after a role is granted, then staff routes return 403 `STAFF_2FA_REQUIRED`; TOTP secrets encrypted at rest with an app-level key (not in the DB); recovery codes hashed; ±1 time step allowed for clock drift; a code already used in its window is rejected; P1.1 lockout rules apply to TOTP attempts; email on 2FA enabled, disabled, reset or recovery-code use (with "This wasn't me"); an admin can reset another staff member's 2FA (audited, requires their own 2FA), and an admin reset of another **admin** notifies all other admins; remaining recovery codes shown in Settings with regeneration (reauth). **Members can optionally enable 2FA** with the same code.
- **Security:** repeat the P1.14 internal structured review on R2 surfaces; authz inventory extended to all R2 routes **and socket events**; weekly ZAP baseline plus one authenticated active scan; dependency scan clean; scoped **external pen test** (realtime/messaging, attachments/ClamAV, Google OIDC, organization verification). **Findings rules:** critical and high fixed (or the affected feature turned off) before the relevant gate; mediums tracked with owner and due date; lows to the backlog; every fixed critical/high retested. Gate R2-A needs the internal review and scans; **the external test must pass before R2-B, or earlier before expanding beyond pilot cohorts or turning on `lang_am_public` / public organization pages broadly**, whichever comes first. Pen-test budget and lead time on the M0.4 list (PM0.4-S20); if no budget, record it in `r2-gate.md` as a blocker for R2-B and wider expansion (not waivable).
- **Performance:** k6 with 1,000 connected sockets and message fan-out p95 < 1 s; 08:00 digest burst (all pilot users in Addis Ababa) finishing within 30 minutes without API p95 regressions; org, mentor, directory and personalized-opportunity endpoints p95 < 500 ms; **ClamAV burst of 200 attachment uploads scanned within 10 minutes with none delivered unscanned**; the phrase-list re-scan job and the 15-minute reminder job must not push API p95 over budget while running; Lighthouse for new pages with a **slow-3G, mid-range-Android profile**; **Amharic font subset ≤ 100 KB**; P1.14 staging scale script with dates and cost recorded.
- **Gate R2-A blockers:** **global blockers** stop every flag — open critical/high security findings, staff 2FA not enforced, the backup/restore drill failing, or Privacy Notice and data-inventory updates not published. **Feature-specific items** gate only their own flag (e.g. partner terms → org submissions; Amharic review → `lang_am`; ClamAV and the performance check → attachments). Also required: each flag's kill switch tested in staging (off → feature hidden, no errors), an incident contact and on-call rota for the pilot, a support channel for pilot users (in-app help link + email) with a response target, and a rollback note per flag in `r2-gate.md`.

**Out of scope:** new features; R3 work.

---

## 2. Decomposition principles and methodology

**Code slices (S01–S05):** one cohesive capability each, LOC methodology unchanged (tests, k6 scripts and fixtures excluded and listed as tooling).

**Readiness slices (S06–S11):** adapted template — deliverables, effort (person-days), owner role, pass/fail, evidence in `docs/launch/r2/`.

**Owner roles:** Founder; Technical lead; Developer; Counsel; External security tester; Designer/UX lead; Translators; Moderators/curators (staffing).

---

## 3. Slice overview

| Slice ID | Type | Feature / deliverable | Dependencies | Estimate | Evidence / main deliverable |
|---|---|---|---|---|---|
| PP2.12-S01 | Code | Two-factor authentication API | P1.1, P1.2, P2.5 | ~420 LOC | TOTP enrolment/verification, encrypted secrets, recovery codes, replay and lockout, staff enforcement with grace, emails. |
| PP2.12-S02 | Code | Two-factor authentication web and recovery workflow | S01 | ~500 LOC | Enrolment (QR + manual key), sign-in second step, reauth with 2FA, recovery codes, grace banner, delayed identity-checked reset (72 h, second admin for staff). |
| PP2.12-S03 | Code | R2 outcome metrics | P1.13 | ~400 LOC | Meaningful-activity flag from domain events, source-link redirect, account exclusions, both returning rates with cohort size, dashboard tiles. `docs/launch/r2/metrics.md` |
| PP2.12-S04 | Code | Security automation for R2 | P1.14-S03, P2.3 | ~300 LOC | Authz inventory for R2 routes and socket events, ZAP contexts for R2, dependency-scan gate, CSP/hash checks for new hosts. `docs/launch/r2/security-automation.md` |
| PP2.12-S05 | Mixed | R2 performance campaign | P1.14-S02, S04 | ~80 LOC + tooling + ~5 pd | k6 sockets, digest burst, ClamAV burst, background-job impact, R2 endpoints, Lighthouse profile, font budget. `docs/launch/r2/performance.md` |
| PP2.12-S06 | Readiness | Security review and external pen test (R2 scope) | S04 | ~5–8 pd + external | `docs/security/r2-review.md`; evidence `docs/launch/r2/security-review.md` |
| PP2.12-S07 | Readiness | Privacy, legal and localization readiness | P2.2–P2.11 | ~3–5 pd | Data inventory + Privacy Notice updates, legal docs per flag, Google OIDC staging check, Amharic S05 result. `docs/launch/r2/privacy-legal-l10n.md` |
| PP2.12-S08 | Readiness | Operations readiness | P1.14-S08 | ~3–4 pd | Backup/restore drill re-run, kill-switch tests, on-call rota, support channel, rollback notes, staffing. `docs/launch/r2/operations.md` |
| PP2.12-S09 | Readiness | Accessibility and usability check of R2 surfaces | R2 UI | ~2–3 pd | Screen reader + keyboard + 200% zoom on messaging, organizations, mentors, resources, settings. `docs/launch/r2/accessibility.md` |
| PP2.12-S10 | Readiness | Gate R2-A (readiness) and flag rollout | S01–S09 | ~1–2 pd | `docs/launch/r2-gate.md` Gate R2-A with global and per-flag items, founder sign-off, rollout log. |
| PP2.12-S11 | Readiness | Gate R2-B (outcome) | S03, S06, S10 + ≥ 2 months | ~1 pd | `docs/launch/r2-gate.md` Gate R2-B with metric, security status, founder decision. |

---

## 4. Code slices

### PP2.12-S01 — Two-factor authentication API

**1. Identity**
- **Feature:** members can enable TOTP 2FA and staff must; secrets are encrypted at rest, recovery codes hashed; codes are checked with ±1 step drift, replay protection and lockout; staff routes enforce enrolment after a 7-day grace; sign-in and staff reauth require the second factor; admins reset others' 2FA under strict rules; every change emails the user.
- **Value:** D-007 gate item; SEC-01/SEC-03 for privileged accounts.

**2. Traceability:** SRS SEC-01, SEC-03; D-007; P1.1 sign-in, reauth, lockout; P2.5 staff password rules.

**3. Scope**
- **Included:**
  - Migration: `user_mfa` (`user_id` PK, `totp_secret_enc`, `enabled_at?`, `last_used_step?`), `user_recovery_codes` (`id`, `user_id`, `code_hash`, `used_at?`), `users.staff_mfa_grace_until?`.
  - `MfaService`: `startEnrolment` (generate secret, return `otpauth://` URI + base32 key; stored encrypted with `MFA_ENCRYPTION_KEY` via AES-256-GCM, key from env/secret manager), `confirmEnrolment(code)` (enables; generates 10 recovery codes shown once; hashes stored with argon2/bcrypt), `verify(code)` (TOTP RFC 6238, 30 s, ±1 step; rejects steps ≤ `last_used_step`; recovery code path marks used), `disable` (reauth + current code; not allowed for staff), `regenerateRecoveryCodes` (reauth), `remainingRecoveryCodes`.
  - Sign-in (P1.1): after password (or Google, P2.5) success, users with 2FA get a pending session (`mfa_pending`) limited to `POST /auth/mfa/verify`; P1.1 `AttemptCounter`/lockout applies to failed codes.
  - Reauth (P1.1/P2.5): staff reauth = password + TOTP; members with 2FA also need the code.
  - Staff enforcement: granting a staff role sets `staff_mfa_grace_until = now + 7 days`; `requireRole` for staff routes checks 2FA enabled or grace not expired → else 403 `STAFF_2FA_REQUIRED`; P1.2 role grant blocked for Google-only users already (P2.5).
  - Admin-initiated 2FA reset workflow: moved to S02 (delayed, approved reset — A-1).
  - Password reset (P1.1) never disables 2FA.
  - Emails (transactional, M0.2): 2FA enabled, disabled, reset, recovery code used — each with a "This wasn't me" signed link that revokes sessions and starts account recovery (P1.1 reset flow).
  - Audit: `mfa.enabled`, `mfa.disabled`, `mfa.reset`, `mfa.recovery_used`, `mfa.recovery_regenerated`.
  - P1.12 classification (secret is sensitive; never exported); erasure deletes rows.
- **Excluded:** web (S02).
- **Edge cases:** clock drift beyond ±1 step → fail; lost device + no codes → the delayed, identity-checked reset workflow in S02 (A-1).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration + classification | Modified/new | 50 |
| `MfaService` (TOTP, crypto, recovery) | New | 160 |
| Sign-in/reauth integration | Modified | 80 |
| Staff enforcement + grace | Modified | 50 |
| Emails + routes | New | 80 |
| **Total** | | **~420** |

**6. Steps:** TOTP unit tests (RFC vectors, drift, replay) → service → sign-in/reauth → enforcement → admin reset → emails.

**7. Testing plan:** RFC 6238 vectors; ±1 step accepted, ±2 rejected; reused code rejected; lockout after repeated failures; recovery code single use; secret never in DB plaintext (assert ciphertext) and never in logs; staff route after grace without 2FA → 403; within grace allowed; password reset leaves 2FA on; emails sent with undo links; member optional enable/disable; `[SEC-01]`.

**8. Acceptance criteria:** staff accounts can't use staff functions without 2FA after the grace period; 2FA is secure and auditable.

**9. Dependencies:** P1.1, P1.2, P2.5, M0.2. **Unresolved:** A-1.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.12-S02 — Two-factor authentication web and recovery workflow

**1. Identity**
- **Feature:** Settings → Security offers 2FA enrolment (QR code and manual key, confirm with a code, recovery codes shown once with download/copy), disable (members), recovery codes remaining and regenerate; sign-in shows a second step (code or recovery code); reauth dialog asks for the code; staff see a grace banner; a **delayed, identity-checked 2FA reset workflow** for users who lost their device and codes (A-1).
- **Value:** D-007 usable by staff and members; safe account recovery.

**2. Traceability:** SRS SEC-01; S01; A-1.

**3. Scope**
- **Included:**
  - **Reset workflow API (A-1):** `mfa_reset_requests` (`id`, `user_id`, `requested_by_admin`, `identity_check_method` `{ video_call, owner_only_details }` (email access alone not accepted), `identity_check_note`, `approved_by_second_admin?`, `effective_at` (= approval + 72 h), `cancelled_at?`, `completed_at?`). `POST /admin/users/:id/mfa/reset-requests` (admin with 2FA, reauth, method + note required); for **staff accounts** a **second admin** must approve (`POST …/:requestId/approve`, different admin, audited) before the 72-hour clock starts; a notice email to the account with "Cancel, this wasn't me" (signed link → cancels, revokes sessions, audit); a job completes the reset at `effective_at` (disables 2FA, revokes sessions, audit `mfa.reset`, notification email); resets of an **admin** account also notify all other admins; every step audited. `TwoFactorSection` (status, enable flow with QR via a small local library — no external QR service, manual key, code confirm, recovery codes display with "I've saved these" confirmation, download as text, regenerate with reauth, remaining count, disable for members); `MfaChallengePage` (sign-in step: code input with autofill hints, "Use a recovery code" link, lockout messages); `ReauthDialog` (P1.1/P2.5) gains the code step; `StaffGraceBanner` ("Set up two-factor authentication by <date> to keep staff access"); admin user detail (P1.2): "Start 2FA reset" (identity-check method and note, warning that email access alone isn't enough), pending requests with status, second-admin "Approve" for staff accounts, countdown to effective time, cancel; strings.
- **Excluded:** API (S01).
- **Edge cases:** QR not scannable → manual key; code expired → retry message.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `TwoFactorSection.tsx` (+ enrolment, codes) | New | 160 |
| `MfaChallengePage.tsx` | New | 70 |
| Reauth dialog step | Modified | 40 |
| Grace banner, admin reset UI | New | 60 |
| Reset workflow API (requests, approval, 72 h job, cancel link, emails) | New | 120 |
| Hooks, strings | New | 50 |
| **Total** | | **~500** |

**6. Steps:** component tests → enrolment → challenge → reauth → banner/admin → E2E.

**7. Testing plan:** E2E — staff user enrols with a generated TOTP (test helper), signs out, signs in with code; uses a recovery code (email in Mailpit); after grace without 2FA, staff page shows 403 message; reset request without an identity-check method → 422; staff reset needs a second admin; reset takes effect only after 72 h (fake clock); "Cancel, this wasn't me" stops it and revokes sessions; admin-account reset notifies other admins; all steps audited; axe passes.

**8. Acceptance criteria:** enrolment, sign-in and recovery are usable and accessible.

**9. Dependencies:** S01, P1.1 web, P1.2 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.12-S03 — R2 outcome metrics

**1. Identity**
- **Feature:** a daily meaningful-activity flag per user from domain events (plus a redirect endpoint that counts official source/apply link clicks once per listing per day), account exclusions (staff, test, seeded, automated jobs), and the admin metrics page shows both monthly returning rates with cohort size and an "indicative" marker below 50 users.
- **Value:** SRS R2 gate; plan T3.

**2. Traceability:** SRS §7.4 R2 gate; plan T3 (metric on the admin page — **definition superseded by your decision**, D-040); P1.13 metrics registry.

**3. Scope**
- **Included:** `user_activity_days` gains `meaningful` bool (P1.13 table); `users.account_kind` `{ normal, staff, test, seeded }` (staff derived from roles at computation time; test/seeded set by seed scripts and an admin action — A-2); outbox handler subscribing to the listed domain events (post/comment/like/share created, message sent, connection requested/accepted, project created/updated/published, join request/invite accepted, opportunity saved/flagged, mentorship requested/responded, checklist progress, org post/submission/invite) → upsert `meaningful = true` for the actor's day in the reporting time zone (P1.13); events marked `actorKind = system` ignored; `GET /out/opportunities/:id?target=source|apply` → logs a meaningful action (once per user per listing per day, Redis key), then 302 to the official URL (validated against the listing; open-redirect safe); P1.8/P1.10/P2.7 links switched to the redirect for signed-in users; metrics: `returning.any` and `returning.meaningful` = |active(N) ∩ active(N+1)| / |active(N)| over the last two complete months, excluding non-normal accounts, with `cohortSize` and `indicative = cohortSize < 50`; trend for the last 6 months; `POST /admin/users/:id/mark-test-account { reason }` (admin, audited); the metrics and the Gate R2-B report show how many accounts were marked as test by hand in the measured period (A-2); admin metrics page tiles (P1.13) with the definition text; `docs/metrics.md` updated.
- **Excluded:** gate decisions (S11).
- **Edge cases:** user deleted in month N+1 → counted as not returning; reporting time zone boundaries (P1.13).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema changes (meaningful flag, account kind) | Modified | 30 |
| Meaningful-activity handler (event list) | New | 120 |
| Redirect endpoint + link switch | New/modified | 90 |
| Returning-rate computation + metrics entries | New | 100 |
| Dashboard tiles + strings | Modified | 60 |
| **Total** | | **~400** |

**6. Steps:** computation tests (fixtures across months) → handler → redirect → metrics → tiles.

**7. Testing plan:** meaningful flag set by each listed event, not by page loads; system-job actions ignored; staff/test/seeded excluded; redirect counts once per listing per day and refuses non-listing URLs; returning rate fixture (e.g. 100 active in N, 40 also in N+1 → 40%); cohort < 50 → indicative; both rates shown.

**8. Acceptance criteria:** the R2-B metric is computed exactly as defined, alongside the any-activity rate.

**9. Dependencies:** P1.13, P1.10, P2.x events. **Unresolved:** A-2.

**10. DoD:** global DoD + criteria; evidence `docs/launch/r2/metrics.md`; actual LOC recorded.

---

### PP2.12-S04 — Security automation for R2

**1. Identity**
- **Feature:** the P1.14 authorization inventory covers every R2 route and every socket event; ZAP baseline/authenticated scans include R2 surfaces; the dependency scan blocks on high/critical advisories; CSP and its hash check include new hosts (socket API, fonts).
- **Value:** plan T2, T4; your security decisions.

**2. Traceability:** SRS SEC-01, SEC-04, SEC-07; plan T2 (authz inventory to R2 routes and socket events), T4 (dependency scan clean).

**3. Scope**
- **Included:** `test/authz-matrix.ts` entries for all R2 routes (P2.1–P2.11) (test code); new `test/socket-authz.test.ts` (connect without token, wrong origin, reused token, events to other users' rooms, presence spoofing) (test code); `.zap/` contexts and authenticated scripts for messaging, organizations, mentors, resources, admin flags (config); CI job `deps-audit` (npm audit / OSV scanner with allow-list file requiring a reason and expiry per entry) failing on high/critical; CSP update for `wss://api.<domain>` (P2.3) and self-hosted fonts verified by the hash check; `docs/launch/r2/security-automation.md`.
- **Excluded:** manual review (S06).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| ZAP contexts/scripts for R2 | New/modified | 110 |
| `deps-audit` CI job + allow-list check | New | 80 |
| CSP config updates | Modified | 30 |
| Socket test harness helpers (shared, production-safe) | New | 80 |
| Authz/socket tests | Tests | 0 (tooling) |
| **Total** | | **~300** |

**6. Steps:** fill matrix → socket tests → ZAP contexts → deps audit → CSP.

**7. Testing plan:** inventory fails when an R2 route lacks an entry; socket authz tests pass; ZAP reports for R2; deps job fails on a planted vulnerable version; allow-list entries need reason and expiry.

**8. Acceptance criteria:** every R2 route and socket event has an authorization expectation; automated scans cover R2.

**9. Dependencies:** P1.14-S03, P2.3. **Unresolved:** none.

**10. DoD:** global DoD + criteria; evidence file; actual LOC recorded. *(Below 300 LOC range floor at ~300 because most work is test code.)*

---

### PP2.12-S05 — R2 performance campaign (mixed)

- **Deliverables:** k6 scenarios (tooling): `load/sockets.js` (1,000 connected sockets, message fan-out p95 < 1 s), `load/digest-burst.js` (seeded pilot users in Addis Ababa; daily digest at 08:00 finishes within 30 minutes; API p95 unchanged), `load/r2-api.js` (org page, mentor directory, personalized opportunities, resources: p95 < 500 ms), `load/clamav-burst.js` (200 attachment uploads scanned within 10 minutes; assertion that no attachment becomes deliverable before `clean`), background-job impact run (phrase-list re-scan + 15-minute reminder job running during API load: p95 within budget); Lighthouse CI profile "slow-3G, mid-range Android" for new pages (messages, organization, mentors, resources); size-limit entry for the Ethiopic font subset ≤ 100 KB; seed extension for R2 data (conversations, orgs, mentors).
- **Code (~80 LOC):** Lighthouse profile config, size-limit entry, campaign workflow; scale script reused (P1.14).
- **Owner:** Technical lead (campaign), Developer (fixes), Founder (cost approval).
- **Effort (estimate):** ~5 pd + fixes.
- **Pass/fail:** **pass** = all thresholds met (or a founder-accepted performance exception with reason and fix date — not allowed for "no unscanned delivery", which is a security item); **fail** = any threshold missed without an accepted exception → attachments flag (ClamAV) and affected features stay off at R2-A.
- **Evidence:** `docs/launch/r2/performance.md` (results, dates, cost of scaled staging).
- **Dependencies:** P1.14-S02 (toolkit, scale script), S04, P2.3, P2.4, P2.2.

---

## 5. Readiness slices

### PP2.12-S06 — Security review and external pen test (R2 scope)

- **Deliverable:** internal structured review (Claude Code `/security-review` + checklist) of R2 surfaces (realtime/socket tokens, messaging and reports, attachments/ClamAV, Google OIDC, 2FA, organizations incl. verification evidence, mentors incl. contact sharing, flags admin, translator role); scoped external pen test (realtime/messaging, attachments/ClamAV, Google OIDC, organization verification); findings in `docs/security/r2-review.md` with severity, owner, due date, status and retest result.
- **Findings rules:** critical/high fixed (or feature turned off) before the relevant gate; mediums tracked with owner and due date; lows backlog; every fixed critical/high retested.
- **Owner:** Technical lead; External security tester; Founder (budget, acceptances of mediums).
- **Effort (estimate):** internal 4–6 pd; fixes 1–2 pd+; external per quote (PM0.4-S20).
- **Pass/fail:** **R2-A** — internal review and scans complete, no open critical/high. **R2-B and before any wider expansion** (beyond pilot cohorts, `lang_am_public`, broad public organization pages) — external test complete with no open critical/high; if no budget, recorded as a non-waivable blocker in `r2-gate.md`.
- **Evidence:** `docs/launch/r2/security-review.md`.
- **Dependencies:** S04; PM0.4-S20.

### PP2.12-S07 — Privacy, legal and localization readiness

- **Deliverable:** data inventory updated for all R2 tables (messages, attachments, signals, sessions, banned identities, orgs, mentors, contacts, resources progress, translation feedback, MFA); Privacy Notice items from P2.2–P2.11 published (digests, email log, suppression hashes, message retention and erasure, report context, Google data, sessions list, ban list, org verification evidence, mentorship retention and contact sharing, resource disclaimers, analytics); legal documents per flag — partner submission terms (PM0.4-S14) before `org_opportunity_submissions`; Amharic legal note/versions (PM0.4-S19) before `lang_am`; counsel items status (S15, S17, S18); Google OIDC verified on staging with real credentials (P2.5 DoD) before `google_sign_in`; P2.11 S05 pass result before `lang_am`; Amharic scam list sign-off before enabling it.
- **Owner:** Founder with Counsel; Technical lead (inventory, OIDC check); Translators (l10n result).
- **Effort (estimate):** 3–5 pd.
- **Pass/fail:** **global** — inventory and Privacy Notice updates published (R2-A global blocker); **per flag** — each listed prerequisite done, otherwise that flag stays off.
- **Evidence:** `docs/launch/r2/privacy-legal-l10n.md`.

### PP2.12-S08 — Operations readiness

- **Deliverable:** backup/restore drill re-run with R2 data (RPO < 24 h, RTO < 8 h); each R2 flag's kill switch/flag-off tested in staging (feature hidden, no errors, logged); incident contact and on-call rota for the pilot (names/roles, hours, escalation) in `docs/runbooks/r2-oncall.md`; support channel for pilot users (in-app help link + email address) with response targets: first response within 2 business days, and **within 1 business day for safety reports** (scam, account takeover, harassment) (A-3); rollback note per flag in `r2-gate.md`; staffing confirmed (moderators, curators, translators, platform admins — all with 2FA).
- **Owner:** Technical lead; Founder.
- **Effort (estimate):** 3–4 pd.
- **Pass/fail:** **global** — restore drill passes (R2-A global blocker); **required** — kill-switch tests, on-call rota, support channel and rollback notes present; a flag without a tested off path stays off.
- **Evidence:** `docs/launch/r2/operations.md`.

### PP2.12-S09 — Accessibility and usability check of R2 surfaces

- **Deliverable:** NVDA + TalkBack, keyboard-only and 200% zoom checks on messaging, attachments, organizations, mentors, resources, notification settings, 2FA flows and the language switcher (incl. `am`); issues logged with severity; blockers fixed.
- **Owner:** Designer/UX lead, Developer.
- **Effort (estimate):** 2–3 pd.
- **Pass/fail:** **pass** = no blocker open; majors fixed or scheduled with a fix date (usability exception allowed). Gates only the affected feature's flag.
- **Evidence:** `docs/launch/r2/accessibility.md`.

### PP2.12-S10 — Gate R2-A (readiness) and flag rollout

- **Deliverable:** `docs/launch/r2-gate.md` Gate R2-A section, founder-signed and dated.
- **Global blockers (any open → no R2 flag is enabled):**
  - [ ] No open critical/high security findings (S06, S04)
  - [ ] Staff 2FA enforced for all staff roles (S01, S02)
  - [ ] Backup/restore drill passed (S08)
  - [ ] Privacy Notice and data-inventory updates published (S07)
- **Required for all:**
  - [ ] All R2 acceptance tests and E2E green (UC-04, UC-06, UC-07, messaging, UC-08 message variant)
  - [ ] Authz inventory incl. socket events complete (S04); dependency scan clean (S04)
  - [ ] Incident contact + on-call rota; support channel with response target (S08)
  - [ ] Rollback note per flag (S08)
- **Per-flag prerequisites (failing item keeps only that flag off):**

  | Flag | Prerequisites |
  |---|---|
  | `messaging`, `message_attachments`, `scam_warnings` | Socket performance (S05); ClamAV burst + no unscanned delivery (S05) for attachments; Amharic scam list sign-off for `am` list |
  | `google_sign_in` | Staging verification with real Google credentials (S07) |
  | `organizations`, `org_opportunity_submissions`, `sponsored_labels` | Partner submission terms published (S07) for submissions |
  | `mentors` | Coordination channels tested; `messaging` aligned for cohorts (P2.9 warning) |
  | `lang_am` / `lang_am_public` | P2.11 S05 passed; Amharic legal note/versions (S07); `lang_am_public` also needs the external pen test (S06) |
  | All other R2 flags | Kill-switch test (S08), accessibility (S09), performance (S05) for their surfaces |

- **Rollout log:** each flag enabled for pilot cohorts with date, enabling admin and rollback note.
- **Exception rule:** security, privacy and legal items can't be waived; usability or performance items may be accepted with reason and fix date.
- **Owner:** Founder (sign-off), Technical lead (evidence).
- **Effort (estimate):** 1–2 pd.
- **Dependencies:** S01–S09.

### PP2.12-S11 — Gate R2-B (outcome)

- **Deliverable:** `docs/launch/r2-gate.md` Gate R2-B section, founder-signed and dated, measured after at least 2 full months of pilot use.
- **Checklist:**
  - [ ] Meaningful monthly returning rate ≥ 40% (S03), with cohort size shown (indicative if < 50 users) and the number of accounts marked as test by hand in the period
  - [ ] No open critical/high security issues; external pen test complete with critical/high retested (S06)
  - [ ] Mediums tracked with owner and due date
- **If R2-B fails:** the founder chooses **extend the pilot**, **revise and re-measure**, or **pause**, recorded with the reason in `r2-gate.md` and as a §13.4 decision-log row.
- **Owner:** Founder.
- **Effort (estimate):** ~1 pd.
- **Dependencies:** S03, S06, S10, ≥ 2 months of pilot data.

---

## 6. Dependency graph and order

```
S01 ──▶ S02 ─────────────────────────────┐
S03 ─────────────────────────────────────┤
S04 ──▶ S05 ─────────────────────────────┤
  └──▶ S06 (internal) ───────────────────┼──▶ S10 (Gate R2-A) ──▶ pilot ≥ 2 months ──▶ S11 (Gate R2-B)
S07, S08, S09 ───────────────────────────┘                          S06 (external) ──┘
```

**Order:** S01, S03, S04 in parallel → S02, S05, S06 (internal), S07, S08, S09 → S10 → pilot → S06 external → S11.

---

## 7. Traceability matrix

| Item | Slice(s) |
|---|---|
| Plan T1 (re-run perf, a11y, security; k6 messaging) | S05, S06, S09 |
| Plan T2 (authz inventory R2 routes + socket events) | S04 |
| Plan T3 (returning-user metric) | S03 (definition per D-040) |
| Plan T4 (close critical/high; dependency scan) | S04, S06 |
| Plan T5 (enable R2 flags for pilot users) | S10 |
| SRS R2 gate (40% returning; no open critical security) | S03, S06, S11 |
| D-007 staff 2FA | S01, S02, S10 |
| PERF-01/02/04 on R2 | S05 |
| SEC-01–08 on R2 | S01, S04, S06 |
| PRIV-01/03 | S07, S08 |
| ACC-A-01 | S09 |
| L10N-01 (R2) | S07, S10 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `MfaService`, staff 2FA enforcement | S01 | All later staff features; P3.x |
| Meaningful-activity flag + returning metrics | S03 | R3 gate (P3.16), product analytics |
| Outbound link redirect (`/out/opportunities/:id`) | S03 | Later outbound links (resources, challenges) |
| Socket authz tests, `deps-audit` | S04 | All later phases |
| Two-gate template (readiness + outcome) | S10, S11 | P3.16 (R3 gate) |

**Boundary with R3:** R3 phases start only after Gate R2-B passes or the founder records "extend/revise" with a plan; the gate template and evidence structure carry over to P3.16.

---

## 9. Budget summary

| Slice | Type | Estimate |
|---|---|---|
| S01 | Code | ~420 LOC |
| S02 | Code | ~500 LOC |
| S03 | Code | ~400 LOC |
| S04 | Code | ~300 LOC (mostly tests excluded) |
| S05 | Mixed | ~80 LOC + tooling + ~5 pd |
| S06 | Readiness | 5–8 pd + external |
| S07 | Readiness | 3–5 pd |
| S08 | Readiness | 3–4 pd |
| S09 | Readiness | 2–3 pd |
| S10 | Readiness | 1–2 pd |
| S11 | Readiness | ~1 pd |
| **Totals** | | **~1,700 production LOC; ~20–29 pd** + external pen test |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: two gates (R2-A readiness → enable flags; R2-B outcome after ≥ 2 months) with the P1.14 template and exception rule.
- D-b: meaningful returning-rate definition, action list incl. official-link clicks, exclusions, both rates shown, cohort size and "indicative" under 50, R2-B uses meaningful only, failure options recorded.
- D-c: staff TOTP 2FA details (encryption, hashing, drift, replay, lockout, emails, admin reset rules, recovery codes), optional for members.
- D-d: security review scope, findings rules, external test timing (before R2-B or wider expansion), retests, budget blocker rule.
- D-e: performance additions (ClamAV burst, background jobs, slow-3G mid-range Android, font ≤ 100 KB).
- D-f: global blockers vs feature-specific items; kill-switch tests, on-call, support channel, rollback notes.
- D-g: pen-test quotes (P1.14 vendor first + one alternative), no estimated cost until quotes, blocker if no budget.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-040 to D-044. **M0.4:** PM0.4-S20 (R2 external pen test).

**Assumptions (please confirm or correct):**
- **A-1 (confirmed with safeguards):** a password reset never disables 2FA; an admin checks identity manually (video call matching the profile, or details only the owner would know — never just email access); the reset takes effect after 72 hours with a notice email and "Cancel, this wasn't me"; staff accounts need a second admin's approval; every step audited.
- **A-2 (confirmed, extended):** seed scripts mark test/seed accounts; admins can mark test accounts (audited, with reason); the R2-B report shows how many were marked by hand.
- **A-3 (confirmed, extended):** first response within 2 business days; safety reports (scam, account takeover, harassment) within 1 business day.
- **A-4 (confirmed):** S04 at ~300 LOC because the authz and socket work is test code.

**Founder / counsel actions:** pen-test quotes and booking (PM0.4-S20); on-call rota and support channel; staffing of moderators/curators/translators; R2-B decision when measured.

**Risks:**
- **R-1:** small pilot cohort makes the 40% metric noisy — shown as indicative under 50 users.
- **R-2:** pen-test budget or lead time delays R2-B and wider expansion — recorded as a blocker.
- **R-3:** staff resistance to 2FA — 7-day grace and clear banner.

**Gaps:** none within R2 scope.

**Unresolved questions:** none. A-1 to A-4 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T5 mapped | Yes (§7) |
| SRS R2 gate covered | Yes (S03, S06, S11) |
| Deferred items from earlier phases covered | Yes (§1 table) |
| Your decisions D-a to D-g reflected | Yes |
| Decision log and M0.4 updated | Yes (D-040 – D-044; PM0.4-S20) |
| Code slices sized; readiness slices have owner, pass/fail, evidence | Yes |
| Gate slices list evidence with checkboxes and exception rule | Yes (S10, S11) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes |
