---
title: SRS Change Proposals (gap analysis of the M0.4 product inputs)
status: Decided (D-212, 2026-10-26): all approved as recommended
slice: PM0.4-S00 (D-203, D-210)
compares: docs/product/entrepreneurial-ux-context.md and docs/product/design-references.md against "EditedAyoungVest — Software Requirements Specification.docx" (v0.1, 2026-10-11)
next: after the decisions, SRS v0.2 as a .docx with tracked changes by "Claude"; v0.1 stays unchanged
---

# SRS Change Proposals

## How to read this

- **Part A** lists what the two input documents ask for that the SRS **already covers**. No change needed.
- **Part B** lists **proposed SRS changes** (SCP-01 to SCP-09). Each has: the source, what the SRS says today, the reason, the **options described neutrally**, then **Claude's recommendation** (clearly labelled), a target release and a **Decision** line for you.
- **Part C** lists everything touching **investment or funding**: informational until legal review.
- **Part D** lists **internal-only claims** that must never become public text until they're true.
- **Part E** lists items that are **public text or design work, not SRS changes**. They go to the copy and design slices (S44–S52), each needing approval (D-192).
- **Part F** proposes carrying the **already-approved stack decisions** (FD-3 to FD-5) into v0.2.

Release key: R1 MVP, R2 closed pilot, R3 ecosystem, R4 later. Priority key: P0 MVP, P1 pilot, P2 ecosystem, P3 later.

## Summary

| ID | Topic | SRS today | Recommendation | Release | Decision |
|---|---|---|---|---|---|
| SCP-01 | Palette | UI-04: navy base, emerald or teal accents | Change UI-04 to a green primary system | R1 (M0.4) | ☑ Approved (D-212) |
| SCP-02 | Navigation labels | UI-01 fixed list | Keep UI-01; no change | — | ☑ Approved (D-212) |
| SCP-03 | Jobs and careers | Job boards out of scope (1.4) | Keep jobs out; add "internship" and "scholarship" as opportunity types | R1 | ☑ Approved (D-212) |
| SCP-04 | Project stages | PRJ-03, nine stages | Keep PRJ-03; no change | — | ☑ Approved (D-212) |
| SCP-05 | Feed post types | NET-05 generic posts | Add optional post type (new NET-15) | R2 (P1) | ☑ Approved (D-212) |
| SCP-06 | Home action panel | Home = feed; dashboard is R3 (AI-13) | Add a light action panel on Home (new UI-07) | R2 (P1) | ☑ Approved (D-212) |
| SCP-07 | Research: experiments and findings | Lab (SUP-04) has tasks, files, milestones | Extend SUP-04 with an experiments-and-findings log | R3 (P2) | ☑ Approved (D-212) |
| SCP-08 | Progress and gamification | Progress via PRJ-08 log, Lab, AI Journey Plan | No gamification; add an honesty rule (new UI-08) | R1 | ☑ Approved (D-212) |
| SCP-09 | "Why this opportunity" before the AI Mentor | OPP-09 pre-filter (R2); reasons only in AI-04 (R3) | Add a rule-based reason to OPP-09 | R2 (P1) | ☑ Approved (D-212) |
| SCP-F | Approved stack decisions into the SRS | SRS still says Supabase | Carry FD-3 to FD-5 into v0.2 | — | ☑ Approved (D-212) |

## Part A — Already covered by the SRS (no change)

| Input asks for | Covered by |
|---|---|
| Four pillars: network, ventures, opportunities, building support | 1.4 Product scope |
| Builders of every kind (startup, invention, research, social innovation) | 1.4; 1.5 "Builder"; PRJ-02 project types |
| Project creation: name, problem, who has it, solution, category, stage, skills and team needs, location, impact, links and media | PRJ-01 to PRJ-05 (problem, solution, target users, location, evidence, media, links, impact tags; support needed incl. co-founder, developer, designer, mentor, equipment or workspace) |
| Drafts and progressive completion; no forced fields | PRJ-01 (only title, summary, type, stage, sector required; draft until published); UI-05 (autosave every 30 s, keep data on error) |
| Find a co-founder or collaborators | NET-09 search by skills and tags; UC-02; FD-5c "open to co-found" |
| Join a team | PRJ-10, PRJ-11; UC-03 |
| Follow a venture's journey; progress over time | NET-04 follow; PRJ-08 dated progress log |
| Opportunity eligibility, deadlines, source links, verification status; never invent | OPP-01 to OPP-04 ("not stated by source"), OPP-07; LEG-05 |
| Distinguish verified, unverified and AI-generated | OPP-01 verification status; AI-05 "Verified / Guidance / Unknown" (R3) |
| Accelerators, grants, competitions, labs, training | 1.5 "Opportunity" types |
| Mentorship | SUP-01, SUP-02 (R2) |
| Challenges | SUP-05 (R3) |
| Resources and readiness checklists | SUP-03 (R2) |
| Team workspace, milestones, tasks | SUP-04 Lab (R3) |
| Dashboard "what will you build", Continue Building | AI-13 personal dashboard (R3); D-092 (separate entry, default Home) |
| Weekly goals, check-ins, next steps | AI-10 Journey Plan, AI-21 check-ins (R3) |
| Empty, loading and error states with next steps | UI-03 |
| Real actions only, no dead buttons | Standing rule (D-197, D-203); UI-03 retry |
| Accessibility, longer translations, Ethiopic script | ACC-A-01, UI-06, L10N-01, 7.2 |
| Low bandwidth, light media | 2.3 networks; PERF-01, PERF-04 |
| Employment respected as a valid path | No SRS conflict; tone rule for the voice-and-tone slice (S47) |
| Investment discovery-only; no "verified" project badges | C-4, LEG-02, PRJ-14, PRJ-15, SUP-06 (see Part C) |

## Part B — Proposed SRS changes

### SCP-01 — Palette (UI-04)

- **Source:** design-references §3; entrepreneurial-ux §6.
- **SRS today:** UI-04 "Visual style: deep navy base, emerald or teal accents, sparing gold; consistent spacing and type scale; light and dark themes."
- **Reason:** the inputs make **forest green or emerald the primary colour**, deep charcoal the text colour, warm white and neutral greys the background, and gold or sunrise orange a decorative accent (large text only). The M0.3 placeholder navy was always meant to be replaced (M0.4 T3). Two M0.3 findings also show the current dark-mode navy is unreadable as text (S10 heading, S11 link button).
- **Options:**
  - **(a)** Rewrite UI-04: "green primary (forest or emerald); deep charcoal text; warm white and neutral backgrounds; a sparing gold or sunrise-orange accent for decoration, milestones and large text only; status colours always paired with an icon or text; light and dark themes, each meeting WCAG AA, including the primary used as text in dark mode."
  - **(b)** Keep UI-04 as is (navy base); use green only as an accent.
  - **(c)** Hybrid: navy for text and surfaces, green as the primary action colour.
- **Claude's recommendation: (a).** It follows your later design input, removes the mismatch S44 would otherwise build against, and puts the dark-mode readability requirement into the SRS itself. Target: **R1** (S44 sets the values).
- **Decision (founder, 2026-10-26, D-212):** ☑ Approved as recommended.

### SCP-02 — Navigation labels (UI-01)

- **Source:** entrepreneurial-ux §4 "Main navigation" (Discover, Opportunities, Startups & Ventures, Research & Innovation, Collaborate, Mentorship, Jobs, My Workspace).
- **SRS today:** UI-01 "Home (feed), Network, Marketplace, Opportunities, Messages, Notifications, Profile, plus a prominent 'Post a project'. Lab, Mentors and Challenges appear as they are released." The labels are approved and built (D-197).
- **Reason:** several proposed items have no capability behind them yet (Mentorship R2; My Workspace = Lab R3; Research workspace) or are out of scope (Jobs, see SCP-03). The input itself says not to add empty destinations.
- **Options:**
  - **(a)** Keep UI-01 unchanged. Research and startups are reached through Marketplace filters (PRJ-02 types, PRJ-09).
  - **(b)** Replace UI-01 with the proposed labels, shown only as each capability ships.
  - **(c)** Keep UI-01's structure, and review label wording in the action-label glossary slice (S48).
- **Claude's recommendation: (a), no SRS change.** The current list matches what R1 delivers, and UI-01 already adds Lab, Mentors and Challenges on release. Wording can still be reviewed in S48 without changing the requirement.
- **Decision (founder, 2026-10-26, D-212):** ☑ Approved as recommended.

### SCP-03 — Jobs and careers (1.4, 1.5 "Opportunity")

- **Source:** entrepreneurial-ux §3 card "Develop Your Career" (jobs, internships, fellowships, scholarships); §4 nav item "Jobs".
- **SRS today:** 1.4 lists **"job-board features" as out of scope** for all current releases. 1.5 "Opportunity" covers grants, competitions, accelerators, training, tenders, research calls, fellowships, events and programs.
- **Reason:** the input wants career paths visible without belittling employment. A job board conflicts with the SRS scope, but internships and scholarships fit the curated, verified opportunity model.
- **Options:**
  - **(a)** Keep job boards out of scope. Add **"internship" and "scholarship"** to the Opportunity types in 1.5, so "Develop your career" points to curated opportunities only.
  - **(b)** Lift the exclusion: add a jobs section (new requirements, new curation load, new data).
  - **(c)** Change nothing: no internships or scholarships, and no career card.
- **Claude's recommendation: (a).** It serves the career path with the existing hub, curation rules and verification, without a job board. If approved before **PM0.4-S12 (vocabularies)**, the two types go straight into the controlled list. Target: **R1** (definition only).
- **Decision (founder, 2026-10-26, D-212):** ☑ Approved as recommended.

### SCP-04 — Project stages (PRJ-03)

- **Source:** entrepreneurial-ux §4 "Current stage: Idea, Research, Validation, Prototype, Early Launch, Growth".
- **SRS today:** PRJ-03 has nine stages (exploring problem, idea, concept, prototype, MVP, pilot, early users, revenue, growth), labelled "stage as described by the team".
- **Reason:** the lists differ. "Research" is already a project *type* (PRJ-02), not a stage.
- **Options:**
  - **(a)** Keep PRJ-03 unchanged.
  - **(b)** Replace PRJ-03 with the six stages.
  - **(c)** Keep the nine stages and group them into broader phases for display only.
- **Claude's recommendation: (a), no SRS change.** The nine stages are more precise for filters (PRJ-09) and for the AI Mentor's journey (R3). The "From Problem to Impact" story on the landing page can still use its own wording as marketing copy (Part E).
- **Decision (founder, 2026-10-26, D-212):** ☑ Approved as recommended.

### SCP-05 — Feed post types (new NET-15)

- **Source:** entrepreneurial-ux §4 "Discover feed" (ideas looking for feedback, collaboration requests, research discoveries, lessons learned, launches and milestones, mentorship offers).
- **SRS today:** NET-05 generic posts (text, images, links); NET-14 mentions "categories" for keeping content professional; PRJ-08 project updates.
- **Reason:** typed posts make the feed about building, and let members filter for, say, collaboration requests.
- **Options:**
  - **(a)** New **NET-15**: "When a member publishes a post, the system shall let them choose an optional post type (idea for feedback, collaboration request, research or finding, lesson learned, milestone or launch, other) and let members filter the feed by type."
  - **(b)** No change: free posts plus project updates.
  - **(c)** Defer to R3 together with relevance ranking (NET-06).
- **Claude's recommendation: (a) at P1, R2.** It keeps the R1 scope fixed and adds the types once there's enough content to filter. Types come from a translatable vocabulary.
- **Decision (founder, 2026-10-26, D-212):** ☑ Approved as recommended.

### SCP-06 — Home action panel (new UI-07)

- **Source:** entrepreneurial-ux §4 "Main dashboard" ("What will you build today?", action cards, "Continue Building").
- **SRS today:** Home is the feed (UI-01); the personal dashboard with the Mentor panel is R3 (AI-13; D-092: separate entry, default Home).
- **Reason:** a light, honest prompt at the top of Home helps new users act (USE-01: profile and project in under 10 minutes) before the R3 dashboard exists.
- **Options:**
  - **(a)** New **UI-07**: "Home shows a short action panel above the feed: the member's unfinished draft or latest project if any, and up to three actions that work today (for example post a project, find people, explore opportunities). It never shows invented progress, and can be dismissed."
  - **(b)** No change: wait for the R3 dashboard.
  - **(c)** Same as (a), but in R1.
- **Claude's recommendation: (a) at P1, R2.** R1 keeps its scope; the panel reuses data that already exists. (c) is reasonable if you want it for the pilot's first impression.
- **Decision (founder, 2026-10-26, D-212):** ☑ Approved as recommended.

### SCP-07 — Research: experiments and findings (SUP-04)

- **Source:** entrepreneurial-ux §4 "Research and innovation workspace" (tracking experiments, milestones and findings).
- **SRS today:** research is a project type (PRJ-02) and a profile section (PRF-02 publications); the Lab (SUP-04, R3) has tasks, files, milestones and discussions.
- **Reason:** the Lab has no place for experiments and their results, which applied research and validation need.
- **Options:**
  - **(a)** Extend **SUP-04**: "...tasks, files, milestones, discussion threads, **and an experiments log (question, method, result, date, linked files)**."
  - **(b)** No change: use tasks and files.
  - **(c)** A separate research workspace with its own requirements.
- **Claude's recommendation: (a) at P2, R3,** with the Lab. Small, and it serves both research and startup validation.
- **Decision (founder, 2026-10-26, D-212):** ☑ Approved as recommended.

### SCP-08 — Progress without manipulation (new UI-08)

- **Source:** entrepreneurial-ux §8 (milestones, weekly goals, checklists, optional gamification; never invent progress; no rewards for activity volume).
- **SRS today:** progress via PRJ-08 (log), SUP-04 (milestones, R3), AI-10/AI-21 (R3). No gamification requirement; AI-09 forbids invented metrics for the Mentor only.
- **Reason:** an explicit, product-wide honesty rule protects trust and matches the no-false-claims rule.
- **Options:**
  - **(a)** New **UI-08**: "Progress indicators show only real user data. The system has no streaks, points or rewards for activity volume unless separately approved."
  - **(b)** No change: rely on review.
  - **(c)** Add optional gamification now (badges or points for constructive actions).
- **Claude's recommendation: (a), in R1** (it's a rule, so no build cost). Gamification can be proposed later as its own change.
- **Decision (founder, 2026-10-26, D-212):** ☑ Approved as recommended.

### SCP-09 — "Why this opportunity" before the AI Mentor (OPP-09)

- **Source:** entrepreneurial-ux §4 "Opportunity Intelligence" (explain why an opportunity is relevant).
- **SRS today:** OPP-09 (R2) pre-filters by country, sector and stage with "show all"; explanations come only with the AI Mentor (AI-04, R3).
- **Reason:** a simple, rule-based reason ("Matches your sector: Agriculture") is honest, cheap and builds trust, like NET-13's reasons for people suggestions.
- **Options:**
  - **(a)** Amend **OPP-09**: "...and show which profile fields each listing matches."
  - **(b)** No change: explanations wait for AI-04 (R3).
- **Claude's recommendation: (a) at P1, R2.**
- **Decision (founder, 2026-10-26, D-212):** ☑ Approved as recommended.

## Part C — Investment and funding: informational until legal review

Everything below stays **discovery or information only, with no transactions**, until written legal advice and a licensed partner exist (C-4, LEG-02, PRJ-15, SUP-06 R4).

| Input wording | Where | Status and handling |
|---|---|---|
| "Invest in Ideas" card ("discover promising ventures… responsible ways to support innovation") | §3 | **Informational until legal review.** **Decided (D-212): stays off the landing page until legal review**; "discover ventures" can point to the Marketplace. |
| "Support This Venture" / "Support this Project" | §4, §5 | **Informational until legal review**, because "support" can read as funding. Recommendation: use concrete labels for real actions ("Request to join", "Offer to help", "Follow") via S48. |
| "Funding or resource needs, clearly labeled" on ventures | §4 | Covered by PRJ-05 ("investment interest" as a support option). **Informational until legal review**; no amounts, offers or valuations (PRJ-15). |
| "Capital", "investors", "responsible investors" | §2, §11 | **Informational until legal review**; investors follow and message only (SUP-06). |
| "Discover relevant grants and fellowships" | §4 | Fine: curated opportunities, not investment. |

## Part D — Internal-only claims (never public text until true)

| Claim | Where | Rule |
|---|---|---|
| **"AI-powered"** | entrepreneurial-ux §1; **also SRS §1.4** ("AI-powered professional innovation network") | Internal vision only (D-199, D-203). No public text uses it until the AI Mentor ships (R3) and the claim is true. The SRS sentence can stay, since the SRS is internal. |
| "Verified" (opportunities, people) | §4 | Only where a real verification status exists (OPP-01; PRF-10 badges R3; PRJ-14 for projects). |
| User numbers, partners, funding, traction, progress | §4, §8 | Never shown unless real (the inputs' own rule; AI-09). |
| "AI-generated recommendations" | §4 | R3 only, labelled as AI (AI-05, AI-14, LEG-06). |

## Part E — Public text and design work (not SRS changes)

These need **public-text approval (D-192)** in the copy and design slices; nothing ships before.

- **Brand and landing copy** (S52, which absorbs the S09 copy sign-off): the tagline "Where young ideas meet opportunity.", "Discover. Build. Connect. Grow.", the manifesto, the hero headline and text, the CTA labels, the "You Can Build This" cards, "From Problem to Impact", "Start Where You Are". Only live destinations get buttons.
- **Voice and tone** (S47): encouraging, plain, never belittling employment; English first, ready for Amharic and Afaan Oromoo.
- **Action-label glossary** (S48): each label with the real action it performs; vague labels avoided.
- **Empty-state copy** (S49): the §7 examples, used only where the action exists.
- **Visual system** (S44–S46): palette (SCP-01), typography, spacing, motion with reduced-motion support and the "avoid" list, documented in `DESIGN.md` (S45; Impeccable not used, D-211).
- **Icons** (S50): lucide only, one stroke style, a meaning-to-icon table.
- **Illustrations** (S51): original light SVG or CSS motifs; bundle budget applies.

## Part F — Carry the approved stack decisions into the SRS (SCP-F)

- **SRS today:** §2.1, §2.3, C-1, SI-01 to SI-04, SEC-01, SEC-03 and §5.1 describe a **Supabase** backend.
- **Already decided:** FD-3 to FD-5 (implementation plan §0.3) replaced it: Express API, PostgreSQL via Prisma (portable to MySQL), in-house auth, S3-compatible storage, BullMQ worker; native apps in R3; R1 notifications for R1 events only. The plan lists "update the SRS file" as an open action for you.
- **Options:**
  - **(a)** Include these edits in v0.2's tracked changes, so the SRS matches what is built.
  - **(b)** Keep v0.2 to the M0.4 proposals only; update the stack text separately.
- **Claude's recommendation: (a).** One review in Word covers both, and the traceability matrix (§11) can then use the real IDs.
- **Decision (founder, 2026-10-26, D-212):** ☑ Approved as recommended.

## After your decisions

1. I record each decision in the decision log.
2. I produce **SRS v0.2** as a new `.docx` with **tracked changes by "Claude"** for every approved edit; v0.1 stays as it is.
3. Rejected items are noted as rejected (with your reason, if given); deferred ones stay listed here.
4. S44–S52 start only after you approve S00 (D-203).
