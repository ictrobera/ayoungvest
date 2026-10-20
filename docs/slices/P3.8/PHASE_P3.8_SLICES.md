# Phase P3.8 — Feed relevance ranking and people suggestions: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "P3.8 — Feed relevance ranking and people suggestions" (tasks T1–T5).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/`, `P3.1/` – `P3.7/` (planned, **not built**).
**Slice ID format:** `PP3.8-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P3.8 scope summary

**Objective (from the plan, refined by your decisions):** a transparent, capped relevance ranking becomes the default feed (with a remembered "Latest" toggle and a "Why am I seeing this?" line per post), and people suggestions with visible reasons respect strict privacy exclusions, opt-out and dismissals; both are piloted with a cohort against written success and stop criteria before wider rollout.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| NET-06 (R3) | "… newest first in R1, with relevance ranking added from R3." | S01, S02, S06 |
| NET-13 | "Suggest people to connect with based on shared sectors, skills, projects and needs, and show the reason for each suggestion." | S03, S04, S06 |
| PERF-02 | Ranked feed p95 < 500 ms | S02 |
| PRIV-01 | Minimal signals; opt-out | S03, S04 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.5 | Blocks, connections, pending requests, decline cooldown (90 days), "hide my connections list" placeholder | S03, S04 |
| P1.8 | Feed candidates and keyset pagination; "Latest" behaviour | S02 |
| P2.6 | Shares reference originals (ranking treats shares as references) | S01 |
| P2.8 | Organizations in feeds (verified only); sponsored never boosted | S01 |
| P1.11 | Open moderation cases and confirmed removals | S01 |
| P1.13 | Settings registry (audited weights) | S01 |
| P2.1 | `feed_ranking`, `people_suggestions` flags and cohorts | S02, S04, S05 |
| P2.12 | Meaningful-activity metric | S05 |
| P1.12 | Export/erase adapters; Privacy Notice items | S04 |

**Your decisions for this phase (2026-10-19):**

- **Ranking:** ranked is the default once `feed_ranking` is on; a "Latest" toggle (newest first) is remembered per user. Signals: recency, engagement (likes, comments, shares) **with a capped weight** so popular posts can't crowd everything out, affinity (connection, follow, project team), and diversity. **Never used:** sponsored status, payments, verification badges (display only), protected attributes, view tracking, **time spent on a post or any view data**. **Down-ranking only for content under an open moderation case or confirmed by a moderator** — automated scam-detector flags alone don't down-rank (they show warnings; many are honest funding posts). **At most 2 posts in a row from the same author or organization.** **Posts from the last 24 hours always have a chance to appear.** Each post shows a "Why am I seeing this?" line ("From your connection", "Popular in your network", "New member in your network"). Weights in config, documented in `docs/ranking.md`; **weight changes are audited and recorded there with date and reason**.
- **Newcomer boost:** posts from members who joined in the last 30 days get a small, capped boost within their connections' feeds — **only verified members in good standing** (no restrictions, no open moderation case), **never content with an open report**; no boost for staff or organizations; shown in the "why" text; weight checked in the pilot.
- **Suggestions:** users can opt out of appearing in others' suggestions (Settings) — **opt-out removes them from all precomputed suggestions within 24 hours** — and dismiss suggestions (hidden for 90 days). Only members-visible/public profiles are suggested (members-only profiles only to members). Reasons never reveal hidden data (mutual connection counts only if the connections list isn't hidden; the P1.5 "hide my connections" placeholder becomes real here). **Never suggested:** blocked pairs (either direction), people who declined your connection request (within the P1.5 cooldown), people with a pending request from you, connected users, restricted or invisible users. **Location only at country level**, never city. **Never used:** email or phone lookups, message history, profile views. Max 50 precomputed per user, recomputed daily for users active in the last 30 days.
- **Pilot:** both flags enabled for a pilot cohort first; **success and stop criteria written down before the pilot starts** in the decision log (e.g. meaningful-activity rate not lower than Latest; report and hide rate not higher; acceptance rate from suggestions above an agreed level); compare ranked vs Latest/no suggestions with aggregates only (≥ 10); small cohorts indicative only; pilot users can switch to Latest or turn off suggestions any time; founder decides rollout after 4 weeks, recorded in the decision log. Ranking and suggestions (signals used, opt-out) described in the Privacy Notice.

**Out of scope:** machine-learned ranking; contact/phone-book import; ads; ranking of opportunities (P2.7 has its own sort).

**Phase dependants:** P3.11 (AI may reuse suggestion reasons), R3 gate.

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Ranking domain → ranked feed API → suggestion domain and job → suggestion API and privacy settings → pilot evaluation → web. TDD: property tests for monotonicity and caps, diversity and exploration rules, exclusion tests for suggestions, perf test (k6).

**LOC methodology:** unchanged. Estimates only.

---

## 3. Slice overview

| Slice ID | Type | Feature | Dependencies | Estimate | Main deliverable |
|---|---|---|---|---|---|
| PP3.8-S01 | Code | Ranking domain and weights | P1.8, P1.11, P1.13 | ~430 LOC | Pure scorer (recency, capped engagement, affinity, newcomer boost, moderation down-rank), diversity ≤ 2, 24 h exploration, "why" reasons, audited weights. |
| PP3.8-S02 | Code | Ranked feed API | S01, P1.8 | ~420 LOC | Candidate set, Redis rank snapshots and cursor, Latest preference, "why" in DTOs, flag, perf. |
| PP3.8-S03 | Code | Suggestion scoring and precompute | P1.5, P1.3, P1.6 | ~470 LOC | Candidate sources, exclusions, country-level matching, weighted overlap, privacy-safe reasons, daily job, 24 h opt-out removal. |
| PP3.8-S04 | Code | Suggestions API and privacy settings | S03 | ~350 LOC | `GET /suggestions/people`, dismiss (90 days), opt-out, real "hide my connections" setting, export/erase, flag. |
| PP3.8-S05 | Mixed | Pilot evaluation | S02, S04, P2.12 | ~300 LOC + ~2 pd | Arm assignment via cohorts, aggregate comparison metrics (≥ 10), written criteria, rollout decision. |
| PP3.8-S06 | Code | Web feed mode, reasons and suggestions | S02, S04 | ~420 LOC | `FeedModeToggle`, "Why am I seeing this?", `SuggestionsList` with reasons, dismiss, settings. |

---

## 4. Shared definitions

**Ranking score (S01):** `score = recency(t; half-life 24 h) × (1 + min(capE, log(1 + likes + 2·comments + 2·shares))) × affinity × newcomer × moderation`, where `affinity` ∈ {connection 1.5, project team 1.3, followed 1.0}, `newcomer` = 1 + small capped boost when eligible, `moderation` = down-rank factor (< 1) only for open case or moderator-confirmed content; then diversity pass (max 2 consecutive per author/org) and exploration pass (reserve slots so posts < 24 h old always appear within the first pages); all constants in the settings registry (`ranking.*`), audited.

**Data model (`p3_8_suggestions`):**
- `people_suggestions`: (`user_id`, `candidate_id`) PK, `score`, `reasons` Json, `computed_at`.
- `suggestion_dismissals`: (`user_id`, `candidate_id`) PK, `dismissed_at` (hidden for 90 days).
- `user_preferences.settings.network = { suggestionsOptOut: bool, hideConnectionsList: bool, suggestionsEnabled: bool }`, `settings.feed = { mode: 'ranked' | 'latest' }`.
- `feed_rank_snapshots` (Redis): `rankSnapshotId → ordered post ids`, TTL 10 min.

**Reason kinds:** `shared_sector`, `shared_skill`, `shared_project`, `can_help_with_your_need`, `needs_what_you_offer`, `mutual_connections` (count; only if neither side hides connections), `same_country`.

---

## 5. Detailed slice specifications

### PP3.8-S01 — Ranking domain and weights

**1. Identity**
- **Feature:** a pure, documented ranking function with capped engagement, affinity, a capped newcomer boost for eligible members, down-ranking only for open-case/confirmed content, a diversity rule (≤ 2 consecutive per author or organization), guaranteed exposure for posts under 24 hours, and a "why" reason per item; weights live in the audited settings registry and `docs/ranking.md`.
- **Value:** NET-06 (R3); plan T1 (ranker part).

**2. Traceability:** SRS NET-06; plan T1; plan tests (monotonicity properties; diversity rule).

**3. Scope**
- **Included:** `FeedRanker` port; `HeuristicFeedRanker` (pure; inputs: candidate posts with author/org, age, engagement counts, viewer affinity, author join date and standing, moderation state); engagement cap; newcomer eligibility (joined ≤ 30 days, verified, no restriction, no open moderation case; content has no open report; not staff, not organization); moderation factor only for `open_case` or `confirmed` states (P1.11), never for `risk_flags` alone; diversity pass; exploration pass (configurable reserved positions for < 24 h posts not otherwise placed); `whyReason(item)` → `from_connection | from_team | from_followed | popular_in_network | new_member_in_network | recent`; shares ranked by their own engagement and attributed to the sharer **and** the original author for the diversity rule; several shares of the same original in one feed are collapsed into one item ("Shared by Hana and 2 others") (A-1); explicit exclusion list in code + test: sponsored, payments, badges, view data, dwell time, protected attributes never read; settings registry keys `ranking.*` (P1.13, admin + reauth, audited with reason); `docs/ranking.md` template with change log.
- **Excluded:** API (S02).
- **Edge cases:** no engagement → recency + affinity only; viewer with no connections → popular-in-network fallback limited by exploration.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `FeedRanker` port + `HeuristicFeedRanker` | New | 170 |
| Diversity + exploration passes | New | 90 |
| Newcomer/moderation eligibility | New | 60 |
| Why reasons | New | 40 |
| Settings keys + audit integration | Modified | 40 |
| Signal exclusion guard | New | 30 |
| **Total** | | **~430** |

**6. Steps:** property tests → scorer → passes → eligibility → reasons → settings.

**7. Testing plan:** monotonicity (more engagement or newer never lowers score, until the cap); cap holds; diversity ≤ 2 consecutive per author/org; every < 24 h candidate appears within the exploration window; scam flag alone doesn't change score; open case lowers it; newcomer boost only when eligible; signal exclusion test (sponsored/badge/view fields not accessed); weight change audited.

**8. Acceptance criteria:** ranking follows the documented, capped, fair rules.

**9. Dependencies:** P1.8, P1.11, P1.13, P2.6, P2.8. **Unresolved:** A-1.

**10. DoD:** global DoD + criteria; `docs/ranking.md` written; actual LOC recorded.

---

### PP3.8-S02 — Ranked feed API

**1. Identity**
- **Feature:** the feed API returns ranked pages when `feed_ranking` is on for the viewer and their mode is "ranked", using a 10-minute rank snapshot in Redis for stable pagination; "Latest" mode keeps R1 behaviour; each item carries its "why" reason.
- **Value:** NET-06; plan T1 (pagination), T5 (flag); PERF-02.

**2. Traceability:** SRS NET-06, PERF-02; plan T1, T5; plan test "ranked feed p95 < 500 ms under load".

**3. Scope**
- **Included:** `GET /feed?mode=ranked|latest&cursor=` (default from preference); candidates = R1 feed candidates from the last 7 days (top 500 by recency), blocks/visibility applied as in P1.8; ranking via S01; snapshot `rankSnapshotId` cached 10 min; cursor `(rankSnapshotId, offset)`; expired snapshot → new snapshot with a note `refreshed: true`; `PUT /me/feed-mode { mode }`; items include `why`; flag `feed_ranking` (pilot cohort first); k6 scenario added to the P1.14/P2.12 toolkit (p95 < 500 ms).
- **Excluded:** UI (S06).
- **Edge cases:** the viewer's own new post is pinned at the top of their own ranked feed for up to 1 hour or until they post again (A-2); collapsed shares carry `sharedBy` (first sharer + count) (A-1); Latest unaffected by ranking settings.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Candidate gathering + ranking integration | Modified/new | 130 |
| Snapshot cache + cursor | New | 110 |
| Route params, preference, DTO `why` | Modified | 90 |
| Flag wiring | Modified | 30 |
| k6 scenario wiring (tooling) | — | 60 |
| **Total** | | **~420** |

**6. Steps:** pagination tests → snapshot → integration → route → perf.

**7. Testing plan:** stable pagination within a snapshot (no duplicates/skips); expired snapshot refresh; Latest identical to R1; mode remembered; blocked users absent; flag off → Latest; p95 < 500 ms at load.

**8. Acceptance criteria:** ranked pages are stable, fast and explain themselves.

**9. Dependencies:** S01, P1.8, P2.1, M0.2. **Unresolved:** A-2.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.8-S03 — Suggestion scoring and precompute

**1. Identity**
- **Feature:** a daily job computes up to 50 people suggestions per recently active user from 2nd-degree connections and shared sectors, skills, projects and needs/offers (country-level location only), excluding blocked, connected, pending, declined-within-cooldown, opted-out, restricted and invisible users, with privacy-safe reasons; opt-outs propagate within 24 hours.
- **Value:** NET-13; plan T2, T3.

**2. Traceability:** SRS NET-13; plan T2 (scoring + reasons), T3 (precompute); plan tests (blocked and connected never suggested; every suggestion ≥ 1 reason; reasons for each factor).

**3. Scope**
- **Included:** `domain/suggestion-scoring.ts` (weighted overlap: mutual connections, shared sectors, skills, projects (shared project membership or affiliation), `can_help_with` ↔ `looking_for` both directions, same country; produces `reasons[]`; `mutual_connections` reason included only if neither user hides connections); candidate generation queries (2nd-degree via connections; tag overlaps via indexes); exclusions: blocked either way, connected, pending request from the viewer, viewer's request declined within the P1.5 cooldown, candidate opted out, candidate restricted/suspended/pending-legal/deleted, profile not visible to the viewer (members-only shown to members only — all viewers here are members); signals never used: email/phone lookups, messages, profile views, city; `jobs/people-suggestions.ts` (daily, users active in the last 30 days, top 50, batched); opt-out handler: on opt-out, an immediate background job deletes the user's rows as candidate everywhere (well within 24 h); the read path also filters opted-out candidates as a safety net (S04) (A-3).
- **Excluded:** API (S04).
- **Edge cases:** user with an empty profile → mutual connections only (or none); large networks → candidate cap per source.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `suggestion-scoring.ts` + reasons | New | 130 |
| Candidate queries | New | 140 |
| Exclusion filter | New | 80 |
| Daily job + opt-out removal job | New | 90 |
| Migration | New | 30 |
| **Total** | | **~470** |

**6. Steps:** scoring tests → scoring → candidates → exclusions → jobs.

**7. Testing plan:** `[NET-13]` blocked (either way) and connected never suggested; pending and declined-within-cooldown excluded; opted-out removed within 24 h; every suggestion has ≥ 1 reason; mutual count hidden when either side hides connections; city never used (schema/test); members-only rules.

**8. Acceptance criteria:** suggestions are relevant, explained and privacy-safe.

**9. Dependencies:** P1.5, P1.3, P1.6, P2.8. **Unresolved:** A-3.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.8-S04 — Suggestions API and privacy settings

**1. Identity**
- **Feature:** members fetch suggestions with reasons, dismiss them for 90 days, opt out of appearing in others' suggestions, turn suggestions off for themselves, and hide their connections list (making the P1.5 placeholder real); data is exported and erased.
- **Value:** NET-13; your privacy decisions.

**2. Traceability:** SRS NET-13, PRIV-01/02; plan API `GET /suggestions/people`; P1.5 placeholder.

**3. Scope**
- **Included:** `GET /suggestions/people?cursor=` (flag `people_suggestions`; filters out dismissed within 90 days and anything that became excluded since computation — re-check blocks, connections, pending requests, restrictions and **opt-outs** at read time, so opted-out users never appear even before the removal job finishes (A-3)); `POST /suggestions/people/:candidateId/dismiss`; `PUT /me/network-settings { suggestionsOptOut, suggestionsEnabled, hideConnectionsList }`; `hideConnectionsList` enforced in P1.5 connections list endpoint for other viewers (count and list hidden; self still sees) and in mutual reasons; P1.12 adapters (export settings, dismissals; erase suggestions both directions and dismissals); Privacy Notice items (signals used, opt-out).
- **Excluded:** UI (S06).
- **Edge cases:** user turns suggestions off → endpoint returns empty with a hint; opt-out takes effect for others within 24 h (S03 job).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Suggestions route + read-time re-checks | New | 100 |
| Dismiss + settings routes | New | 80 |
| Hide-connections enforcement (P1.5 endpoints) | Modified | 70 |
| Privacy adapters | New | 60 |
| Flag + strings | Modified | 40 |
| **Total** | | **~350** |

**6. Steps:** route tests → routes → settings → P1.5 enforcement → privacy.

**7. Testing plan:** dismissed hidden for 90 days then eligible again; newly blocked user filtered at read time; hide-connections hides list/count from others and removes mutual reasons; suggestions off → empty; export/erase.

**8. Acceptance criteria:** members control suggestions and their visibility.

**9. Dependencies:** S03, P1.5, P1.12. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.8-S05 — Pilot evaluation (mixed)

- **Deliverables:**
  - **Before the pilot:** success and stop criteria written in the §13.4 decision log by the founder (e.g. meaningful-activity rate in ranked ≥ Latest; report and hide rate on ranked items ≤ Latest; acceptance rate of suggestion-originated connection requests ≥ an agreed level; newcomer-boost weight not increasing reports).
  - **Arms:** eligible users are assigned **randomly and stably** (hash of user id + pilot salt) to the pilot cohort (`feed_ranking` and `people_suggestions` on via P2.1 cohort) or the comparison cohort (Latest/no suggestions) — never by choice — and the size of each group is reported beside every result (A-4); users can switch to Latest or turn off suggestions any time (switches tracked as aggregate counts).
  - **Metrics (code, ~300 LOC):** per arm, weekly aggregates (≥ 10 rule): meaningful-activity rate (P2.12), hides/reports on feed items, connection requests from suggestions and their acceptance rate, "Not interested" dismissals, Latest switch rate; source tagging of connection requests (`source = suggestion`) — added to P1.5 request creation; admin pilot dashboard tiles (P1.13); small cohorts flagged indicative.
  - **After 4 weeks:** founder decision (roll out / extend / stop) recorded in the decision log with the measured values.
- **Owner:** Founder (criteria, decision), Technical lead (metrics), Developer.
- **Effort (estimate):** ~300 LOC + ~2 pd analysis.
- **Pass/fail:** **pass** = criteria met → enable for all; **fail** = stop criteria hit → revert to Latest/no suggestions for all and record next steps.
- **Evidence:** `docs/launch/r3/ranking-pilot.md`.
- **Dependencies:** S02, S04, P2.12, P2.1.

---

### PP3.8-S06 — Web feed mode, reasons and suggestions

**1. Identity**
- **Feature:** a feed mode toggle (Ranked/Latest, remembered), a "Why am I seeing this?" line on posts in ranked mode, a suggestions list with reasons rendered from templates and a dismiss action, and settings for suggestion opt-out, suggestions on/off and hiding the connections list.
- **Value:** NET-06/NET-13 in the UI; plan T4.

**2. Traceability:** SRS NET-06, NET-13; plan T4; files `FeedModeToggle`, `SuggestionsList`.

**3. Scope**
- **Included:** `FeedModeToggle` (segmented control above the feed; `PUT /me/feed-mode`); `WhyLine` under post headers (i18n templates per reason; tap for a short explanation); `SuggestionsList` (Network page and a feed card; avatar, name, headline, reasons rendered as chips/sentences, Connect (P1.5), "Not interested" dismiss with undo); Settings → Privacy: "Show me in people suggestions", "Show suggestions to me", "Hide my connections list"; strings (en/am).
- **Excluded:** API.
- **Edge cases:** snapshot refreshed → subtle "Feed updated" notice; empty suggestions state.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `FeedModeToggle` + `WhyLine` | New | 110 |
| `SuggestionsList` + reason templates | New | 170 |
| Settings toggles | Modified | 70 |
| Hooks, strings | New | 70 |
| **Total** | | **~420** |

**6. Steps:** component tests → toggle → why line → suggestions → settings → E2E.

**7. Testing plan:** E2E — pilot user sees ranked feed with why lines and switches to Latest (remembered); suggestions show reasons and dismiss works; opt-out removes the user from another user's suggestions after the job; hide connections removes mutual reason; axe passes.

**8. Acceptance criteria:** users understand and control ranking and suggestions.

**9. Dependencies:** S02, S04. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S02 ──┐
S03 ──▶ S04 ──┼──▶ S06
              └──▶ S05 (needs S02 + S04)
```

**Order:** S01 and S03 in parallel → S02 and S04 → S05 and S06.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| NET-06 (R3) | S01, S02, S06 | monotonicity, diversity, exploration, stable pagination |
| NET-13 | S03, S04, S06 | exclusions, ≥ 1 reason, privacy-safe reasons |
| PERF-02 | S02 | k6 p95 < 500 ms |
| PRIV-01 | S03, S04 | no forbidden signals, opt-out within 24 h |

| Plan task | Slice(s) |
|---|---|
| T1 | S01, S02 |
| T2 | S03 |
| T3 | S03 |
| T4 | S06 |
| T5 | S02, S04 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `FeedRanker` port + signal exclusion guard | S01 | Future rankers (ML) must keep the exclusions |
| `ranking.*` audited settings + `docs/ranking.md` | S01 | Ops |
| Suggestion reasons | S03 | P3.11 AI (optional reuse) |
| `hideConnectionsList` | S04 | P1.5 connections endpoints |
| Connection request `source` tag | S05 | Metrics |

---

## 9. Budget summary

| Slice | Type | Estimate |
|---|---|---|
| S01 | Code | ~430 LOC |
| S02 | Code | ~420 LOC |
| S03 | Code | ~470 LOC |
| S04 | Code | ~350 LOC |
| S05 | Mixed | ~300 LOC + ~2 pd |
| S06 | Code | ~420 LOC |
| **Total** | | **~2,390 LOC + ~2 pd** |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: ranked default with remembered Latest; allowed and forbidden signals; capped engagement; down-rank only open case/confirmed; ≤ 2 consecutive per author/org; < 24 h exploration; "why" lines; audited weights in `docs/ranking.md`.
- D-b: newcomer boost only for verified members in good standing, never with open reports, shown in "why", checked in the pilot.
- D-c: suggestions with opt-out (24 h removal), dismiss 90 days, strict exclusions, country-level only, no email/phone/messages/views, privacy-safe reasons, real "hide my connections".
- D-d: cohort pilot with criteria written beforehand, aggregates ≥ 10, indicative small cohorts, user switches, Privacy Notice, 4-week founder decision.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-072 to D-074 (the pilot criteria row is added by the founder before the pilot, S05).

**Assumptions (please confirm or correct):**
- **A-1 (confirmed, extended):** shares ranked by their own engagement; multiple shares of the same original shown once ("Shared by Hana and 2 others"); counts toward both the sharer and the original author for the "at most 2 in a row" rule.
- **A-2 (confirmed):** your own new post stays at the top of your feed for up to 1 hour or until you post again.
- **A-3 (confirmed, extended):** immediate background removal job plus read-time filtering of opted-out users as a safety net.
- **A-4 (confirmed, extended):** random, stable assignment of eligible users to pilot or comparison groups; group sizes reported beside results.

**Founder actions:** write success/stop criteria before the pilot; decide rollout after 4 weeks; Privacy Notice update.

**Risks:**
- **R-1:** filter-bubble effects; diversity, exploration and capped engagement mitigate.
- **R-2:** suggestion creepiness; strict signal limits, reasons and opt-out.
- **R-3:** small pilot cohorts give noisy results; marked indicative.

**Gaps:** ML ranking (later), contact import (never planned).

**Unresolved questions:** none. A-1 to A-4 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T5 mapped | Yes (§7) |
| Plan tests mapped | Yes (S01–S03) |
| NET-06 (R3), NET-13, PERF-02 covered | Yes |
| Earlier commitments covered | Yes (§1) |
| Your decisions D-a to D-d reflected | Yes |
| Decision log updated | Yes (D-072 – D-074) |
| Code slices 300–500 LOC; mixed slice has owner, pass/fail, evidence | Yes |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes |
