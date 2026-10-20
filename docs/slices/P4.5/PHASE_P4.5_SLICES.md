# Phase P4.5 — Other markets and database portability rehearsal: implementation, readiness and planned slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §8 "P4.5 — Other markets and database portability rehearsal"; §0.3 PORT-01 (as stated by the founder); §2.2 database conventions; P1.14 T22 (MySQL schema check); §13.2 D-12.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026), §7.4 R4 ("other markets" — **no requirements in the SRS**); PORT-01 per founder (not yet in the SRS file, Q-1).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.16/`, `P4.1/` – `P4.4/` (planned, **not built**).
**Slice ID format:** `PP4.5-Sxx`.
**Format:** mixed — S01 small code/CI slice; S02–S03 readiness/documentation slices; **S04–S07 planned, not built**, with build triggers.
**Status:** planning only. No code has been written; no rehearsal has been run.

---

## 1. Phase P4.5 scope summary

**Objective (from the plan, refined by your decisions):** keep the path to MySQL and to other markets open and measured without building either prematurely. Now: a nightly CI job generating the MySQL schema and running the core-module integration tests on MySQL 8.4, an ADR documenting search and vector gaps with effort estimates plus the Supabase option, and an inventory of every Ethiopia-specific assumption. Later (planned): the full MySQL rehearsal when the founder decides to move, and market configuration once the SRS has market requirements, a first market is chosen and Gate R3-B outcome evidence exists.

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| M0.1 / §2.2 | Raw SQL only in `*.pg.ts` with `*.mysql.md` notes; portability lint | S01, S02 |
| P1.14 T22 | PR schema check (`scripts/check-mysql-schema.ts`) stays | S01 |
| P1.9 / P3.11 | Full-text search and vector retrieval behind ports (`SearchIndex`, embeddings store) | S02, S04 |
| M0.2 | `Storage` port (Supabase Storage option) | S02 |
| P3.7 / P2.11 / P3.9 / P3.12 / P2.4 | ETB, Ethiopian calendar, tax/invoice rules, support resources, scam lists (Ethiopia-specific) | S03 |
| P3.16 | Gate R3-B outcome evidence (market expansion trigger) | S05 |

**Requirements covered:** PORT-01 (per founder) — guardrails verified continuously; R4 "other markets" — prepared (inventory) and planned.

**Your decisions for this phase (2026-10-19):**

- **Other markets:** planned, not built — markets table, per-market legal documents and consents, hosting review, curator scoped by market, geography defaults — with build triggers: SRS updated with market requirements, a first target market chosen by the founder, a legal/hosting review for it, **and the R3 outcome evidence (Gate R3-B)**. **Now: a short "Ethiopia assumptions" inventory (no code changes) listing every place Ethiopia is hard-coded** (ETB, EAT time zone, Ethiopian calendar default, tax and invoice rules, legal documents, scam lists, support resources, etc.) so adding a market is a known checklist.
- **MySQL rehearsal now = schema + core tests:** generate the MySQL schema and run the core-module tests; **keep both in scheduled CI so portability doesn't silently erode**; **document the search and vector gaps in the ADR with an estimated effort each**; **planned-not-built slice for the full rehearsal (MySQL search adapter, vector option), triggered only when the founder decides to move to MySQL.**
- **Ongoing check:** a non-blocking **nightly** CI job running schema generation and the core-module integration tests on MySQL 8.4 (search and vector tests excluded until the full rehearsal); failures open an issue for the technical lead; reviewed monthly; **3 failed nights in a row raise the issue's priority**. The P1.14 PR schema check stays.
- **Supabase:** documented only in the ADR — PostgreSQL hosting (no code change), optional Supabase Storage via the `Storage` port, authorization in the API (no RLS dependency). **ADR notes Prisma connection pooling on Supabase (transaction-mode pooler for the app vs direct connection for migrations)** and **that Supabase hosting moves data to Supabase's chosen region, so cross-border transfer needs counsel review (PDPP 1321/2024) before any real use**. **A one-off full-suite test on a free or temporary Supabase project with synthetic data only, then deleted.**

**Out of scope:** migrating production to MySQL or Supabase; any market launch.

---

## 2. Decomposition principles and methodology

**S01 (mixed):** CI and test-harness code; tests and Docker/CI config are tooling.

**S02–S03 (readiness/documentation):** owner, pass/fail, evidence.

**S04–S07 (planned, not built):** scope, estimate, dependencies, build trigger.

---

## 3. Slice overview

| Slice ID | Type | Feature / deliverable | Dependencies | Estimate | Main deliverable |
|---|---|---|---|---|---|
| PP4.5-S01 | Mixed (build now) | Nightly MySQL compatibility job | P1.14 T22, M0.1 | ~180 LOC + CI tooling | MySQL 8.4 service, provider-switching test harness, core-module test selection, nightly workflow, issue creation and 3-night escalation. |
| PP4.5-S02 | Readiness (now) | MySQL portability ADR and Supabase check | S01 | ~3–4 pd | `docs/adr/00xx-mysql-portability.md` (gaps + effort, Supabase pooling and region notes), one-off Supabase test with synthetic data, project deleted. |
| PP4.5-S03 | Readiness (now) | "Ethiopia assumptions" inventory | — | ~1–2 pd | `docs/markets/ethiopia-assumptions.md` (every hard-coded Ethiopia item, location, change needed). |
| PP4.5-S04 | Planned, not built | Full MySQL rehearsal | S01, S02 | ~450 LOC (est.) | MySQL search adapter from `*.mysql.md` notes; vector option (MySQL VECTOR or external store); search/vector tests on MySQL. |
| PP4.5-S05 | Planned, not built | Market configuration | S03 | ~450 LOC (est.) | `markets` table (country, default locale, currency, calendar, time zone, geography defaults), market resolution. |
| PP4.5-S06 | Planned, not built | Per-market legal documents, consents and hosting review | S05 | ~400 LOC (est.) + legal | Legal docs and consents per market, data hosting review per market. |
| PP4.5-S07 | Planned, not built | Curator role scoped by market | S05 | ~350 LOC (est.) | Curator/moderator scoping, market filters in admin. |

---

## 4. Slice specifications

### PP4.5-S01 — Nightly MySQL compatibility job (build now)

**1. Identity**
- **Feature:** a nightly, non-blocking CI job generates the MySQL schema from the Prisma schema, starts MySQL 8.4, applies the schema and runs the core-module integration tests against it (search and vector tests excluded); failures open or update an issue for the technical lead, and three consecutive failed nights raise its priority.
- **Value:** PORT-01 kept true over time.

**2. Traceability:** PORT-01 (founder); plan §2.2, P1.14 T22, P4.5 rehearsal row.

**3. Scope**
- **Included:** `scripts/generate-mysql-schema.ts` (reuses the P1.14 converter; outputs `prisma/mysql/schema.prisma` + `prisma db push` for the test DB); test harness switch `DB_PROVIDER=mysql` (Prisma client generated per provider; `*.pg.ts` repositories skipped via the port registry; tests tagged `@search`/`@vector`/`@pg-only` excluded — A-2); `.github/workflows/mysql-nightly.yml` (cron nightly; MySQL 8.4 service; reports summary artifact); issue automation: on failure create/update issue "MySQL nightly failing" assigned to the technical lead with the failing tests; consecutive-failure counter → label `priority:high` at 3 (A-3); success closes the issue; monthly review note in the ADR changelog.
- **Excluded:** search/vector adapters (S04).
- **Edge cases:** infrastructure failure (MySQL service didn't start) → marked infra, doesn't count toward the 3-night rule; **3 consecutive infra failures → a separate "MySQL CI broken" issue for the technical lead** so the check never silently stops (A-3).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema generation script (extends P1.14) | Modified/new | 60 |
| Test harness provider switch + tag exclusion | New | 70 |
| Issue/escalation script | New | 50 |
| Workflow + compose (tooling, excl.) | — | — |
| **Total** | | **~180** (+ tooling) |

**6. Steps:** generate schema locally → harness switch → run core tests → workflow → issue automation.

**7. Testing plan:** a fixture PostgreSQL-only column type → schema generation fails with a clear message; core tests run on MySQL in CI; failing test → issue created; third consecutive failure → `priority:high`; infra failure not counted; 3 infra failures in a row → "MySQL CI broken" issue; success closes the issue.

**8. Acceptance criteria:** MySQL compatibility of the core modules is checked every night.

**9. Dependencies:** P1.14 T22, M0.1 CI. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded (below 300 because the rest is CI tooling).

---

### PP4.5-S02 — MySQL portability ADR and Supabase check (readiness, now)

- **Deliverables:** `docs/adr/00xx-mysql-portability.md`: results of the first schema + core-test run; every gap with location and estimated effort — full-text search (P1.9 `*.pg.ts` → MySQL FULLTEXT/ngram for Ethiopic), vector retrieval (pgvector → MySQL VECTOR if available or external store), JSON operators, case-insensitive collation, sequences/ids, raw SQL files; Supabase section: Postgres hosting with no code change, optional Supabase Storage via `Storage` port, authorization in the API (no RLS), **Prisma pooling (transaction-mode pooler for the app, direct connection for migrations)**, **region/cross-border transfer needs counsel review (PDPP 1321/2024) before real use** (PM0.4-S42); one-off full-suite run on a free/temporary Supabase project with synthetic data only, results recorded, project deleted (deletion date recorded).
- **Owner:** Technical lead; Founder (review).
- **Effort:** ~3–4 pd.
- **Pass/fail:** ADR complete with an effort estimate per gap; Supabase test recorded and the project deleted; no real data used.
- **Evidence:** the ADR.

### PP4.5-S03 — "Ethiopia assumptions" inventory (readiness, now)

- **Deliverables:** `docs/markets/ethiopia-assumptions.md` — table of every Ethiopia-specific assumption: item (ETB currency, EAT time zone, Ethiopian calendar default for am/om, `Intl` locale `am-ET`, phone formats, tax/VAT and invoice rules, Chapa payment provider, legal documents and Proclamation references, official sources allow-list, scam phrase lists, care support resources and emergency numbers, geography vocab, StartupET pointer, opportunity defaults), where it lives (file/config/content), and what a new market would need; owner per item; no code changes except one line in the PR template: **"Adds an Ethiopia-specific assumption? If yes, update the Ethiopia assumptions list."** (checkbox, A-4).
- **Owner:** Technical lead; Founder.
- **Effort:** ~1–2 pd.
- **Pass/fail:** inventory covers all modules (checked with a code search for `ETB`, `Africa/Addis_Ababa`, `ET`, calendar defaults) and is linked from the market slices' build trigger.
- **Evidence:** the inventory.

### PP4.5-S04 — Full MySQL rehearsal (planned, not built)
- **Scope:** implement the MySQL search adapter from the `*.mysql.md` notes; vector option (MySQL VECTOR if the target supports it, else an external vector-store adapter behind the existing port); run search and vector tests on MySQL; update the ADR.
- **Est.:** ~450 LOC. **Dependencies:** S01, S02.
- **Build trigger:** the founder decides to move to MySQL (decision log).

### PP4.5-S05 — Market configuration (planned, not built)
- **Scope:** `markets` table (country, default locale, currency, calendar default, time zone, legal docs per market, opportunity geography defaults); market resolution per user/organization; replace hard-coded items from the S03 inventory with market config.
- **Est.:** ~450 LOC. **Dependencies:** S03.
- **Build trigger:** SRS updated with market requirements; first target market chosen by the founder; legal/hosting review for it; Gate R3-B outcome evidence recorded (decision log).

### PP4.5-S06 — Per-market legal documents, consents and hosting review (planned, not built)
- **Scope:** legal documents and consents per market (P1.12 consent versions per market); data hosting review per market (transfer basis).
- **Est.:** ~400 LOC + counsel. **Dependencies:** S05. **Build trigger:** as S05.

### PP4.5-S07 — Curator role scoped by market (planned, not built)
- **Scope:** curator/moderator roles scoped to markets; admin queues and filters by market.
- **Est.:** ~350 LOC. **Dependencies:** S05, P1.2. **Build trigger:** as S05.

---

## 5. Dependency graph and order

```
Now:      S01 ──▶ S02 ;  S03
Planned:  S04 (after S01, S02)    S05 ──▶ S06, S07
```

---

## 6. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Status |
|---|---|---|
| PORT-01 (founder) | S01, S02, S04 | Nightly check + ADR built; full rehearsal planned |
| R4 "other markets" | S03, S05–S07 | Inventory now; config planned |
| Supabase option | S02 | Documented + one-off test |

---

## 7. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Provider-switching test harness + tags | S01 | S04, future DB work |
| Ethiopia assumptions inventory | S03 | S05–S07; any future market |

---

## 8. LOC and effort summary

| Slice | Estimate | Status |
|---|---|---|
| S01 | ~180 LOC + tooling | Build now |
| S02 | ~3–4 pd | Now |
| S03 | ~1–2 pd | Now |
| S04–S07 | ~1,650 LOC (est.) + legal | Planned, not built |

---

## 9. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: markets planned, not built; Ethiopia assumptions inventory now; triggers incl. SRS update, first market, legal/hosting review and Gate R3-B evidence.
- D-b: rehearsal now = schema + core tests in scheduled CI; search/vector gaps with effort in the ADR; full rehearsal planned, triggered by a decision to move.
- D-c: nightly non-blocking MySQL job; issue for technical lead; monthly review; priority raised after 3 failed nights.
- D-d: Supabase documented (pooling, region/cross-border counsel review) with a one-off synthetic-data test, project deleted.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-142 to D-146.

**M0.4 list:** new PM0.4-S42 (Supabase hosting cross-border transfer review — only before any real use).

**Assumptions — answered by you (2026-10-19):**
- **A-1 (confirmed):** nightly CI job with a monthly review; the earlier "e.g. monthly" was superseded.
- **A-2 (confirmed):** "core modules" = every module's integration tests except `@search`, `@vector` and `@pg-only`.
- **A-3 (confirmed, extended):** the workflow creates the issue for the technical lead; infra failures don't count toward the 3-night rule, **but 3 consecutive infra failures open a separate "MySQL CI broken" issue.**
- **A-4 (confirmed, extended):** the inventory is kept current; **the PR template gets the checkbox "Adds an Ethiopia-specific assumption? If yes, update the Ethiopia assumptions list."**

**Unresolved questions:** none.

---

## 10. Final completeness audit

| Check | Result |
|---|---|
| Plan items mapped (markets, PORT-01 rehearsal, Supabase) | Yes (§6) |
| SRS gap respected (no market build without requirements) | Yes |
| Your decisions D-a to D-d reflected | Yes |
| Decision log updated | Yes (D-142 – D-146) |
| M0.4 list updated | Yes (S42) |
| Build triggers explicit | Yes |
| No scope leakage | Yes |
