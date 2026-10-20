# Phase P3.7 — Payments: organization subscriptions and paid listings: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "P3.7 — Payments" (tasks T1–T9), §13.2 D-6.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.6/` (planned, **not built**).
**Slice ID format:** `PP3.7-Sxx`.
**Status:** planning only. No code has been written.

**Build scope (your decision, D-069):** **foundations only now** — S01–S03 are built in R3; S04–S07 are **planned but not built** until the payment provider is chosen (D-6), counsel/an Ethiopian accountant confirms the tax and invoice requirements (LEG-07), and the paid-sponsorship legal review (D-023) is complete. Everything sits behind the locked `payments` flag.

---

## 1. Phase P3.7 scope summary

**Objective (from the plan, refined by your decisions):** prepare organization subscriptions and paid listings safely: a provider-neutral payment port, the full data model (incl. invoice fields), a fake adapter with tests, idempotent webhook storage, hard rules that payments never buy trust or touch projects, and a readiness slice that gates any build-out and enablement on legal, tax and provider decisions.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| ORG-04 | "Let organization admins buy a subscription or paid listing through an approved payment provider, with invoices." | S01, S02 (foundations); S04–S07 (planned) |
| SI-08 | Payment provider (R3) | S02 port; S04 adapter (planned) |
| LEG-07 | "Payments need a business license, tax registration and a payment provider agreement before they are switched on." | S01 (locked flag), S03 |
| LEG-02 / C-4 | No payments related to projects or fundraising | S02 (domain rule + tests) |
| TRS-09 | Paid listings labelled "Sponsored" | S05 (planned) |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P2.1 | Locked `payments` flag; unlock only by a migration referencing a signed legal approval in `docs/legal/` (CI check) | S01, S03 |
| P2.8 / D-023 | Paid sponsorship out of scope until legal review; sponsored items never get ranking boosts; end date ≤ 90 days | S02 (rules), S03, S05 (planned) |
| P3.6 / D-067 | Any paid reporting tier keeps "<10" and fixed periods | S02 (plan rule tests) |
| P3.5 | Spreadsheet escaping for exports | S06 (planned) |
| P2.2 | Transactional emails | S06 (planned) |

**Your decisions for this phase (2026-10-19):**

- **Depth:** build now the payment port interface, the data model (plans, orders, payment attempts, webhook events with idempotency), the fake adapter with tests, the locked `payments` flag and the readiness slice tracking D-6, LEG-07 and the paid-sponsorship legal review. **Plan but don't build** checkout, invoices and payment UI until D-6 is decided and counsel confirms Ethiopian tax and invoice requirements (LEG-07). Recorded in the decision log.
- **Subscriptions:** plans bundle non-trust conveniences only (e.g. more sponsored-listing days, higher submission/partner-file limits, extended report history under "<10" rules, more admin seats). **Hard rule:** never verification, badges, ranking boosts, curator priority or review bypass — **tests check that no plan field can affect verification, badges, ranking, curator queues or review**. Plan contents and prices are placeholders until the founder defines them before enablement, with counsel review of the pricing page and terms. Sponsored-listing benefits remain subject to the paid-sponsorship legal review (D-023).
- **Paid listings:** only curator-approved listings/challenges of verified orgs can be sponsored; paying never skips review; "Sponsored" label everywhere; no ranking or personalization boost; ≤ 90 days per purchase; moderation hide/remove or early close stops the sponsorship, with refunds/credits per a counsel-reviewed refund policy; no sponsored slots in R3. **Before enablement the founder defines what sponsorship actually offers** (e.g. a labelled "Sponsored" section in the weekly digest, or inclusion in AyoungVest's social posts) without affecting ranking or personalization, reviewed by counsel with the paid-sponsorship terms. Until then, paid listings are planned, not built.
- **Invoices:** design documented now (sequential numbering per fiscal year, seller and buyer legal names and TINs, ETB amounts with VAT lines, PDF in Amharic and English, credit notes for refunds — issued invoices never edited, retention to confirm, provider receipt or government e-invoice via an adapter if mandatory). **Build only after an Ethiopian accountant or counsel confirms** VAT, TIN, numbering, fiscal-device or e-invoicing and retention requirements (M0.4 item with lead time). **Build now only the data model fields** (seller/buyer legal name, TIN, tax lines, invoice number sequence) to avoid a later migration redesign.

**Out of scope (R3 build):** real provider adapters, checkout, webhooks endpoint exposure, activation, sponsorship purchase, invoices, billing UI — all planned in S04–S07.

**Phase dependants:** P4.x (enablement after readiness), ORG-04 completion.

---

## 2. Decomposition principles and methodology

**Principles:** foundations that don't depend on provider or tax rules are built now (model, port, fake adapter, idempotent event storage, safety rules, lock); everything rule-dependent is fully planned so it can be built later without redesign. Built slices follow TDD; planned slices list their future tests.

**LOC methodology:** unchanged. Estimates for planned slices are indicative and will be re-estimated when D-6/LEG-07 are decided.

---

## 3. Slice overview

| Slice ID | Status | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|---|
| PP3.7-S01 | **Build now** | Billing data model and locked flag | P2.1, P2.8 | ~380 | Migration (products/plans, subscriptions, orders, payment attempts, webhook events, sponsorships, invoices with tax fields and number sequence), locked `payments` flag, readiness unlock rule. |
| PP3.7-S02 | **Build now** | Payment port, fake adapter and safety rules | S01 | ~400 | `PaymentProvider` port, `FakePaymentProvider`, idempotent webhook-event store service (internal), domain rules: no project targets, no trust advantages, sponsorship constraints; tests. |
| PP3.7-S03 | **Build now (readiness)** | Payments readiness | S01, S02 | ~1–2 pd | `docs/legal/payments-readiness.md` tracking D-6, LEG-07, paid-sponsorship review, tax/invoice confirmation, pricing/terms, refund policy, sponsorship offering; unlock migration criteria. |
| PP3.7-S04 | Planned | Provider adapter, checkout and webhooks | S02, D-6 | ~450 (indicative) | Chosen provider adapter (Chapa/Telebirr), checkout endpoint, webhook route (raw body, signature, idempotency). |
| PP3.7-S05 | Planned | Activation, subscriptions and sponsorships | S04, D-023 review | ~450 (indicative) | Subscription periods and renewal checks, sponsorship purchase/activation/expiry, early-stop and refund/credit handling. |
| PP3.7-S06 | Planned | Invoices and credit notes | S04, tax confirmation | ~450 (indicative) | Numbering per fiscal year, bilingual PDF, credit notes, retention, optional e-invoice adapter. |
| PP3.7-S07 | Planned | Admin products and billing UI | S04–S06 | ~480 (indicative) | `ProductsPage`, pricing page, `OrgBillingPage`, `CheckoutResultPage`, invoices list. |

---

## 4. Shared definitions

**Data model (`p3_7_payments`, built in S01):**
- `products`: `code` PK, `kind` `{ subscription_plan, paid_listing }`, `name_key`, `description_key`, `price_minor`, `currency` (ETB default), `period_days?`, `benefits` Json (allow-listed keys only: `sponsored_days_per_month`, `submission_limit_per_day`, `partner_files_per_day`, `report_history_months`, `admin_seats`), `active`, `placeholder` bool (true until the founder defines real plans).
- `subscriptions`: `id`, `organization_id`, `product_code`, `status` `{ pending, active, past_due, cancelled, expired }`, `current_period_start?`, `current_period_end?`, `cancel_at_period_end`.
- `orders`: `id`, `organization_id`, `product_code`, `target_type?` `{ opportunity, challenge }`, `target_id?`, `quantity_days?`, `amount_minor`, `currency`, `status` `{ created, awaiting_payment, paid, failed, cancelled, refunded }`, `created_by`, timestamps.
- `payment_attempts`: `id`, `order_id`, `provider`, `provider_ref` UNIQUE, `status`, `checkout_url?`, timestamps.
- `payment_webhook_events`: (`provider`, `provider_event_id`) PK, `event_type`, `order_ref?`, `amount_minor?`, `currency?`, `provider_status?`, `provider_occurred_at?`, `received_at`, `signature_valid` bool, `body_hash`, `processed_at?`, `result?` — a **redacted record**: personal fields (names, phone numbers, emails, payment account details) are dropped before storage; retained for the financial-record retention period confirmed by the accountant (PM0.4-S30); full bodies only if a provider requires them, encrypted with a short expiry (decided in S04) — A-1.
- `sponsorships`: `id`, `target_type`, `target_id`, `order_id`, `starts_at`, `ends_at`, `stopped_at?`, `stop_reason?`.
- `invoices`: `id`, `number` UNIQUE, `fiscal_year`, `organization_id`, `order_id`, `seller_legal_name`, `seller_tin`, `buyer_legal_name`, `buyer_tin?`, `currency`, `subtotal_minor`, `tax_lines` Json (`[{ name, rate_bp, amount_minor }]`), `total_minor`, `language` `{ am, en, both }`, `pdf_key?`, `issued_at?`, `kind` `{ invoice, credit_note }`, `credit_for_invoice_id?`.
- `invoice_number_sequences`: (`fiscal_year`, `series`) PK, `next_value` (row-locked increments).

**Hard rules (S02, tested):** product targets never include projects; plan `benefits` keys are an allow-list with no field readable by verification, badge, ranking, curator-queue or review code (import-boundary test + key allow-list test); sponsorships ≤ 90 days and only for curator-approved listings of verified orgs.

---

## 5. Detailed slice specifications

### PP3.7-S01 — Billing data model and locked flag (build now)

**1. Identity**
- **Feature:** the complete billing schema (incl. invoice tax fields and number sequences), the `billing` module skeleton, placeholder products, and the locked `payments` flag whose unlock migration requires signed approvals referenced in `docs/legal/payments-readiness.md`.
- **Value:** ORG-04 foundation; LEG-07 lock; plan T1, T9 (flag part).

**2. Traceability:** SRS ORG-04, LEG-07; plan T1, T9; P2.1 locked-flag rule (D-…P2.1).

**3. Scope**
- **Included:** §4 migration + P1.12 classification (TINs and legal names are organization data; invoices retained per confirmed retention later); module `apps/api/src/modules/billing/` skeleton (`index.ts`, repositories); seed of placeholder products (`placeholder = true`, not purchasable); P2.1 registry: `payments` already `locked` (from P2.1) — verify `lockedReason: 'LEG-07 / D-6 / D-023'`, `readinessDoc: 'docs/legal/payments-readiness.md'`; P2.1 unlock CI check extended to require references to **all** of: licence, tax registration, provider agreement, tax/invoice confirmation, paid-sponsorship review, **a security review of the payment code with no open critical or high findings**, and **the founder's sign-off** (name, date) recorded in the unlock migration (A-2); no routes exposed (all billing routes return 404 while locked).
- **Excluded:** port and rules (S02).
- **Edge cases:** invoice number sequence concurrency → row lock (tested now).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration + classification | New | 160 |
| Module skeleton + repositories | New | 120 |
| Invoice number sequence service (row-locked) | New | 50 |
| Placeholder product seed | New | 20 |
| Flag/unlock CI check extension | Modified | 30 |
| **Total** | | **~380** |

**6. Steps:** schema → repositories → sequence service with concurrency test → seed → CI check.

**7. Testing plan:** migration applies (and passes the MySQL portability check); sequence produces gap-free unique numbers under concurrency; placeholder products not purchasable; flag locked and unlock migration without all references fails CI.

**8. Acceptance criteria:** the schema supports later checkout, activation and invoices without redesign; payments stay locked.

**9. Dependencies:** P2.1, P2.8. **Unresolved:** A-1, A-2.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.7-S02 — Payment port, fake adapter and safety rules (build now)

**1. Identity**
- **Feature:** a provider-neutral `PaymentProvider` port, a `FakePaymentProvider` for tests, an internal webhook-event service with signature-result recording and idempotency, and domain rules (no project targets, no trust advantages, sponsorship constraints) with tests.
- **Value:** ORG-04/SI-08 foundations; LEG-02/C-4; your hard rules; plan T2 (domain), T3 (port + fake).

**2. Traceability:** SRS ORG-04, SI-08, LEG-02, C-4; plan T2, T3; plan tests ([LEG-02] project target rejected; replayed webhook no duplicate; bad signature → 400 — exercised via the internal service with the fake adapter).

**3. Scope**
- **Included:** `domain/product.ts` (`validateProduct` — targets only `opportunity | challenge`; project → reject; benefits keys allow-listed); `domain/subscription.ts` (period math, pure); `domain/sponsorship.ts` (≤ 90 days; target must be curator-approved, open, verified org; stop rules on hide/remove/close); `domain/invoice-number.ts` (format per series/fiscal year — format configurable, final format after accountant confirmation); `PaymentProvider` port (`createCheckout`, `verifyWebhook(headers, rawBody)`, `fetchStatus`, `refund?`); `FakePaymentProvider` (deterministic events, signature with a test secret); `application/webhook-events.service.ts` (internal: `record(provider, headers, rawBody)` → verify via port → map to the redacted record through a provider-specific `redact()` allow-list (event id, type, order reference, amount, currency, status, timestamps) + `body_hash` → store (PK dedupe) → return `duplicate | invalid_signature | accepted`) — no public route yet; tests: no plan field reaches verification/badge/ranking/curator/review modules (dependency-cruiser rule: those modules can't import `billing`; benefits consumption limited to an explicit `PlanLimitsQuery` used only by quota code) — your hard rule.
- **Excluded:** real adapters, endpoints (S04).
- **Edge cases:** event with valid signature but unknown order → stored, flagged for review.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Domain rules (product, subscription, sponsorship, invoice number) | New | 150 |
| `PaymentProvider` port + `FakePaymentProvider` | New | 110 |
| Webhook-events service (internal) | New | 80 |
| `PlanLimitsQuery` + dependency rules | New | 60 |
| **Total** | | **~400** |

**6. Steps:** domain tests → domain → port + fake → events service tests → service → boundary rules.

**7. Testing plan:** `[LEG-02]` product with a project target → rejected; benefits key outside allow-list → rejected; depcruise fails if verification/badges/ranking/curation/review import billing; sponsorship > 90 days or unapproved target → rejected; fake webhook accepted once, replay → duplicate, bad signature → invalid; stored record contains only allow-listed fields (a fake payload with name, phone, email and account number → none stored), plus the body hash; invoice numbering format deterministic.

**8. Acceptance criteria:** payments can't buy trust or touch projects, and webhook handling is idempotent by design.

**9. Dependencies:** S01. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.7-S03 — Payments readiness (build now, readiness)

- **Deliverable:** `docs/legal/payments-readiness.md` with a checklist and evidence links:
  - [ ] D-6 payment provider chosen (Chapa/Telebirr or other), sandbox access, provider agreement signed (LEG-07).
  - [ ] Business licence and tax registration recorded (LEG-07).
  - [ ] Ethiopian accountant/counsel confirmation of VAT, TIN, invoice numbering, fiscal-device or e-invoicing, and retention requirements (PM0.4-S30).
  - [ ] Paid-sponsorship legal review complete (D-023), incl. the sponsorship offering defined by the founder (e.g. labelled digest section, social posts) with no ranking/personalization effect (PM0.4-S31).
  - [ ] Subscription plan contents and prices defined by the founder; pricing page and terms reviewed by counsel (PM0.4-S31).
  - [ ] Refund/credit policy reviewed by counsel (PM0.4-S31).
  - [ ] Data processing terms of the provider; Privacy Notice and data inventory updated.
  - [ ] Build-out of S04–S07 completed and security-reviewed (P2.12-style internal review + pen-test scope extension).
  - [ ] Security review of the payment code complete with no open critical or high findings (A-2).
  - [ ] Unlock migration prepared with references to the signed documents and the founder's sign-off (CI check, S01).
- **Owner:** Founder; Counsel; Ethiopian accountant; Technical lead.
- **Effort (estimate):** 1–2 pd internal (excluding external advisers).
- **Pass/fail:** S04–S07 may be built only when D-6 and the tax/invoice confirmation are recorded; the `payments` flag may be unlocked only when every item is checked.
- **Evidence:** `docs/legal/payments-readiness.md`.

---

### PP3.7-S04 — Provider adapter, checkout and webhooks (planned, not built)

- **Planned feature:** the chosen provider's adapter (Chapa first per plan proposal; Telebirr if chosen) implementing the port; `POST /organizations/:id/checkout { productCode, targetType?, targetId?, days? }` (org admin of a verified org; product active and non-placeholder; sponsorship rules from S02; creates order + payment attempt; redirect URL); `POST /webhooks/payments/:provider` (raw body parsing on this route only, signature verification, idempotent via `payment_webhook_events`, `fetchStatus` reconciliation, order status updates); reconciliation job for stuck attempts; audit; rate limits.
- **Planned tests:** `[ORG-04]` fake/sandbox webhook succeeded → order paid; replay → no duplicate; bad signature → 400; non-org-admin can't check out; project target rejected.
- **Build trigger:** D-6 recorded in S03.

### PP3.7-S05 — Activation, subscriptions and sponsorships (planned, not built)

- **Planned feature:** activation on `paid` (subscription period start/end; plan limits applied via `PlanLimitsQuery` only to quotas); `subscription-renewal-check` job (period end, `past_due`, cancel at period end); sponsorship purchase activation sets `is_sponsored` with `sponsored_until` (P2.8 contract; no ranking boost), `sponsorship-expiry` job; early stop on moderation hide/remove or early close with refund/credit per policy; the founder-defined sponsorship offering (e.g. labelled digest section) implemented only after D-023 review; notifications to org admins.
- **Planned tests:** `[TRS-09]` sponsorship sets the label and expiry removes it; early stop on hide; no ranking change (sort tests ignore sponsored); plan limits change quotas only.
- **Build trigger:** S04 built + paid-sponsorship review and plan definitions recorded in S03.

### PP3.7-S06 — Invoices and credit notes (planned, not built)

- **Planned feature:** invoice generation on `paid` using the confirmed rules: sequential numbering per fiscal year (S01 sequence), seller and buyer legal names and TINs, ETB amounts with VAT lines (rate from config confirmed by the accountant), bilingual PDF (Amharic and English) rendered privately and downloadable by org admins, **credit notes** for refunds (issued invoices never edited), retention per confirmation, optional adapter for a mandatory provider receipt or government e-invoice/fiscal device; invoice emails (transactional); CSV export of invoices with spreadsheet escaping.
- **Planned tests:** invoice numbers gap-free per fiscal year; credit note references the invoice; totals and VAT computed correctly; bilingual PDF renders Ethiopic; only org admins download.
- **Build trigger:** tax/invoice confirmation recorded (PM0.4-S30).

### PP3.7-S07 — Admin products and billing UI (planned, not built)

- **Planned feature:** admin `ProductsPage` (create/edit plans and paid-listing products with allow-listed benefits, prices in ETB, activate/deactivate; audited); public pricing page (counsel-reviewed text); `OrgBillingPage` (current plan, renewals, purchases, sponsorships with status and dates, invoices); `CheckoutResultPage` (success/failure/pending, reconciliation); "Sponsor this listing" entry on approved listings/challenges.
- **Planned tests:** E2E with the fake/sandbox provider — buy a plan, receive an invoice, sponsor a listing (label shown, no ranking change), cancel at period end; non-admin can't access billing.
- **Build trigger:** S04–S06 built.

---

## 6. Dependency graph and order

```
Built now:   S01 ──▶ S02 ──▶ S03 (readiness)
Planned:     S03 (D-6) ──▶ S04 ──▶ S05 (D-023 review)
                              └──▶ S06 (tax confirmation) ──▶ S07
```

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Status |
|---|---|---|
| ORG-04 | S01, S02 (built); S04–S07 (planned) | Partially built |
| SI-08 | S02 (port); S04 (adapter, planned) | Partially built |
| LEG-07 | S01, S03 | Built (lock + readiness) |
| LEG-02 / C-4 | S02 | Built |
| TRS-09 (paid) | S05 | Planned |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S02 |
| T3 | S02 (port + fake); S04 (sandbox adapter, planned) |
| T4 | S04 (planned) |
| T5 | S05 (planned) |
| T6 | S06 (planned) |
| T7 | S07 (planned) |
| T8 | S07 (planned) |
| T9 | S01, S03 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `PaymentProvider` port, `FakePaymentProvider` | S02 | S04 adapters |
| Webhook-events idempotency service | S02 | S04 route |
| `PlanLimitsQuery` (quota-only) | S02 | Quota code (submissions, partner files, report history, seats) |
| No-trust-advantage dependency rules | S02 | CI (depcruise) |
| Invoice schema + number sequence | S01 | S06 |

**Boundary:** no billing code may influence verification, badges, ranking, personalization, curator queues or review; any change to that rule needs a decision-log entry.

---

## 9. Budget summary

| Slice | Status | Estimate |
|---|---|---|
| S01 | Build now | ~380 LOC |
| S02 | Build now | ~400 LOC |
| S03 | Build now (readiness) | ~1–2 pd |
| S04 | Planned | ~450 LOC (indicative) |
| S05 | Planned | ~450 LOC (indicative) |
| S06 | Planned | ~450 LOC (indicative) |
| S07 | Planned | ~480 LOC (indicative) |
| **Built in R3** | | **~780 LOC + 1–2 pd** |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: foundations only now; checkout, invoices and UI planned until D-6 and tax/invoice confirmation (decision log).
- D-b: subscription plans give non-trust conveniences only, enforced by tests; placeholders until the founder defines plans; counsel reviews pricing/terms.
- D-c: paid listings only for approved listings of verified orgs, labelled, no boost, ≤ 90 days, early stop with refund/credit; the sponsorship offering defined by the founder and reviewed by counsel before build.
- D-d: invoice design documented; only data-model fields built now; build after accountant/counsel confirmation.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-069 to D-071. **M0.4:** PM0.4-S30 (tax/invoice confirmation), PM0.4-S31 (paid sponsorship, pricing/terms, refund policy).

**Assumptions (please confirm or correct):**
- **A-1 (corrected):** webhook events are stored as redacted records (event id, type, order reference, amount, currency, status, timestamps, signature result, body hash); personal fields dropped; kept for the accountant-confirmed financial retention period; full bodies only if a provider requires them, encrypted with a short expiry (decided in S04).
- **A-2 (confirmed, extended):** unlocking requires all five readiness documents **plus** a security review of the payment code with no open critical/high findings **and** the founder's sign-off recorded in the unlock migration.

**Founder / counsel actions:** D-6 provider choice and agreement; licence and tax registration; accountant confirmation of tax/invoice rules (PM0.4-S30, lead time 3–6 weeks); paid-sponsorship review, sponsorship offering, plan contents, pricing page, terms and refund policy (PM0.4-S31).

**Risks:**
- **R-1:** building to the wrong tax rules — avoided by deferring invoices.
- **R-2:** paid features eroding trust — hard rules and dependency tests.
- **R-3:** provider integration differences — port design keeps them isolated.

**Gaps:** checkout, activation, invoices and billing UI are planned only (S04–S07).

**Unresolved questions:** none. A-1 and A-2 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T9 mapped | Yes (§7; built vs planned marked) |
| Plan tests mapped | Yes (S02 built; S04–S05 planned) |
| ORG-04, SI-08, LEG-07, LEG-02, TRS-09 covered | Yes (built or planned) |
| Your decisions D-a to D-d reflected | Yes |
| Decision log and M0.4 updated | Yes (D-069 – D-071; PM0.4-S30, S31) |
| Built slices sized; planned slices have build triggers | Yes |
| No scope leakage | Yes; nothing payment-facing is enabled |
