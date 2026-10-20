# Phase P3.6 — Verification badges and organization reports: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "P3.6 — Verification badges and organization reports" (tasks T1–T6), §13.3 Q-19.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.5/` (planned, **not built**).
**Slice ID format:** `PP3.6-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P3.6 scope summary

**Objective (from the plan, refined by your decisions):** optional "Identity verified" badges for members (checked in a booked, unrecorded video call against a government ID that is never stored) and organization badges derived from P2.8 verification, rendered separately from project status; organization admins get privacy-preserving reach reports (fixed periods, groups below 10 suppressed) built on cookie-less, daily-salted view counts.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| PRF-10 | "Support optional identity and organization verification badges, shown separately from any project status." | S01, S02, S05 |
| ORG-03 | "Give organization admins a report of reach and engagement for their listings and challenges, without exposing personal data beyond what users made visible." | S03, S04, S05 |
| PRJ-14 | Projects never get badges | S01 |
| PRIV-01/02 | View-tracking minimization; evidence handling | S02, S03 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P2.8 | Organization verification (D-019), revocation, 12-month review | S01 |
| P2.12 | Opportunity apply/source redirect endpoint (`/out/opportunities/:id`) | S04 |
| P3.3 | Challenge submission counts; consented public results | S04 |
| P1.12 | Export/erase adapters; audit retention | S02 |
| P1.13 | Suppression pattern | S04 |
| P3.5 | `escapeSpreadsheetCell` for CSV exports | S04 |
| P2.9 | Booking pattern (proposed times, dual time zones) | S02 |

**Your decisions for this phase (2026-10-19):**

- **Identity badges:** any verified member may request. A trained admin checks identity in a short **video call** against a government ID shown on camera; **the ID is never uploaded or stored**; only method, date, admin and the confirmed name are recorded (audited). **The call is never recorded, and admins must not screenshot or note the ID number** (stated in the admin checklist and on the request screen). **Calls are booked through the platform**, with no personal contacts exchanged. Badge text **"Identity verified"** (the name matches a government ID; not an endorsement). Expires after **24 months** (config); a profile name change removes the badge until re-verified; revocable with reason. **1 open request per user; 1 retry 30 days after a decline.** Badge wording and method on the counsel list. Backlog: Ethiopia's **Fayda** national digital ID as a future method, subject to legal review and an official integration.
- **Organization badges:** P2.8 remains the only org verification path; verified orgs are migrated into badge rows (**idempotent, audited**; revoked or expired verifications get no badge); the badge replaces the R2 text line; the tooltip shows the method in plain words ("Verified by official domain email" / "Verified by registration document") and the date — never evidence details; P2.8 revocation revokes the badge; **if the 12-month review is more than 90 days overdue, the badge shows "Verification review pending" publicly** but isn't removed automatically.
- **Org reports:** views, **daily unique viewers** (summed per period as viewer-days, labelled as such), saves, **apply link clicks** (from the redirect endpoint), challenge submission counts and follower growth — **never tracker data** (P3.4 stands). Any number or breakdown below 10 shown as "<10"; **fixed weekly or monthly periods only** (no custom ranges) and no filters that narrow a group below 10, to prevent subtraction tricks; CSV exports follow the same rules; aggregates only; identities only where users made them public (consented challenge results).
- **View tracking:** server-side on detail GETs for opportunities, challenges and organization pages; deduped per viewer per day in Redis using a hash of the user id, or for visitors IP + user agent hashed with a **daily rotating salt** (never stored raw); excluded: bots, staff, the org's own admins, previews/prefetch, and visits with **Global Privacy Control or Do Not Track** headers; only counts per item per day are stored (no referrer, location or device details); daily flush into `content_views`; purged after 13 months; Privacy Notice updated; **counsel to confirm no consent banner is needed** for this cookie-less approach.

**Out of scope:** Fayda integration (backlog); badges for projects (never, PRJ-14); per-person analytics for organizations; paid analytics tiers (P3.7).

**Phase dependants:** P3.7 (paid tiers may extend reports — never with personal data), P3.11 (AI may mention verification status), R3 gate.

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Badge model and org migration → identity verification flow → view tracking → org reports → web. TDD: DTO allow-list (projects never badged), suppression and period tests, schema test for no personal identifiers, salt rotation tests, exclusion tests.

**LOC methodology:** unchanged. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP3.6-S01 | Badge model and organization badge migration | P2.8 | ~400 | Migration, badge domain, idempotent audited org migration, P2.8 sync (revoke, review pending), badge projection in DTOs, PRJ-14 test. |
| PP3.6-S02 | Identity verification flow | S01, P2.9 | ~480 | Requests (limits), platform booking, admin checklist, approve/decline/revoke, expiry, name-change removal, audit, privacy. |
| PP3.6-S03 | View tracking | P1.10, P3.3, P2.8 | ~400 | Server-side recorder, daily-salted dedupe, exclusions (bots, staff, org admins, prefetch, GPC/DNT), daily flush, 13-month purge. |
| PP3.6-S04 | Organization reports | S03, P2.12, P3.3 | ~420 | Fixed-period report query, metrics, "<10" suppression, no narrowing filters, CSV export, own-org access, schema test. |
| PP3.6-S05 | Web badges, verification and reports | S01–S04 | ~490 | `VerificationBadge` everywhere, `RequestVerificationPage`, `AdminVerificationQueuePage`, `OrgReportsPage`. |

---

## 4. Shared definitions

**Data model (`p3_6_verification_reports`):**
- `verification_badges`: `id`, `subject_type` `{ user, organization }`, `subject_id`, `kind` `{ identity, organization }`, `method` `{ video_id_check, domain_email, registration_document }`, `confirmed_name?` (identity), `verified_by`, `verified_at`, `expires_at?`, `revoked_at?`, `revoked_reason?`, `source_ref?` (P2.8 request id); unique active badge per subject+kind.
- `identity_verification_requests`: `id`, `user_id`, `status` `{ pending, scheduled, approved, declined, cancelled }`, `proposed_slots` Json, `scheduled_at?`, `call_link?` (platform-generated, A-1), `admin_id?`, `decision_reason?`, `retry_after?`, timestamps.
- `content_views`: (`target_type` `{ opportunity, challenge, organization }`, `target_id`, `day`) PK, `views`, `viewer_days`.

**Error codes:** `409 REQUEST_ALREADY_OPEN`, `409 RETRY_TOO_SOON`, `403 FORBIDDEN_ROLE`, `422 VALIDATION_FAILED`, `422 PERIOD_NOT_ALLOWED`.

**Badge display rule:** active (not revoked, not expired) badges render via `VerificationBadge`; projects have no badge field (DTO allow-list); org badge with review > 90 days overdue → variant "Verification review pending".

---

## 5. Detailed slice specifications

### PP3.6-S01 — Badge model and organization badge migration

**1. Identity**
- **Feature:** badge rows for users and organizations; an idempotent, audited migration creating organization badges from P2.8 verified orgs (none for revoked/expired); ongoing sync with P2.8 approvals, revocations and review status; badge data in profile, org, card and search DTOs; projects never carry badges.
- **Value:** PRF-10 foundation; plan T1, T2 (org part).

**2. Traceability:** SRS PRF-10, PRJ-14; plan T1, T2; plan tests (badge only after approval; revocation removes; projects never render a badge).

**3. Scope**
- **Included:** §4 badge table + classification; `badge.domain.ts` (`isActive`, `displayVariant` incl. review pending when `verification_review_due_at + 90 days < now`); data migration script `migrate-org-badges` (idempotent upsert keyed by org; skips orgs with `verified_at` null, revoked or expired; writes audit `badge.migrated` per org); P2.8 event handlers: `OrgVerified` → badge (method from P2.8 request: domain_email / registration_document), `OrgVerificationRevoked` → badge revoked; `BadgeQuery.forSubjects(ids)` batched; DTO projection `verification: { kind, methodLabelKey, verifiedAt, variant }` on user profile, org page, cards, search results, mentor cards; DTO allow-list test: project DTOs contain no verification field; R2 text line removed (S05).
- **Excluded:** identity flow (S02).
- **Edge cases:** org re-verified after revocation → new badge row; migration re-run → no duplicates.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration | New | 50 |
| Badge domain + `BadgeQuery` | New | 90 |
| Org migration script (idempotent, audited) | New | 70 |
| P2.8 sync handlers | New | 60 |
| DTO projections (profiles, orgs, cards, search) | Modified | 100 |
| Allow-list tests support | — | 30 |
| **Total** | | **~400** |

**6. Steps:** domain tests → schema → `BadgeQuery` → migration (run twice test) → handlers → DTOs.

**7. Testing plan:** `[PRF-10]` badge only after approval; revocation removes; migration idempotent and audited, skips revoked/expired; review > 90 days overdue → "pending" variant, not removed; projects never have a badge field.

**8. Acceptance criteria:** organization badges reflect P2.8 exactly and render separately from projects.

**9. Dependencies:** P2.8, P1.2 (audit). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.6-S02 — Identity verification flow

**1. Identity**
- **Feature:** members request identity verification, propose or pick call slots through the platform, and join a platform-provided call link; an admin follows a checklist (no recording, no screenshots, no ID number notes), approves with the confirmed name (24-month badge) or declines with a reason (retry after 30 days); badges are revoked on profile name change, expiry or admin action.
- **Value:** PRF-10 identity; plan T2 (identity part), T6.

**2. Traceability:** SRS PRF-10, PRIV-01; plan T2, T6.

**3. Scope**
- **Included:** `POST /me/identity-verification` (verified member; 1 open request → 409; declined → `retry_after = +30 days` → 409 `RETRY_TOO_SOON`; up to 3 proposed time slots in the member's time zone, dual time zones shown — P2.9 pattern); admin queue `GET /admin/identity-verifications?status=` (admins with the `verifier` permission — granted by a platform admin, audited, 2FA required, and only after the recorded checklist training — A-2), `POST …/:id/schedule { slot }` → `scheduled_at`, room created via the `VideoRoomProvider` JaaS adapter (random unguessable name, lobby on, per-participant JWTs for the member and the verifier only, recording and live streaming disabled, room expiry at slot end — A-1), notifications to the member (no personal contacts exchanged); `POST …/:id/approve { confirmedName }` (requires checklist confirmation flags: "not recorded", "no screenshot", "ID number not noted"; confirmed name must match the profile display name — mismatch → decline with reason; badge with `expires_at = +24 months`); `POST …/:id/decline { reason }`; `POST /admin/badges/:id/revoke { reason }`; handlers: profile name change → identity badge revoked (`revoked_reason = name_changed`), notification "Re-verify to restore your badge"; expiry job → expired badges stop rendering, reminder 30 days before expiry; audit every step (`identity.requested`, `.scheduled`, `.approved`, `.declined`, `.revoked`); P1.12: export (badge kind, dates, status), erasure deletes requests and badge rows (audit keeps the review history); request screen and admin checklist texts state the no-recording/no-ID-storage rules; counsel item recorded.
- **Excluded:** UI (S05); Fayda (backlog).
- **Edge cases:** member cancels before the call; admin no-show → reschedule; member account deletion mid-request → cancelled.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Request service + limits + booking | New | 140 |
| Admin queue/schedule/approve/decline/revoke routes | New | 130 |
| `VideoRoomProvider` port + JaaS adapter (JWT, lobby, no recording, expiry) | New | 50 |
| Name-change and expiry handlers + reminders | New | 70 |
| Privacy adapter + audit wiring | New | 90 |
| **Total** | | **~480** |

**6. Steps:** limit tests → request service → admin flow tests → routes → handlers → privacy.

**7. Testing plan:** second open request → 409; retry before 30 days → 409; approve requires checklist flags; name mismatch can't be approved; badge expires after 24 months (fake clock); name change revokes; revocation audited; no ID image or number field exists in the schema (schema test); export/erase.

**8. Acceptance criteria:** identity badges are issued only through the decided privacy-preserving check.

**9. Dependencies:** S01, P2.9 (booking pattern), P1.12, P1.3 (name change event). **Unresolved:** A-1, A-2.

**10. DoD:** global DoD + criteria; counsel item recorded; actual LOC recorded.

---

### PP3.6-S03 — View tracking

**1. Identity**
- **Feature:** detail views of opportunities, challenges and organization pages are counted server-side with per-viewer-per-day dedupe using daily-salted hashes (user id, or IP + UA for visitors), excluding bots, staff, the org's own admins, prefetch/preview requests and GPC/DNT visits; only daily counts are stored and purged after 13 months.
- **Value:** ORG-03 data; plan T3; privacy row.

**2. Traceability:** SRS ORG-03, PRIV-01; plan T3, privacy row.

**3. Scope**
- **Included:** `analytics/application/view-tracker.ts` (`record(targetType, targetId, request)`): skip if `Sec-GPC: 1` or `DNT: 1`, bot UA (list in config), `Purpose: prefetch`/`Sec-Purpose: prefetch`, edge preview requests, staff roles, admins of the owning organization; viewer key = `HMAC(dailySalt, userId)` or `HMAC(dailySalt, ip + ua)`; daily salt generated at 00:00 UTC (reporting zone — A-3) in Redis, previous salt destroyed after the flush; Redis keys `views:{type}:{id}:{day}` counter and HyperLogLog-free set of viewer keys with 48 h TTL; hooks in detail GET handlers (opportunity, challenge, organization); `jobs/views-flush.ts` (daily) → upsert `content_views` (`views`, `viewer_days` = distinct keys), delete Redis keys; purge job: rows older than 13 months; no referrer, location, device stored; data inventory + Privacy Notice items; counsel item (no consent banner).
- **Excluded:** reports (S04).
- **Edge cases:** Redis unavailable → views not counted (fail open for the page, logged count).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `view-tracker.ts` (exclusions, hashing, Redis) | New | 150 |
| Daily salt management | New | 50 |
| Detail GET hooks (3 modules) | Modified | 40 |
| Flush + purge jobs | New | 100 |
| Config (bot list), migration | New | 60 |
| **Total** | | **~400** |

**6. Steps:** exclusion tests → tracker → salt rotation tests → hooks → flush/purge.

**7. Testing plan:** same viewer twice a day → 1 viewer-day, 2 views; next day → new viewer-day (salt rotated, not linkable); GPC/DNT not counted; bots, staff, org admins, prefetch excluded; only counts stored (schema test: no IP, UA, referrer columns); purge after 13 months.

**8. Acceptance criteria:** reach data is counted minimally and cannot identify or link viewers.

**9. Dependencies:** P1.10, P3.3, P2.8, M0.2 (Redis). **Unresolved:** A-3.

**10. DoD:** global DoD + criteria; counsel item recorded; actual LOC recorded.

---

### PP3.6-S04 — Organization reports

**1. Identity**
- **Feature:** org admins see weekly or monthly reports per listing and challenge — views, daily unique viewers (viewer-days), saves, apply link clicks, challenge submission counts and follower growth — with every number or breakdown below 10 shown as "<10", no custom date ranges and no narrowing filters, and a CSV export under the same rules.
- **Value:** ORG-03; plan T4.

**2. Traceability:** SRS ORG-03; plan T4; plan tests (own listings only; small groups suppressed; no personal identifiers).

**3. Scope**
- **Included:** `org-reports.query.ts`: `GET /organizations/:id/reports?period=week|month&periodStart=` (org admins of that org; period must align to week (Monday) or calendar month boundaries → else 422 `PERIOD_NOT_ALLOWED`; last 12 months available); per listing/challenge rows: `views`, `viewerDays`, `saves` (new saves in period from P1.10), `applyClicks` (P2.12 redirect log aggregated), `submissions` (P3.3, counts only), org `followerGrowth`; suppression: any value < 10 → `"<10"`; a total is shown only if it can't reveal a suppressed cell by subtraction, otherwise it's also suppressed (A-4); no breakdown filters (sector/country/etc.) in R3 (A-5); `GET …/reports.csv` with `escapeSpreadsheetCell` and identical suppression; response schema test asserts no user ids, names or emails; tracker data never queried (lint rule/test that the reports module doesn't import tracker modules).
- **Excluded:** UI (S05).
- **Edge cases:** org with no listings → empty report; listing transferred/orphaned (P2.8 deletion) → excluded.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Report query (metrics aggregation) | New | 170 |
| Period validation + suppression + totals rule | New | 90 |
| Routes + CSV export | New | 90 |
| Apply-click aggregation from redirect log | New | 40 |
| Schema/import-boundary tests support | — | 30 |
| **Total** | | **~420** |

**6. Steps:** suppression and period tests → query → totals rule → routes → CSV → boundary tests.

**7. Testing plan:** `[ORG-03]` org admin sees only their own listings (other org → 404); values < 10 shown "<10"; custom range → 422; totals don't reveal suppressed cells; CSV identical and escaped; no personal identifiers (schema test); no tracker data (boundary test).

**8. Acceptance criteria:** organizations get useful, privacy-preserving reach reports.

**9. Dependencies:** S03, P2.12, P3.3, P1.10, P3.5. **Unresolved:** A-4, A-5.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.6-S05 — Web badges, verification and reports

**1. Identity**
- **Feature:** a `VerificationBadge` component (identity/organization variants, review-pending variant, plain-words tooltip) on profiles, org pages, cards, search and mentor cards — never on projects; a member page to request identity verification and book a call; an admin queue with the checklist and decisions; an org reports page with period picker, "<10" cells and CSV export.
- **Value:** PRF-10 and ORG-03 in the UI; plan T5.

**2. Traceability:** SRS PRF-10, ORG-03; plan T5; files `VerificationBadge`, `RequestVerificationPage`, `AdminVerificationQueuePage`, `OrgReportsPage`.

**3. Scope**
- **Included:** `VerificationBadge` (icon + accessible label "Identity verified" / "Verified organization" / "Verification review pending"; tooltip with method in plain words and date; visually separate from project status components); placements; removal of the R2 text line; `RequestVerificationPage` (`/settings/verification`; explanation incl. "the call isn't recorded; your ID isn't stored"; slot proposal with time zones; status; retry date after decline; expiry reminder); `AdminVerificationQueuePage` (queue, schedule, call link, mandatory checklist checkboxes, approve with confirmed name check, decline with reason, revoke badges); `OrgReportsPage` (`/organizations/:id/reports`; week/month selector, table per listing/challenge with "<10" cells and a note explaining suppression and "daily unique viewers (viewer-days)", CSV download); strings (en/am).
- **Excluded:** API (S01–S04).
- **Edge cases:** badge tooltip on mobile via tap; long confirmed names wrap.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `VerificationBadge.tsx` + placements | New/modified | 90 |
| `RequestVerificationPage.tsx` | New | 120 |
| `AdminVerificationQueuePage.tsx` | New | 140 |
| `OrgReportsPage.tsx` | New | 110 |
| Hooks, strings | New | 30 |
| **Total** | | **~490** |

**6. Steps:** component tests → badge → request page → admin queue → reports → E2E.

**7. Testing plan:** E2E — member requests verification and books a slot → admin approves with checklist → badge on profile with tooltip; name change removes it; verified org shows badge with plain method; project pages never show a badge; org admin opens a monthly report with "<10" cells and downloads CSV; axe passes.

**8. Acceptance criteria:** badges and reports are visible and understandable as decided.

**9. Dependencies:** S01–S04. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S02 ──┐
S03 ──▶ S04 ──┴──▶ S05
```

**Order:** S01 and S03 in parallel → S02 and S04 → S05.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| PRF-10 | S01, S02, S05 | badge after approval; revocation; projects never badged |
| ORG-03 | S03, S04, S05 | own org only; "<10"; no identifiers; fixed periods |
| PRJ-14 | S01 | DTO allow-list |
| PRIV-01/02 | S02, S03 | no ID storage; minimal view data; purge |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01, S02 |
| T3 | S03 |
| T4 | S04 |
| T5 | S05 |
| T6 | S02 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `BadgeQuery`, badge projection | S01 | All renderers; P3.11 AI (verification status) |
| View tracker (exclusions, salted hashes) | S03 | Later reach metrics |
| Report suppression + fixed periods | S04 | P3.7 paid tiers (same rules) |

**Boundaries / backlog / counsel:**
- **Backlog:** Fayda national digital ID verification (legal review + official integration).
- **Counsel list (M0.4):** identity badge wording and method (PM0.4-S27); confirmation that cookie-less view tracking needs no consent banner (PM0.4-S28).
- **P3.7:** any paid reporting tier keeps the "<10" and fixed-period rules; never personal data.

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~400 | Yes |
| S02 | ~480 | Yes |
| S03 | ~400 | Yes |
| S04 | ~420 | Yes |
| S05 | ~490 | Yes |
| **Total** | **~2,190** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: identity badges via booked, unrecorded video call; no ID stored; no screenshots or ID numbers; 24-month expiry; name change removes; 1 open request, retry after 30 days; counsel review; Fayda backlog.
- D-b: org badges from P2.8 (idempotent audited migration, plain-words tooltip, review-pending variant after 90 days overdue).
- D-c: reports without tracker data; "<10" suppression; fixed weekly/monthly periods; no narrowing filters; apply clicks; CSV same rules.
- D-d: cookie-less view tracking with daily salts, GPC/DNT respected, exclusions, counts only, 13-month purge, "daily unique viewers" label, counsel check on consent.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-065 to D-068 (Q-19 badge display resolved). **M0.4:** PM0.4-S27, PM0.4-S28.

**Assumptions (please confirm or correct):**
- **A-1 (confirmed):** Jitsi via 8x8 Jitsi as a Service (JaaS) behind a `VideoRoomProvider` adapter: random unguessable room names, lobby on, JWT so only the two booked people can join, recording and live streaming disabled, rooms expire after the booked slot; self-hosted Jitsi later behind the same adapter if JaaS pricing/availability doesn't work out; "confirm JaaS plan and data-processing terms" added to the M0.4 list (PM0.4-S29).
- **A-2 (confirmed, extended):** separate `verifier` permission granted by a platform admin, audited, 2FA required; verifiers complete a short checklist training before their first check (recorded).
- **A-3 (confirmed):** salt rotates at midnight Addis Ababa time (EAT, UTC+3, no daylight saving).
- **A-4 (confirmed):** any total or subtotal that would reveal a "<10" value by subtraction is hidden.
- **A-5 (confirmed):** no sector or country filters in R3 reports; per listing/challenge rows plus organization totals only.

**Founder / counsel actions:** counsel review of identity badge wording/method (PM0.4-S27) and the consent position for view tracking (PM0.4-S28); confirm the JaaS plan and data-processing terms (PM0.4-S29); train verifier admins.

**Risks:**
- **R-1:** verifier workload; booking limits and retries mitigate.
- **R-2:** misuse of identity checks; strict checklist, audit, no storage.
- **R-3:** small organizations see mostly "<10"; explained in the UI.

**Gaps:** Fayda integration (backlog).

**Unresolved questions:** none. A-1 to A-5 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T6 mapped | Yes (§7) |
| Plan tests mapped | Yes (S01, S04) |
| PRF-10, ORG-03, PRJ-14 covered | Yes |
| Earlier commitments covered | Yes (§1) |
| Your decisions D-a to D-d reflected | Yes |
| Decision log and M0.4 updated | Yes (D-065 – D-068; PM0.4-S27, S28) |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes |
