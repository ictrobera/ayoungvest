# Phase P2.8 — Organizations, organization opportunity submissions, sponsored labels: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §6 "P2.8 — Organizations, organization opportunity submissions, sponsored labels" (tasks T1–T8), §13.3 Q-9, Q-19.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.7/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP2.8-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P2.8 scope summary

**Objective (from the plan, refined by your decisions):** verified members create organization pages (with impersonation safeguards), invite admins and members, request verification with evidence, affiliate projects, post as the organization once verified, and submit opportunities that go live only after curator approval; admins mark posts and opportunities "Sponsored" with an end date; organizations are followable, searchable, reportable and deletable with safe orphan handling.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| ORG-01 | "Let a verified member create an organization page (name, type, description, sectors, location, website, logo) and invite other admins." | S01, S02, S09, S10 |
| ORG-02 | "Show an organization's opportunities, challenges, projects and members on its page." | S05, S06, S09 |
| OPP-11 | "Let verified organization admins submit opportunities, which go live only after curator approval." | S03, S04, S11 |
| TRS-09 | "Label all sponsored or paid content as 'Sponsored'." | S07, S11 |
| TRS-01 | Report on organizations | S08 |
| NET-04 / NET-06 | Follow organizations; organizations in feeds | S05, S07 |
| UC-07 | Publish an opportunity (create org, submit, curator verifies, live) | S11 (E2E) |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.3 | `upload()`, `ImageProcessor`, `AvatarUploader`/`CropDialog` for logos | S01, S09 |
| P1.5 | Organization follows (422 until now, Q-9) | S05 |
| P1.8 | Organizations in the feed (R2) | S07 |
| P1.9 | Search normalization and block rules | S05 |
| P1.10 | Sources register, verification methods (`partner_submitted`), key-field reset, curator console | S03, S04 |
| P1.11 | `organization` report target (enum present, 422 until now); impersonation reason | S08 |
| P1.12 | Export/erase adapters (coverage test) | S08 |
| P1.14 | Sitemap index (organizations) | S05 |
| P2.1 | `organizations`, `org_opportunity_submissions` (parent `organizations`), `sponsored_labels` flags; `opportunity_submissions` kill switch also checked | all |
| P2.2 | Organization notification types and rows | S02–S06 |
| P2.4 | Scam/investment-term detector; ClamAV for evidence documents | S03, S04, S07 |
| P2.7 | Freshness, outdated flags and reminders apply to org-submitted listings | S04 |

**Your decisions for this phase (2026-10-19):**

- **Creation and impersonation:** any verified member creates up to **3 organizations** (config), **rate limit 1 per 24 h**; pages are public, **indexable only once verified** (unverified → `noindex`); similar-name and same-website warnings at creation; unverified pages show "Not verified by AyoungVest" with a **"Report impersonation"** link and can't be featured or recommended; slug from the name, editable once; name/website changes after verification reset verification. **Reserved-names list** (admin-managed config) of well-known institutions: a matching name or slug can only be created through a verification request and **stays hidden until approved**. If a verified organization reports an impersonation, moderators can **freeze the copy page immediately** (audited) during review.
- **Verification (Q-19):** org admins request verification with evidence — domain-email confirmation (free email domains from a config list never count) or uploaded documents (ClamAV-scanned; **Ethiopian registration documents** such as business licence or registration certificate accepted, document type recorded) plus a contact. A platform admin reviews with a checklist (domain match, registration, contact), records method and note (audited); can revoke with a reason. Rejected requests can be **resubmitted after 7 days** with the reason shown. Verification is **reviewed every 12 months** (reminder to org admins, no automatic revocation). R2 shows a plain-text "Verified organization" line (the PRF-10 badge comes in R3). Evidence is viewable only by platform admins (each view audited) and deleted 90 days after the decision.
- **Members:** invite-only; roles admin and member; invites expire in 14 days; 20 invites/day/org; blocks respected. Members appear on the page with a role title, can't edit or post as the org, can leave any time and can hide themselves from the public member list; their affiliation shows on their own profile only if they choose. **At least one admin always**: the last admin can't leave or be removed without promoting someone first. Role changes (admin ↔ member) are audited. Removing a member is silent publicly; the member gets an in-app notice.
- **Last admin deletes their account:** the oldest active member is offered admin; for **verified** organizations acceptance takes effect only after a platform admin confirms (audited) — until then the org is frozen (no posts or submissions; page visible); for unverified organizations acceptance is immediate. If nobody accepts within 14 days the org stays frozen and platform admins appoint an admin or delete it (audited); platform admins can appoint at any time. Members never post or submit until an admin exists.
- **Submissions (OPP-11):** only verified organizations submit. Verifying an organization registers it as a P1.10 source (its website domains, `full_text_permitted`); submissions must use a source URL on the org's domains (or another registered source). Before the first submission an org admin accepts the **partner submission terms** once (version + date recorded; a new version requires acceptance before the next submission; existing listings stay live). The scam and investment-term detector runs on submissions (PRJ-15 rules). Curator approval publishes with method `partner_submitted`; **a curator who is also an admin of the submitting org can't approve it**. Rejections need a reason; resubmission allowed. Org admins can edit live listings; key-field edits go back to pending review (listing stays live, marked unverified). **20 submissions per org per day.** If verification is revoked, the org's live listings drop to unverified and go to curator review. Both `org_opportunity_submissions` and the `opportunity_submissions` kill switch apply.
- **Partner submission terms document:** counsel drafts it, stored as P1.1 legal document type `partner_submission_terms` (versioned); added to the M0.4 legal readiness list (PM0.4-S14, needed by P2.8) with a founder brief; `org_opportunity_submissions` stays off in production until it's published.
- **Project affiliations:** both directions — a project owner/admin requests, or a **verified** organization invites; the other side approves and confirms the **type label** ("Incubated", "Accelerated", "University project", "Partner"); either side can remove later; 1 pending request per project–org pair; 50 project invites per org per day; requests expire after 30 days; private or team-only projects are never listed.
- **Search:** organizations are indexed except hidden, frozen or reserved-name pending pages; verified rank first; filters type, sector, country, "Verified only" (off by default, remembered per user); same block rules as people search; P1.9 keyword normalization; sitemap lists verified orgs only.
- **Org posts and sponsored items:** **only verified organizations** can post as the organization or appear in followers' feeds; each org post records which admin posted it (visible to org admins and platform staff only); **5 org posts per org per day**; followers see org posts and newly approved org opportunities. `is_sponsored` on posts and opportunities is set only by platform admins (audited, with a reason) and **requires an end date ≤ 90 days**; "Sponsored" label on every surface (list, detail, feed, saved, search, notifications, OG previews); **sponsored items never bypass verified-first ordering or personalization** — labelled but ranked normally. **Paid sponsorship terms and billing are out of scope until legal review** (decision log).
- **Deletion:** org admins delete the org (reauth, confirmation): hidden at once, purged after 30 days unless restored or under an open moderation case. Its open listings become curator-owned unverified drafts, **hidden from members until a curator reviews them**; org posts hidden; sponsored flags end immediately. At purge, project affiliations and member links are removed, and members and affiliated project owners get one in-app notice. Restoring within 30 days brings back the page, posts, members and affiliations (listings stay in curator review). Verification records and audit events follow retention; evidence follows the 90-day rule. The **name/slug stays locked for 30 days after purge**.

**Out of scope:** ORG-03 reach reports (R3); ORG-04 subscriptions/paid listings and paid sponsorship (P3.7, after legal review); challenges on org pages (P3.3 adds the section); PRF-10 badges (R3).

**Phase dependants:** P3.3 (challenges section, challenge sponsorship), P3.6 (verification badges, PRF-10), P3.7 (paid listings set `is_sponsored`), ORG-03 (R3 reports).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Org core → members → verification → submissions → page/follows/search → affiliations → org posts and sponsored → moderation/deletion/privacy → three web slices. TDD with integration tests per endpoint and `[SEC-01]` blocks (org admin, org member, other member, visitor, curator, moderator, platform admin); E2E UC-07 and TRS-09 label coverage.

**LOC methodology:** unchanged — production TS/TSX, `schema.prisma`, translation JSON count; tests, fixtures, generated SQL and docs excluded. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP2.8-S01 | Organization data model and core service | P1.3, P2.1 | ~480 | Migration; create/edit with limits, reserved names, similar-name warnings, slug, logo; verification reset on key edits; public projection, `noindex`, frozen state. |
| PP2.8-S02 | Organization members and admin continuity | S01, P1.5 | ~470 | Invites, accept/decline, roles, last-admin rule, leave/remove, hide from list, profile affiliation opt-in, last-admin account deletion flow, platform appointment. |
| PP2.8-S03 | Organization verification | S01, P2.4 | ~480 | Request with domain email or documents, admin review/approve/reject/revoke, resubmit after 7 days, 12-month review reminder, audited evidence access, 90-day evidence purge, org registered as a source. |
| PP2.8-S04 | Organization opportunity submissions | S03, P1.10, P2.7 | ~480 | Partner terms acceptance, submit/edit with rules and limits, curator queue state, approve (conflict check) / reject, revocation fallout, notifications. |
| PP2.8-S05 | Organization page, follows and search | S01, S02, P1.5, P1.9 | ~380 | Page aggregation with paginated sections, follow enabled, search indexing and filters, sitemap. |
| PP2.8-S06 | Project affiliations | S01, S03, P1.6 | ~330 | Requests/invites both ways with type labels, limits, expiry, removal, visibility rules, notifications. |
| PP2.8-S07 | Organization posts and sponsored labels | S03, P1.8, P2.4 | ~440 | Post as org (verified only, recorded admin, 5/day), feed inclusion, sponsored setter with end date, expiry job, DTO flag everywhere, no ranking boost. |
| PP2.8-S08 | Org moderation, deletion and privacy | S01–S07, P1.11, P1.12 | ~450 | Report adapter incl. impersonation freeze, soft delete/restore/purge with orphan handling, slug lock, privacy adapters. |
| PP2.8-S09 | Web organization page and creation | S01, S05 | ~450 | `OrganizationPage`, `OrganizationCreatePage` (warnings), follow, labels, report impersonation, org search filters. |
| PP2.8-S10 | Web organization settings, members, verification and affiliations | S02, S03, S06 | ~480 | Settings (profile, logo, delete), members and invites, verification request, affiliation requests/invites. |
| PP2.8-S11 | Web submissions, curator queue, sponsored and admin consoles | S04, S07, S08 | ~480 | `OrgSubmitOpportunityPage`, partner terms step, `SubmissionsQueuePage`, `SponsoredLabel`, admin verification and sponsored consoles, org post composer. |

---

## 4. Shared definitions

**Data model (`p2_8_organizations`):**
- `organizations`: `id`, `name`, `slug` UNIQUE, `slug_changed` bool, `type` `{ hub, company, university, ngo, government_program, investor_firm }`, `description`, `country_code`, `city`, `website`, `website_domain`, `logo_key`, `status` `{ active, pending_reserved, frozen, deleted }`, `frozen_reason?`, `verified_at?`, `verified_by?`, `verification_review_due_at?`, `moderation_status`, `followers_count`, `created_by`, `deleted_at?`, timestamps.
- `organization_tags` (`sector`).
- `organization_members`: (`organization_id`, `user_id`) PK, `role` `{ admin, member }`, `status` `{ invited, active }`, `title?`, `hidden_publicly` bool, `show_on_profile` bool, `invited_by`, `invite_expires_at?`, timestamps.
- `organization_admin_offers`: `organization_id`, `user_id`, `offered_at`, `accepted_at?`, `confirmed_by?`, `confirmed_at?`.
- `organization_verification_requests`: `id`, `organization_id`, `method` `{ domain_email, documents }`, `document_type?` `{ business_license, registration_certificate, other }`, `contact_name`, `contact_email`, `status` `{ pending, approved, rejected }`, `checklist` Json, `decision_note?`, `decided_by?`, `decided_at?`, `resubmit_after?`, timestamps; `organization_verification_files` (`id`, `request_id`, `storage_key`, `scan_status`, `deleted_at?`).
- `organization_projects`: (`organization_id`, `project_id`) PK, `affiliation_type` `{ incubated, accelerated, university_project, partner }`, `status` `{ pending, approved }`, `requested_by_side` `{ project, organization }`, `requested_by`, `expires_at`, timestamps.
- `reserved_org_names` (config table, admin-managed): `id`, `normalized_name`, `slug`, `note`.
- `org_slug_locks`: `slug`, `locked_until`.
- `opportunities`: `organization_id?`, `submission_state` `{ none, pending_review, approved, rejected }`, `submitted_by_org_id?`, `submitted_by_user_id?`, `review_note?`, `is_sponsored`, `sponsored_until?`, `sponsored_reason?`.
- `posts`: `organization_id?` (posting as org), `posted_by_admin_id?` (private), `is_sponsored`, `sponsored_until?`.
- `legal_acceptances` (P1.1) used for `partner_submission_terms` acceptance per user + org.

**Error codes:** `403 ORG_NOT_VERIFIED`, `409 ORG_LIMIT`, `429 RATE_LIMITED`, `409 LAST_ADMIN`, `409 RESERVED_NAME` (→ verification-request path), `409 SLUG_LOCKED`, `409 ORG_FROZEN`, `409 TERMS_ACCEPTANCE_REQUIRED`, `403 CONFLICT_OF_INTEREST`, `409 RESUBMIT_TOO_SOON`, `422 SPONSORED_END_DATE_REQUIRED`, `422 VALIDATION_FAILED`.

**Notification types (P2.2 rows "Organizations" and staff rows):** `org.invited`, `org.invite_accepted`, `org.member_removed`, `org.role_changed`, `org.admin_offer`, `org.verification_decided`, `org.verification_review_due`, `org.submission_approved`, `org.submission_rejected`, `org.affiliation_requested`, `org.affiliation_decided`, `org.affiliation_removed`, `org.deleted_notice` (members and affiliated projects at purge); staff: `curation.org_submission_pending`, `admin.org_verification_pending`, `admin.org_admin_confirmation_pending`.

---

## 5. Detailed slice specifications

### PP2.8-S01 — Organization data model and core service

**1. Identity**
- **Feature:** the migration; verified members create organizations within limits, with similar-name/website warnings and reserved-name handling; admins edit profile fields and logo; key edits reset verification; public page projection with verified/unverified labels, `noindex` for unverified and hidden states for pending-reserved and frozen orgs.
- **Value:** ORG-01 core; plan T1, T2 (service part).

**2. Traceability:** SRS ORG-01, SEC-04; plan T1, T2; plan test "[ORG-01] an unverified member → 403".

**3. Scope**
- **Included:** §4 migration + P1.12 classification; `domain/organization.ts` (types, `normalizeOrgName`, slug rules), `domain/org.policy.ts` (`canCreate`, `canEdit`, `isPubliclyVisible`, `isIndexable` = verified && active); `organization.service.ts`: `create` (verified member, `organizations` flag, ≤ 3 orgs created by the user and not deleted → 409 `ORG_LIMIT`, rate limit 1/24 h, name/website similarity check returns warnings that the client must acknowledge with `acknowledgeWarnings: true`, reserved-name match → created with `status = pending_reserved` and requires an immediate verification request (S03), slug lock check → 409 `SLUG_LOCKED`), `update` (admins; slug editable once; name/website change on a verified org → `verified_at = null`, listings handled by S04's revocation path, audited), logo via `AvatarUploader` pipeline (≤ 300 KB WebP); `GET /organizations/:idOrSlug` base projection (S05 adds sections); edge middleware `noindex` for unverified; `admin` routes for the reserved-names list (`GET/POST/DELETE /admin/reserved-org-names`, audited); scam detector on description.
- **Excluded:** members (S02), verification (S03), page sections (S05).
- **Edge cases:** two users creating the same slug concurrently → unique violation → suffix; similar-name check uses normalized names and website domain; pending-reserved page visible only to its admins.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration + classification | Modified/new | 110 |
| `organization.ts`, `org.policy.ts` | New | 80 |
| `organization.service.ts` + repository | New | 140 |
| `organizations.routes.ts` (create, update, get, logo) | New | 70 |
| Reserved-names admin routes | New | 50 |
| Edge `noindex` rule | Modified | 30 |
| **Total** | | **~480** |

**6. Steps:** policy tests → service tests (limits, warnings, reserved, slug lock) → service → routes → logo → reserved admin → edge rule.

**7. Testing plan:** `[ORG-01]` unverified member → 403; 4th org → 409; 2nd in 24 h → 429; similar name → warning requiring acknowledgement; reserved name → pending, hidden to others; slug edit once; name change on verified org resets verification (audited); unverified page `noindex`; `[SEC-01]`.

**8. Acceptance criteria:** organizations are created and edited under the decided safeguards.

**9. Dependencies:** P1.3, P2.1, P2.4 (detector), P1.2 (audit). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.8-S02 — Organization members and admin continuity

**1. Identity**
- **Feature:** admins invite admins and members (14-day invites, limits, blocks); invitees accept or decline; roles change with audit; the last admin can't leave or be removed; members leave, hide themselves publicly and choose whether the affiliation shows on their profile; when the last admin deletes their account, the oldest member is offered admin (platform confirmation for verified orgs) and platform admins can appoint.
- **Value:** ORG-01 "invite other admins"; plan T2 (member invitations).

**2. Traceability:** SRS ORG-01; plan T2; plan test "invite → accept → admin rights; the last admin cannot leave".

**3. Scope**
- **Included:** `org-members.service.ts`: `invite` (admin; role, title; 20/day/org; not blocked either way; expires 14 days), `accept`/`decline`, `changeRole` (audited; last-admin guard → 409 `LAST_ADMIN`), `remove` (admin; last-admin guard; in-app `org.member_removed`; silent publicly), `leave` (last-admin guard), `setVisibility` (`hidden_publicly`, `show_on_profile`); expiry job; profile (P1.3) shows affiliations where `show_on_profile`.
  - **Last-admin continuity:** handler on account deletion (P1.12) for a user who is the only admin → create `organization_admin_offers` to the oldest active member + `org.admin_offer`; accept → unverified org: role granted; verified org: `status = frozen` until a platform admin confirms (`POST /admin/organizations/:id/admin-offers/:userId/confirm`, audited) — frozen = no posts or submissions, page visible; no acceptance in 14 days → remains frozen, `admin.org_admin_confirmation_pending`; `POST /admin/organizations/:id/appoint-admin` (platform admin, reason, audited) at any time.
  - Routes under `/organizations/:id/members`, `/me/organization-invites`.
- **Excluded:** UI (S10).
- **Edge cases:** no members at all when the last admin deletes → org frozen and platform admins decide; invitee blocks an org admin → invite void.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `org-members.service.ts` + repository | New | 160 |
| Member routes + Zod | New | 80 |
| Continuity handler + admin confirm/appoint routes | New | 120 |
| Expiry job, profile affiliation projection | New/modified | 60 |
| Notification types | Modified | 50 |
| **Total** | | **~470** |

**6. Steps:** service tests → service → routes → continuity tests → handler + admin routes → expiry → profile.

**7. Testing plan:** invite → accept → admin rights; last admin can't leave or be removed; role change audited; member removal notice; hide publicly; profile opt-in; invite expiry; blocked invite rejected; last admin deletes account → offer → unverified immediate / verified frozen until confirmed; 14 days no acceptance → frozen; platform appoint audited.

**8. Acceptance criteria:** membership and admin continuity follow the decided rules.

**9. Dependencies:** S01, P1.5 (blocks), P1.12 (deletion hook), P2.2. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.8-S03 — Organization verification

**1. Identity**
- **Feature:** org admins request verification by confirming an email at the website's domain or uploading registration documents; platform admins review with a checklist and approve, reject (with reason; resubmit after 7 days) or later revoke; verified orgs become P1.10 sources and get a "Verified organization" text line; a 12-month review reminder; evidence viewable only by admins (audited) and purged 90 days after the decision.
- **Value:** OPP-11 prerequisite; Q-19; plan T4.

**2. Traceability:** SRS OPP-11, ORG-01; plan T4 (admin verification endpoint, audited); Q-19.

**3. Scope**
- **Included:**
  - `POST /organizations/:id/verification-requests` (org admin): `method = domain_email` → sends a 6-digit code to `contact_email`, which must be at `website_domain` and not in `FREE_EMAIL_DOMAINS` (config); the code is stored hashed, single-use, valid 30 minutes, 5 attempts; requesting a new code invalidates the old one; max 3 codes per org per hour (A-1) → `POST …/confirm-email { code }`; `method = documents` → upload ≤ 3 files (PDF/images, P2.4 ClamAV scan, `document_type`); contact name/email required; one pending request at a time; `resubmit_after` enforced → 409 `RESUBMIT_TOO_SOON`.
  - Admin console API: `GET /admin/organization-verifications?status=`, `GET /admin/organization-verifications/:id` (evidence metadata), `GET …/files/:fileId/url` (platform admin only; audited `org.verification_evidence_viewed`), `POST …/:id/approve { checklist, method, note }` → `verified_at`, `verification_review_due_at = +12 months`, registers/updates a P1.10 source (domains from website; `permitted_use = full_text_permitted`), pending-reserved → active; `POST …/:id/reject { reason }` → `resubmit_after = +7 days`, reason shown to org admins; `POST /admin/organizations/:id/revoke-verification { reason }` → `verified_at = null`, source permitted_use downgraded to `unknown`, live org listings → unverified + curator review (S04 handler), org posts stop appearing in feeds (S07).
  - Jobs: 12-month review reminder (`org.verification_review_due` to org admins, monthly check); evidence purge 90 days after decision.
  - Org DTO: `verified: boolean`, `verifiedLabel` text.
- **Excluded:** UI (S10/S11).
- **Edge cases:** website domain change after verification → reset (S01); domain email bounce → request stays pending; a reserved-name org rejected → stays hidden (pending_reserved) until deleted or resubmitted.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Verification request service (domain code, documents) | New | 140 |
| Admin review routes (approve/reject/revoke, evidence access) | New | 130 |
| Source registration integration (P1.10) | Modified | 60 |
| Review reminder + evidence purge jobs | New | 70 |
| Config, DTO, notification types | Modified | 80 |
| **Total** | | **~480** |

**6. Steps:** service tests (free domains, resubmit window) → request service → admin routes tests → routes → source integration → jobs.

**7. Testing plan:** gmail.com contact → rejected for domain method; correct domain code → request ready; documents scanned (EICAR rejected); approve → verified, source registered, audited; reject → reason visible, resubmit blocked for 7 days; revoke → listings unverified + curator review; evidence view audited and admin-only; evidence purged after 90 days; review reminder after 12 months.

**8. Acceptance criteria:** organizations are verified only through the decided evidence and admin review, with full audit.

**9. Dependencies:** S01, P2.4 (ClamAV), P1.10 (sources), P1.2 (audit), M0.2 (mailer). **Unresolved:** A-1.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.8-S04 — Organization opportunity submissions

**1. Identity**
- **Feature:** admins of verified organizations accept the partner submission terms, then submit opportunities (OPP-01 schema) that stay private as pending drafts until a curator approves (publishing as verified, partner-submitted) or rejects with a reason; org admins edit their live listings, with key-field edits going back to review; limits, detectors, conflict-of-interest and revocation rules apply.
- **Value:** OPP-11; plan T5.

**2. Traceability:** SRS OPP-11, OPP-01, PRJ-15, TRS-07; plan T5; plan tests ("unverified org → 403 `ORG_NOT_VERIFIED`; not visible until approved; reject notifies with the reason; approval audited").

**3. Scope**
- **Included:**
  - Partner terms: `GET /legal/current?type=partner_submission_terms`; `POST /organizations/:id/partner-terms/accept { version }` (org admin) → P1.1 legal acceptance record (user, org, version, date); submission requires the current version accepted by the submitting admin → else 409 `TERMS_ACCEPTANCE_REQUIRED`.
  - `POST /organizations/:id/opportunity-submissions` (org admin; org verified and not frozen → else 403 `ORG_NOT_VERIFIED` / 409 `ORG_FROZEN`; flags `org_opportunity_submissions` and kill switch `opportunity_submissions`; 20/org/day): OPP-01 schema minus verification fields; source URL must match the org's source domains or another registered source (P1.10 rules); detector + investment-term rules → `risk_flags`; creates `status = draft`, `submission_state = pending_review`, `organization_id`, `submitted_by_org_id`, `submitted_by_user_id`; notifies curators (`curation.org_submission_pending`).
  - `PATCH /organizations/:id/opportunities/:oppId` (org admin): minor edits apply live; key-field edits (P1.10 `isKeyFieldChange`) → listing stays live but `verification = unverified`, `submission_state = pending_review`.
  - Curator queue: `GET /curation/opportunities?submission=pending` (P1.10 list extension) with org name, verified status, risk flags; `POST /curation/opportunities/:id/approve-submission { note? }` (curator/admin; **not an admin of that org** → 403 `CONFLICT_OF_INTEREST`; publish rules) → open, verified with method `partner_submitted`, audited, `org.submission_approved` to org admins; `POST …/reject-submission { reason }` → `rejected`, audited, `org.submission_rejected` with the reason; resubmission = edit + resubmit.
  - Revocation handler (S03 event): org's open listings → unverified + `pending_review`.
  - P2.7: org listings use the same stale check, outdated flags and reminders (no changes needed; verified by tests).
- **Excluded:** UI (S11).
- **Edge cases:** terms version updated → existing listings stay live; a curator removed from org admins can approve; a submission for a closed-deadline date → 422 by publish rules at approval.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Partner terms acceptance | New | 50 |
| `org-submission.service.ts` (submit, edit, revocation) | New | 160 |
| Curator approve/reject + queue filter | Modified/new | 120 |
| `org-submissions.routes.ts` + Zod | New | 80 |
| Notifications, legal document type | Modified | 70 |
| **Total** | | **~480** |

**6. Steps:** service tests → terms → submit → edit rules → curator actions tests → actions → revocation handler.

**7. Testing plan:** `[OPP-11]` unverified org → 403 `ORG_NOT_VERIFIED`; terms not accepted → 409; submission not publicly visible until approved; reject notifies with the reason; approval audited and sets `partner_submitted`; curator who is an org admin → 403; 21st submission in a day → 429; kill switch off → 503; key-field edit → back to review, stays live unverified; revocation drops listings to unverified; P2.7 stale and reminders apply to org listings.

**8. Acceptance criteria:** submissions go live only after independent curator approval under the decided rules.

**9. Dependencies:** S03, P1.10, P1.1 (legal docs), P2.1, P2.4, P2.7, PM0.4-S14 (terms text). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.8-S05 — Organization page, follows and search

**1. Identity**
- **Feature:** the organization page endpoint returns profile data and separately paginated sections (open opportunities, approved visible projects, active public members; challenges placeholder for P3.3); members follow organizations; organizations are searchable with filters and verified-first ranking; verified orgs enter the sitemap.
- **Value:** ORG-02, NET-04; plan T3, T7 (follow), [PROPOSED] search indexing.

**2. Traceability:** SRS ORG-02, NET-04; plan T3 (aggregation with sections paginated separately), T7; plan test "[ORG-02] lists only open opportunities, approved projects and active members"; Q-9.

**3. Scope**
- **Included:** `GET /organizations/:id` (profile, counts, viewer flags: `isFollowing`, `myRole`); `GET /organizations/:id/opportunities?cursor=` (open, not hidden; P2.7 sort); `GET /organizations/:id/projects?cursor=` (approved affiliations, project visible to viewer — team-only/private never; affiliation type label); `GET /organizations/:id/members?cursor=` (active, not `hidden_publicly`, blocks applied; title); follows: P1.5 `follow.service` organization branch enabled (no 422), `followers_count` maintained; **frozen orgs can't gain new followers** (follow → 409 `ORG_FROZEN`; existing followers stay) and are removed from search and feeds (A-2, corrected); search: P1.9 index adds `entity_type = organization` (name, description, sectors, country, type, verified), excluded when hidden/frozen/pending_reserved/deleted; filters type, sector, country, `verifiedOnly` (remembered per user preference); verified ranked first; block rules; sitemap `sitemap-organizations.xml` (verified, active).
- **Excluded:** UI (S09).
- **Edge cases:** viewer and an org admin blocked either way → page and org posts still visible (the org's voice, not the admin's), but blocked people are hidden from the member list in both directions (A-3).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Page + section endpoints | New | 120 |
| Follow branch enable + counts | Modified | 40 |
| Search indexing + filters + ranking | Modified/new | 140 |
| Sitemap + preference | New/modified | 50 |
| DTOs | New | 30 |
| **Total** | | **~380** |

**6. Steps:** section tests → endpoints → follow tests → follow → index tests → indexing/filters → sitemap.

**7. Testing plan:** `[ORG-02]` page lists only open opportunities, approved visible projects and active public members; follow/unfollow idempotent; search excludes hidden/frozen/pending; verified first; "Verified only" remembered; sitemap verified only.

**8. Acceptance criteria:** org pages, follows and search behave as decided.

**9. Dependencies:** S01, S02, S06 (projects section), P1.5, P1.9, P1.14. **Unresolved:** A-2, A-3.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.8-S06 — Project affiliations

**1. Identity**
- **Feature:** project owners/admins request affiliation with an organization, and verified organizations invite projects; the other side approves and confirms the type label; either side can remove; limits and 30-day expiry apply; only visible projects are listed.
- **Value:** ORG-02 projects section; your affiliation decisions.

**2. Traceability:** SRS ORG-02; plan design (`organization_projects` [PROPOSED]).

**3. Scope**
- **Included:** `POST /projects/:id/organization-affiliations { organizationId, type }` (project owner/admin; 1 pending per pair); `POST /organizations/:id/project-invites { projectId, type }` (org admin of a **verified** org; 50/org/day; rejected when the inviting admin and the project owner/admins are blocked either way — A-3); `POST /organization-affiliations/:orgId/:projectId/approve { type }` (other side confirms or changes the type → approved), `/decline`; `DELETE` (either side) → removed, `org.affiliation_removed`; expiry job (30 days); notifications both ways; project page shows approved affiliations (to viewers who can see the project) with type label.
- **Excluded:** UI (S10).
- **Edge cases:** project made private later → hidden from org page automatically (render-time check); project deleted → affiliation removed at purge.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Affiliation service + repository | New | 140 |
| Routes + Zod | New | 70 |
| Expiry job | New | 30 |
| Project page projection | Modified | 40 |
| Notifications | Modified | 50 |
| **Total** | | **~330** |

**6. Steps:** service tests → service → routes → expiry → projection.

**7. Testing plan:** request → approve with type → listed; org invite only by verified org; second pending → 409; 51st invite → 429; expiry after 30 days; either side removes; private project never listed.

**8. Acceptance criteria:** affiliations need both sides' consent and respect visibility.

**9. Dependencies:** S01, S03, P1.6, P1.7. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.8-S07 — Organization posts and sponsored labels

**1. Identity**
- **Feature:** admins of verified organizations post as the organization (recording which admin posted, 5 posts/day); followers see org posts and newly approved org opportunities in their feed; platform admins mark posts and opportunities as sponsored with a required end date (≤ 90 days) and reason; "Sponsored" is present in every DTO and rendered everywhere, without any ranking boost.
- **Value:** TRS-09, NET-06; plan T6.

**2. Traceability:** SRS TRS-09, NET-06; plan T6; plan test "[TRS-09] a sponsored listing shows the label in list, detail, feed and saved list (E2E)".

**3. Scope**
- **Included:**
  - `POST /posts` with `asOrganizationId` (P1.8): org verified, active, not frozen; actor is an org admin; 5/org/day; `posted_by_admin_id` stored (exposed only to org admins and staff); author rendered as the org; detector, mention caps, reports as posts.
  - Feed (P1.8 fan-out): followers of a verified org receive org posts and an `OrgOpportunityPublished` feed item when an org submission is approved; unverified orgs never appear in feeds.
  - Sponsored: `PUT /admin/sponsored/:targetType/:targetId { until, reason }` / `DELETE` (platform admin; `sponsored_labels` flag; `until` required and ≤ now + 90 days → else 422); audited; expiry job clears `is_sponsored` after `until`; org deletion clears immediately (S08).
  - DTO mappers: `isSponsored` always present for posts and opportunities (mapper test); notification and OG preview text include "Sponsored"; ranking code asserts no use of `is_sponsored` (unit test on sort builders).
- **Excluded:** UI (S11); paid sponsorship (P3.7, after legal review).
- **Edge cases:** org loses verification → its posts stay visible on the org page but leave followers' feeds (A-4); sponsored item under moderation hide → hidden regardless.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Post-as-org branch + limits + private admin field | Modified | 110 |
| Feed inclusion (org posts, org opportunities) | Modified | 90 |
| Sponsored admin routes + expiry job | New | 100 |
| DTO mapper changes + tests support | Modified | 80 |
| OG/notification label | Modified | 60 |
| **Total** | | **~440** |

**6. Steps:** post-as-org tests → branch → feed tests → feed → sponsored tests → routes/job → mappers → OG/notifications.

**7. Testing plan:** unverified org can't post (403); 6th org post in a day → 429; `posted_by_admin_id` hidden from public DTO; followers see org posts and approved opportunities; sponsored without end date → 422; > 90 days → 422; expiry clears label; mapper test `isSponsored` everywhere; ranking ignores sponsored; E2E label in list, detail, feed, saved, search.

**8. Acceptance criteria:** org posts and sponsored labels follow the decided rules with no ranking advantage.

**9. Dependencies:** S03, S04, P1.8, P2.4, P2.7 (sorts). **Unresolved:** A-4.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.8-S08 — Org moderation, deletion and privacy

**1. Identity**
- **Feature:** organizations are reportable (incl. impersonation), and moderators can freeze an impersonating copy immediately when a verified org reports it; org admins delete organizations with a 30-day restore window and safe handling of listings, posts, sponsored flags, affiliations, members and the slug; privacy adapters cover memberships, invites, affiliations and evidence.
- **Value:** TRS-01, PRIV-02; plan T7 (report and privacy adapters); your deletion decision.

**2. Traceability:** SRS TRS-01, PRIV-02; plan T7; plan test "org report → moderation queue".

**3. Scope**
- **Included:**
  - P1.11 `organization` target adapter (enables the enum): snapshot (name, description, website, logo ref, verified state); reasons incl. `impersonation`; `ContentModerationPort` hide/remove; **freeze**: `POST /admin/moderation/organizations/:id/freeze { reason }` (moderator/admin, audited) allowed immediately when the report comes from an admin of a verified org with reason `impersonation`; frozen → hidden from search and feeds, no posts/submissions, no new followers (existing followers kept); an **impersonation freeze** shows "This page is under review" on the page, while a **last-admin freeze** (S02) keeps the page visible normally; unfreeze audited.
  - Deletion: `DELETE /organizations/:id` (org admin, `requireRecentAuth`, confirmation) → `status = deleted`, hidden; open listings → curator-owned drafts, unverified, hidden from members, `curation` review; org posts hidden; sponsored flags cleared; `POST /organizations/:id/restore` within 30 days (org admin) → page, posts, members and affiliations back; listings stay in review.
  - Purge job (daily): deleted > 30 days and no open case → remove affiliations and member links, notify members and affiliated project owners once (`org.deleted_notice`), delete logo, `org_slug_locks` for 30 days, delete org row (verification records/audit retained per policy; evidence per 90-day rule).
  - Privacy adapters: export memberships (org, role, title, dates), invites sent/received, affiliations requested, verification requests submitted (metadata); erase: memberships and invites removed (with last-admin continuity from S02 triggered first), `posted_by_admin_id` nulled, verification request contact data removed.
- **Excluded:** UI for moderators (P1.11 queue renders the snapshot generically; small renderer in S11).
- **Edge cases:** deleting an org under an open case → purge waits; restore after purge impossible; slug lock blocks re-creation by anyone for 30 days.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Report adapter + freeze/unfreeze | New | 120 |
| Delete/restore service + routes | New | 110 |
| Purge job + slug locks + notices | New | 100 |
| Privacy adapter | New | 80 |
| Registrations | Modified | 40 |
| **Total** | | **~450** |

**6. Steps:** adapter tests → adapter → freeze → delete/restore tests → service → purge → privacy.

**7. Testing plan:** org report → moderation queue; impersonation report by a verified org admin → freeze allowed, audited; frozen org hidden from search, no posts/submissions; delete → listings hidden in curator review, posts hidden, sponsored cleared; restore within 30 days brings back page/posts/members/affiliations, listings still in review; purge removes links and notifies once; slug locked 30 days; export/erase contents; DMMF coverage.

**8. Acceptance criteria:** moderation, deletion and privacy behave as decided.

**9. Dependencies:** S01–S07, P1.11, P1.12. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.8-S09 — Web organization page and creation

**1. Identity**
- **Feature:** the organization page (header with logo, type, location, website, verification text or "Not verified by AyoungVest" with "Report impersonation", follow button, sections as tabs with infinite lists); the creation page with similar-name/website warnings and the reserved-name path; organization filters in search.
- **Value:** ORG-01/ORG-02 in the UI; plan T8.

**2. Traceability:** SRS ORG-01, ORG-02, NET-04; plan T8; files `OrganizationPage`, `OrganizationCreatePage`.

**3. Scope**
- **Included:** `OrganizationPage` (`/organizations/:slug`; `FlagRoute('organizations')`; tabs Opportunities / Projects (type labels) / Members (titles) / Challenges (hidden until P3.3); frozen and pending states (impersonation freeze shows the review notice; Follow disabled with "This page is under review" on any frozen org); follow; Report menu; `SponsoredLabel` on items); `OrganizationCreatePage` (fields per ORG-01, `TagPicker`, `CountrySelect`, logo `AvatarUploader`; warnings dialog requiring acknowledgement; reserved-name message "This name is protected — submit a verification request to continue" leading to S10's request form; limits messages); search page "Organizations" tab with filters (type, sector, country, Verified only — remembered); strings.
- **Excluded:** settings and management (S10).
- **Edge cases:** long names wrap; logo missing → initials.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `OrganizationPage.tsx` + header + tabs | New | 170 |
| `OrganizationCreatePage.tsx` + warnings dialog | New | 140 |
| Search tab + filters | Modified/new | 80 |
| Hooks, strings | New | 60 |
| **Total** | | **~450** |

**6. Steps:** component tests → page → create page → search tab → E2E.

**7. Testing plan:** E2E — verified member creates an org (warning acknowledged), sees the unverified label; visitor sees the page with `noindex`; follow works; search finds orgs with verified first; reserved name routes to verification; axe passes.

**8. Acceptance criteria:** users can create, view, follow and find organizations as decided.

**9. Dependencies:** S01, S05, P1.3 web, P1.9 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.8-S10 — Web organization settings, members, verification and affiliations

**1. Identity**
- **Feature:** org admins manage the profile and logo, delete/restore the org, invite and manage members (roles, titles, removal), request verification (domain email or documents), and handle project affiliation requests and invites; members manage their own visibility; project owners request affiliation from the project settings.
- **Value:** ORG-01, ORG-02 management UI; plan T8.

**2. Traceability:** SRS ORG-01, ORG-02, OPP-11 (verification prerequisite); plan T8; file `OrganizationSettingsPage`.

**3. Scope**
- **Included:** `OrganizationSettingsPage` tabs: Profile (edit, slug once, logo; warning that name/website changes reset verification), Members (list, invite dialog with role/title, change role, remove with confirm, last-admin messages), Verification (status, request form: domain email with code entry or document upload with type, contact; rejection reason and resubmit date; 12-month review notice), Affiliations (incoming requests with type confirm, invite a project, list with remove), Danger zone (delete with reauth; restore banner within 30 days); `MyOrganizationsPage` (invites to accept/decline, my memberships with "hide from public list" and "show on my profile" toggles, admin offers); project settings: "Affiliate with an organization" (search orgs, choose type, pending state); strings.
- **Excluded:** submissions UI (S11).
- **Edge cases:** frozen org shows read-only settings with reason; offline disables actions.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Settings shell + Profile + Danger zone | New | 110 |
| Members tab + invite dialog | New | 110 |
| Verification tab | New | 100 |
| Affiliations tab + project-side request | New | 90 |
| `MyOrganizationsPage` + hooks + strings | New | 70 |
| **Total** | | **~480** |

**6. Steps:** component tests → settings tabs → my organizations → project-side request → E2E.

**7. Testing plan:** E2E — admin invites a second admin → accepted → last-admin rule enforced; verification request by domain email (Mailpit code) → admin approves (S11 console) → "Verified organization" shown; project owner requests affiliation → org approves with type → shown on both pages; delete → restore within window; axe passes.

**8. Acceptance criteria:** org management flows work as decided.

**9. Dependencies:** S02, S03, S06, S08, P1.1 (reauth dialog). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.8-S11 — Web submissions, curator queue, sponsored and admin consoles

**1. Identity**
- **Feature:** org admins accept the partner terms and submit or edit opportunities; curators review submissions in a queue; admins verify organizations, manage reserved names, confirm admin offers and set sponsored items; posting as the organization from the composer; `SponsoredLabel` on every surface; moderator snapshot renderer for organizations.
- **Value:** OPP-11, TRS-09 in the UI; UC-07; plan T8.

**2. Traceability:** SRS OPP-11, TRS-09, UC-07; plan T8; files `OrgSubmitOpportunityPage`, `SubmissionsQueuePage`, `SponsoredLabel`.

**3. Scope**
- **Included:** `OrgSubmitOpportunityPage` (partner terms step when needed — document view + accept; P1.10 listing form reused minus verification fields; source domain hint; P2.4 pre-send notice; limits messages; "Pending review" state); org's listings list with status (pending, approved, rejected with reason, live-unverified after key edits); `SubmissionsQueuePage` (curator; filter pending; org name/verified; risk flags; approve/reject with reason; conflict-of-interest message); admin `OrgVerificationConsole` (queue, request detail, checklist, evidence viewer with audit notice, approve/reject/revoke), reserved names manager, admin-offer confirmations, appoint admin; `SponsoredManager` (admin: set/clear with end date ≤ 90 days and reason); `SponsoredLabel` component added to opportunity cards/detail/saved/search results, post cards, notification items and feed; composer "Post as <Organization>" selector for org admins of verified orgs; P1.11 organization snapshot renderer; strings.
- **Excluded:** ORG-03 reports.
- **Edge cases:** terms version changes mid-form → re-accept prompt; curator also org admin sees disabled approve with explanation.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `OrgSubmitOpportunityPage` + terms step + org listings list | New | 130 |
| `SubmissionsQueuePage` | New | 90 |
| Admin verification console + reserved names + offers | New | 130 |
| `SponsoredManager` + `SponsoredLabel` integrations | New/modified | 80 |
| Composer "post as org", snapshot renderer, strings | Modified | 50 |
| **Total** | | **~480** |

**6. Steps:** component tests → submission page → curator queue → admin consoles → sponsored → composer → E2E.

**7. Testing plan:** E2E UC-07 — member creates org → requests verification → admin approves → org admin accepts partner terms → submits listing → curator approves → listing live (verified, partner-submitted) and visible on the org page and followers' feeds; reject path shows reason; TRS-09 — admin sponsors a listing with an end date → label in list, detail, feed, saved list and search; axe passes.

**8. Acceptance criteria:** UC-07 passes; sponsored labels appear everywhere.

**9. Dependencies:** S04, S07, S08, P1.10 web, P1.11 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; UC-07 E2E passes; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S02 ──┐
  ├──▶ S03 ──▶ S04 ──┐
  │      └──▶ S06 ──▶ S05 ──▶ S09
  │      └──▶ S07 ───┤
  └──────────────────┴──▶ S08 ──▶ S10, S11
```

**Order:** S01 → S02 and S03 in parallel → S04, S06, S07 in parallel → S05 → S08 → S09, S10, S11.
**Critical path:** S01 → S03 → S04 → S08 → S11.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| ORG-01 | S01, S02, S09, S10 | unverified 403; invite/accept; last admin |
| ORG-02 | S05, S06, S09 | sections show only eligible items |
| OPP-11 | S03, S04, S11 | 403 unverified org; hidden until approved; reject reason; audit |
| TRS-09 | S07, S11 | label everywhere E2E; mapper test |
| TRS-01 | S08 | org report → queue; freeze |
| NET-04, NET-06 | S05, S07 | follow; feed |
| UC-07 | S11 | E2E |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01, S02 |
| T3 | S05 |
| T4 | S03 |
| T5 | S04 |
| T6 | S07 |
| T7 | S05 (follow), S08 |
| T8 | S09, S10, S11 |

| Plan test | Slice |
|---|---|
| Unverified member → 403; invite → accept; last admin can't leave | S01, S02 |
| Page lists only open opportunities, approved projects, active members | S05 |
| Unverified org → 403; not visible until approved; reject reason; approval audited | S04 |
| Sponsored label in list, detail, feed, saved (E2E) | S07, S11 |
| Org report → moderation queue | S08 |
| E2E UC-07 | S11 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `org.policy` (verified, frozen, admin checks) | S01 | P3.3 challenges, P3.7 billing, ORG-03 |
| Org verification + source registration | S03 | P3.6 badges (PRF-10) |
| Submission flow + conflict-of-interest rule | S04 | P3.3 challenge submissions (pattern) |
| Org page section endpoints | S05 | P3.3 adds challenges section |
| `isSponsored` + `sponsored_until` contract, `SponsoredLabel` | S07, S11 | P3.3 challenges, P3.7 paid listings |
| Org freeze + deletion lifecycle | S08 | — |

**Boundaries:**
- **P3.3:** adds the challenges section and challenge sponsorship using the same sponsored contract.
- **P3.6:** displays PRF-10 badges from `verified_at`.
- **P3.7:** paid listings set `is_sponsored` automatically — only after the legal review of paid sponsorship terms and billing (decision log).
- **ORG-03 (R3):** reach reports without personal data.

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~480 | Yes |
| S02 | ~470 | Yes |
| S03 | ~480 | Yes |
| S04 | ~480 | Yes |
| S05 | ~380 | Yes |
| S06 | ~330 | Yes |
| S07 | ~440 | Yes |
| S08 | ~450 | Yes |
| S09 | ~450 | Yes |
| S10 | ~480 | Yes |
| S11 | ~480 | Yes |
| **Total** | **~4,920** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: creation limits (3 orgs, 1/24 h), warnings, unverified label and `noindex`, reserved-names list with hidden pending pages, impersonation freeze, slug locks.
- D-b: verification request with domain email (free domains excluded) or Ethiopian registration documents, admin checklist, 7-day resubmit, 12-month review reminder, audited admin-only evidence, 90-day purge, text label in R2.
- D-c: invite-only membership with admin/member roles, at least one admin, audited role changes, silent removal with notice, profile opt-in.
- D-d: last-admin continuity (offer to oldest member; platform confirmation for verified orgs; frozen meanwhile; platform appointment).
- D-e: submissions by verified orgs only, org as source, partner terms acceptance (versioned), detector, conflict-of-interest, 20/day, key-edit re-review, revocation fallout.
- D-f: partner submission terms drafted by counsel (PM0.4-S14), flag off in production until published.
- D-g: project affiliations both directions with type labels, limits, 30-day expiry.
- D-h: organizations in search (verified first, noindex for unverified, remembered "Verified only", block rules, P1.9 normalization).
- D-i: org posts by verified orgs only with recorded admin and 5/day; sponsored by platform admins with end date ≤ 90 days, no ranking boost; paid sponsorship out of scope until legal review.
- D-j: deletion lifecycle with hidden orphaned listings, restore within 30 days, purge notices, 30-day slug lock.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-018 to D-024.

**Assumptions (please confirm or correct):**
- **A-1 (confirmed, extended):** 6-digit code, 30-minute expiry, 5 attempts; stored hashed and single-use; a new code invalidates the old one; max 3 codes per org per hour.
- **A-2 (corrected):** a frozen org can't gain new followers (Follow disabled with "This page is under review"); existing followers stay; it's removed from search and feeds. An impersonation freeze shows the review notice on the page; a last-admin freeze keeps the page visible.
- **A-3 (confirmed, extended):** blocking an org admin doesn't hide the org page or org posts (the org's voice); blocked people are hidden from its member list in both directions; that admin can't invite you to the org or invite your projects.
- **A-4 (confirmed):** after losing verification, posts stay on the org's page but leave followers' feeds, and the org can't post or submit until verified again.

**Founder / counsel actions:** provide the partner submission terms (PM0.4-S14, brief + counsel draft); seed the reserved-names list; define the free-email-domains list; set the organization verification checklist wording; legal review of paid sponsorship before P3.7.

**Risks:**
- **R-1:** impersonation before the reserved-names list is complete; mitigated by reports, freeze and the unverified label.
- **R-2:** verification workload for platform admins; mitigated by the domain-email path.
- **R-3:** org feed spam; mitigated by verified-only posting and 5/day.

**Gaps:** ORG-03 reports (R3), ORG-04 billing and paid sponsorship (P3.7 after legal review), challenges section (P3.3), PRF-10 badges (P3.6).

**Unresolved questions:** none. A-1 to A-4 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every plan task T1–T8 mapped | Yes (§7) |
| Every plan test mapped | Yes (§7) |
| ORG-01, ORG-02, OPP-11, TRS-09, TRS-01, NET-04, UC-07 covered | Yes |
| Earlier commitments (P1.3, P1.5, P1.8, P1.9, P1.10, P1.11, P1.12, P1.14, P2.1, P2.2, P2.4, P2.7) covered | Yes (§1) |
| Your decisions D-a to D-j reflected | Yes |
| Decision log updated | Yes (D-018 – D-024) |
| M0.4 legal readiness list updated | Yes (PM0.4-S14) |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; ORG-03/04, paid sponsorship, challenges, badges excluded |
