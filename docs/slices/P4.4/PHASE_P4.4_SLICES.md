# Phase P4.4 — Investor introductions: implementation, readiness and planned slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §8 "P4.4 — Investor introductions" **[BLOCKED BY DECISION: written legal advice + ECMA authorization or a licensed partner (LEG-02, C-4, SUP-06)]**; R4 gate ("written legal advice and a licensed partner (LEG-02) for investor features").
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026), SUP-06, LEG-02, C-4, PRF-10, PRJ-15.
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.16/`, `P4.1/` – `P4.3/` (planned, **not built**).
**Slice ID format:** `PP4.4-Sxx`.
**Format:** mixed — S01 is a small code/tooling slice that is safe to build now; S02 is a readiness slice; **S03–S08 are planned, not built**, with build triggers (as in P3.7 payments).
**Status:** planning only. No code has been written.

---

## 1. Phase P4.4 scope summary

**Objective (from the plan, refined by your decisions):** keep AyoungVest provably free of investment features while blocked — a guard suite, an automatic re-lock if legal approval lapses, and a legal-readiness document reviewed every 6 months — and design, but not build, a partner-led introduction model: partner-vetted investors, project opt-in, owner approval per request, view-only expiring packages, and a hand-off to the licensed partner who handles any regulated activity off-platform.

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P2.1 | `investor_intros` locked; unlock migration must reference a signed legal approval (CI rule) | S01 |
| P3.7 | `payments` and paid sponsorship locked (D-6, LEG-07) | S01 (guard) |
| P3.15 / P2.4 | LEG-02 investment-term detector | S01 (guard), S05 |
| P3.6 | Verification badge types | S03 |
| P2.8 | `investor_firm` organisation type | S03 |
| P1.6 / P1.11 | IP notice; report reasons | S05, S06 |
| P3.2 | Lab documents and authorship | S05 |

**Requirements covered:** SUP-06 (lock now; model designed), LEG-02, C-4, PRJ-15 (no transaction features), PRF-10 (badge design).

**Your decisions for this phase (2026-10-19):**

- **Approach:** build only the guards and readiness now; everything else planned, not built. **The guard tests also check that the LEG-02 investment-term detector and the paid-sponsorship lock stay active, and that no API route, job or UI string offers equity, returns or valuations.** **The M0.4 item records the questions for counsel:** whether connecting founders and investors without handling money still needs ECMA authorization, the licensed-partner options in Ethiopia, and data-sharing limits. **Any build trigger requires written legal advice plus founder sign-off, recorded in the decision log.**
- **Investors (when approved):** only investors onboarded and vetted by the licensed partner (KYC by the partner), with an "Investor — verified via <partner>" badge; AyoungVest never vets investors itself or handles investor money or documents; `investor_firm` members still need the partner's vetting. **The badge shows the partner's name and the vetting date and is removed automatically if the partner revokes it or the partnership ends.** **Only the partner's yes/no result and a reference ID are stored, never KYC documents.** **Founders can report an investor (P1.11 reason "Investor misconduct"); reports are shared with the partner per the partnership agreement (counsel to define).**
- **Data shared:** projects opt in with `open_to_investor_intros` (off by default; owner or admins with all-member notice); each request shows the investor and message to the owner, who approves or declines; nothing beyond the public page is shared until approval, then only a package the owner picks (summary, team names, chosen Lab documents); no financial projections, valuations or offering terms ever generated or sent by AyoungVest or the Mentor. **Lab documents authored by other members only with each author's in-app consent.** **The P1.6 IP notice is shown before sending a package.** **Packages are view-only through a signed link, logged per view, expire after 30 days and can be revoked by the owner at any time.** **Investors accept a confidentiality notice before viewing (wording from counsel and the partner).** **The LEG-02 detector runs on investor messages and package text.**
- **Build triggers:** all of written legal advice approving the model (filed in `docs/legal/`), a signed licensed-partner agreement or ECMA authorization, the partner's hand-off spec, a privacy impact review, founder decision in the decision log, and the unlock migration referencing the signed approval. **Also an external security review of the partner hand-off design (before build), and updated Terms and Privacy Notice drafts approved by counsel.** **If the legal advice or partner agreement is withdrawn or expires, the flag locks again automatically through a scheduled check, and the founder is alerted.** **The legal readiness document is reviewed every 6 months, even while blocked.**

**Out of scope (permanently, LEG-02/PRJ-15):** transactions, pricing, valuations, payments, securities, escrow, returns.

---

## 2. Decomposition principles and methodology

**S01 (mixed):** production code for approval records and re-lock plus CI tooling; LOC methodology unchanged (test suites and scanners are tooling).

**S02 (readiness):** owner, pass/fail, evidence.

**S03–S08 (planned, not built):** scope, estimated LOC, dependencies and build trigger only; each will get full 10-part specifications when triggered.

---

## 3. Slice overview

| Slice ID | Type | Feature / deliverable | Dependencies | Estimate | Main deliverable |
|---|---|---|---|---|---|
| PP4.4-S01 | Mixed (build now) | Investment-feature guards and automatic re-lock | P2.1, P3.7, P3.15 | ~260 LOC + tooling | Guard suite (routes, jobs, strings, detector, locks), legal-approval records with expiry/withdrawal, daily re-lock job with founder alert, 6-month review reminder. |
| PP4.4-S02 | Readiness (now) | Legal readiness document and counsel questions | M0.4 | ~1–2 pd + counsel | `docs/legal/investor-intros-readiness.md`, PM0.4-S41, 6-monthly reviews. |
| PP4.4-S03 | Planned, not built | Partner-vetted investor badge | P3.6, P2.8 | ~400 LOC (est.) | Badge with partner name/date, yes/no + reference only, auto-removal. |
| PP4.4-S04 | Planned, not built | Project opt-in and introduction requests | S03, P1.6 | ~450 LOC (est.) | `open_to_investor_intros`, requests, owner approve/decline, notices, audit. |
| PP4.4-S05 | Planned, not built | Owner-approved packages | S04, P3.2 | ~480 LOC (est.) | Package builder, author consent, IP notice, confidentiality acceptance, signed view-only links, view log, 30-day expiry, revoke, detector. |
| PP4.4-S06 | Planned, not built | Partner hand-off and investor reports | S04, partner spec | ~400 LOC (est.) | Partner adapter (spec-dependent), "Investor misconduct" reports shared per agreement, partner revocation sync. |
| PP4.4-S07 | Planned, not built | Web: opt-in, requests, packages, badge | S03–S06 | ~480 LOC (est.) | Settings, request inbox, package picker, viewer, badge display. |
| PP4.4-S08 | Planned, not built | Legal copy and policy updates | S02 | content | Terms, Privacy Notice, confidentiality notice, in-app disclaimers (counsel). |

---

## 4. Shared definitions

- `legal_approvals` (seeded from `docs/legal/approvals/<flag>.json` at deploy): `flag_key`, `approval_doc_path`, `approved_at`, `valid_until?`, `partner_agreement_ref?`, `partner_agreement_valid_until?`, `withdrawn_at?`, `last_reviewed_at`.
- Denylist for the string/route guard (`tools/guards/investment-terms.json`): English, Amharic and Oromo terms for equity, shares, valuation, returns/ROI, dividends, "invest now", securities, escrow (from the P2.11/P3.9 glossaries), with legal and disclaimer texts allowed only through an explicit allow-list file (`tools/guards/investment-terms.allowlist.json`), where each entry has a reason and changes require review (CODEOWNERS: founder/technical lead) — A-2.
- `legal_approvals` covers both locked features: `investor_intros` and `payments` (the latter including the paid-sponsorship review) — A-1.

---

## 5. Slice specifications

### PP4.4-S01 — Investment-feature guards and automatic re-lock (build now)

**1. Identity**
- **Feature:** CI guards prove that no investment features exist — no API route, job or UI string offers equity, returns or valuations; `investor_intros`, `payments` and paid sponsorship remain locked; the LEG-02 detector is active — and a scheduled check re-locks a flag automatically if its legal approval or partner agreement is withdrawn or expires, alerting the founder; a 6-month reminder prompts the readiness review.
- **Value:** C-4, LEG-02, SUP-06 enforced continuously.

**2. Traceability:** SRS SUP-06, LEG-02, C-4, PRJ-15; P2.1 locked flags; P3.7 locks; P3.15 detector.

**3. Scope**
- **Included:** `tools/guards/no-investment-features.ts` (CI): scans route table (`/api/v1` route list export), BullMQ job names, i18n files (en/am/om) against the denylist with allowlist; asserts `investor_intros`, `payments` and the paid-sponsorship lock are locked unless a valid `legal_approvals` record exists; asserts the investment-term detector is registered in the moderation pipeline and the P3.15 numeric guard; fails the build with the offending item; `legal_approvals` table + loader (A-1); daily job `legal-approvals.check`: approval or partner agreement past `valid_until` or `withdrawn_at` set → flag set to locked + off (audited), founder alerted (email + admin banner), decision-log queue item; 6-month reminder job from `last_reviewed_at` → founder task "Review investor-intros readiness"; admin read-only view of approval status.
- **Excluded:** any investor feature.
- **Edge cases:** legitimate words in user content (e.g. "share a post") — guard only scans product strings/routes, with the allowlist for "share" in non-financial contexts.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `legal_approvals` migration + loader | New | 70 |
| Re-lock job + alert + audit | New | 90 |
| 6-month reminder job | New | 40 |
| Admin read-only status | New | 60 |
| Guard scanner + denylist (tooling, excl.) | — | — |
| **Total** | | **~260** (+ tooling) |

**6. Steps:** scanner fixtures → scanner in CI → approvals table → re-lock job → reminder → admin view.

**7. Testing plan:** fixture route `/invest` → CI fails; i18n string "expected returns" (en/am/om) → fails; disclaimer in the allow-list with a reason → passes; allow-list entry without a reason → fails; `payments` approval lapsed (incl. sponsorship review) → re-locked; detector unregistered → fails; locked flag enabled without approval → fails; approval `valid_until` passed → job locks the flag, founder alerted, audited; withdrawn → locked; reminder fires at 6 months.

**8. Acceptance criteria:** investment features can't appear, and approval lapses re-lock automatically.

**9. Dependencies:** P2.1, P3.7, P3.15, P2.4. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP4.4-S02 — Legal readiness document and counsel questions (readiness, now)

- **Deliverables:** `docs/legal/investor-intros-readiness.md` listing every build trigger (§1) with status, owner and evidence; counsel questions (ECMA authorization for introductions without money handling; licensed-partner options in Ethiopia; data-sharing limits; confidentiality wording; report sharing with the partner); review log every 6 months (date, changes in ECMA rules, decision); link from the locked flag's admin display.
- **Owner:** Founder; Counsel.
- **Effort:** ~1–2 pd founder + counsel per PM0.4-S41.
- **Pass/fail:** document exists and is linked; each 6-month review recorded. Build triggers stay unmet until all items have evidence.
- **Evidence:** the readiness document; PM0.4-S41.

---

### PP4.4-S03 — Partner-vetted investor badge (planned, not built)
- **Scope:** "Investor — verified via <partner>" badge (P3.6 badge type) with partner name and vetting date; store only partner yes/no + reference ID; automatic removal on partner revocation or partnership end; `investor_firm` members still need partner vetting.
- **Est.:** ~400 LOC. **Dependencies:** P3.6, P2.8, S06 (partner sync).
- **Build trigger:** all §1 build triggers met and recorded.

### PP4.4-S04 — Project opt-in and introduction requests (planned, not built)
- **Scope:** `open_to_investor_intros` (off by default; owner or admins, all-member notice); `investor_intro_requests` (`id`, `investor_id`, `project_id`, `message`, `status`, `partner_ref?`); owner approves/declines; LEG-02 detector on messages; audit of every step; no transaction, pricing or valuation fields.
- **Est.:** ~450 LOC. **Dependencies:** S03, P1.6, P1.2.
- **Build trigger:** as S03.

### PP4.4-S05 — Owner-approved packages (planned, not built)
- **Scope:** owner picks summary, team names and Lab documents; other authors' documents only with each author's in-app consent; P1.6 IP notice before sending; investor accepts the confidentiality notice and is told before viewing that views are logged and visible to the project owner; view-only signed link, per-view log (visible to the owner; kept for the package's life + 12 months), 30-day expiry, owner revoke any time; LEG-02 detector on package text; Mentor never generates projections, valuations or offering terms.
- **Est.:** ~480 LOC. **Dependencies:** S04, P3.2.
- **Build trigger:** as S03.

### PP4.4-S06 — Partner hand-off and investor reports (planned, not built)
- **Scope:** partner adapter per the partner's spec (request hand-off, vetting results, revocations); P1.11 report reason "Investor misconduct" shared with the partner per the agreement; partnership end → badges removed, open requests closed.
- **Est.:** ~400 LOC (depends on spec). **Dependencies:** S04, partner spec, PM0.4-S41.
- **Build trigger:** as S03 + partner hand-off spec + external security review of the design.

### PP4.4-S07 — Web: opt-in, requests, packages, badge (planned, not built)
- **Scope:** project settings toggle with notice; request inbox for owners; package picker with author-consent states and IP notice; investor viewer with confidentiality acceptance; badge display.
- **Est.:** ~480 LOC. **Dependencies:** S03–S06.
- **Build trigger:** as S03.

### PP4.4-S08 — Legal copy and policy updates (planned, not built)
- **Scope:** Terms and Privacy Notice drafts approved by counsel; confidentiality notice (counsel + partner); in-app disclaimers ("AyoungVest doesn't offer investments; regulated activity is handled by <partner>").
- **Dependencies:** S02, counsel.
- **Build trigger:** required **before** S03–S07 build starts.

---

## 6. Dependency graph and order

```
Now:      S01 (build) ‖ S02 (readiness)
Blocked:  S08 ──▶ S03 ──▶ S04 ──▶ S05 ──┐
                          └────▶ S06 ──┼──▶ S07
```

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Status |
|---|---|---|
| SUP-06 (lock now; model later) | S01, S03–S07 | Lock built; model planned |
| LEG-02 / C-4 / PRJ-15 | S01, S05 | Built (guards); planned (detector on packages) |
| PRF-10 (investor badge) | S03 | Planned |

| Plan task (after approval) | Slice(s) |
|---|---|
| Data model | S04 |
| Opt-in settings | S04, S07 |
| Request flow | S04, S07 |
| Partner hand-off | S06 |
| Legal copy | S08 |
| Audit | S04, S05 |
| Absence-of-transaction tests | S01 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `legal_approvals` + re-lock job | S01 | `investor_intros`, `payments` (A-1) |
| No-investment-features CI guard | S01 | Every future phase |

---

## 9. LOC and effort summary

| Slice | Estimate | Status |
|---|---|---|
| S01 | ~260 LOC + tooling | Build now (mixed; below 300 because the rest is tooling) |
| S02 | ~1–2 pd + counsel | Now |
| S03–S07 | ~2,210 LOC (est.) | Planned, not built |
| S08 | content | Planned, before S03 |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: guards and readiness built now; features planned; guard scope incl. detector and sponsorship lock; counsel questions; triggers need legal advice + founder sign-off.
- D-b: partner-vetted investors only; badge with partner and date, auto-removal; no KYC documents; investor misconduct reports.
- D-c: owner-approved packages with author consent, IP notice, confidentiality, signed view-only links, 30-day expiry, revocation, detector.
- D-d: build triggers incl. security review and counsel-approved Terms/Privacy drafts; automatic re-lock on lapse; 6-monthly review.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-137 to D-141.

**M0.4 list:** new PM0.4-S41 (investor introductions: legal advice, ECMA question, licensed-partner search, data-sharing limits).

**Assumptions — answered by you (2026-10-19):**
- **A-1 (confirmed):** the approval record and automatic re-lock apply to both locked features — `investor_intros` and `payments`, **including the paid-sponsorship review for payments**.
- **A-2 (confirmed, extended):** the guard scans product code and strings only (routes, jobs, i18n files, Mentor prompts), not user content; **legal and disclaimer texts are allowed through an explicit allow-list file; each entry needs a reason and changes need review.**
- **A-3 (confirmed):** the 6-month reminder goes to the founder by email and admin task; the outcome is written into the readiness document.
- **A-4 (confirmed, extended):** package view logs are visible to the project owner and kept for the package's life plus 12 months; **the investor is told before viewing that views are logged and visible to the owner.**

**Unresolved questions:** none.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan items mapped (lock now; tasks after approval) | Yes (§7) |
| Blocked status respected (no investor features built) | Yes |
| Your decisions D-a to D-d reflected | Yes |
| Decision log updated | Yes (D-137 – D-141) |
| M0.4 list updated | Yes (S41) |
| Build triggers explicit | Yes |
| No scope leakage | Yes; transactions permanently excluded |
