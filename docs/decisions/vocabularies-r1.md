---
title: Controlled vocabularies for R1
status: Approved (D-220, 2026-10-27), with the founder's changes noted below
slice: PM0.4-S12 (plan M0.4 T6; FD-5c)
sources: plan P1.3 T1 (roles, sectors, lookingFor, canHelpWith), P1.6 (types, stages, support needed, impact tags), P1.8 (post categories); clean SRS v0.3 (PRJ-02, PRJ-03, PRJ-05, OPP-01, 1.5, NET-14, NET-15); D-212 SCP-03, SCP-05
rules: codes are lowercase snake_case, never renamed or reused once data exists; labels are sentence case, US English (D-214); translations come later from reviewers (no machine translation)
---

# Controlled vocabularies for R1 (draft)

**How to review.** For each list: keep, add, remove or rename. **Codes** are permanent once data exists; **labels** (what people see) can change any time.

**Fixed by the SRS** (§1 to §3) can only change through an SRS change. **Open lists** (§4 to §8) are yours to shape.

## 1. Project types (fixed: PRJ-02)

| Code | Label |
|---|---|
| `startup` | Startup |
| `business_idea` | Business idea |
| `invention` | Invention |
| `research` | Research |
| `prototype` | Prototype |
| `open_source` | Open-source product |
| `social_innovation` | Social innovation |

## 2. Project stages (fixed: PRJ-03; shown as "stage as described by the team")

| Code | Label |
|---|---|
| `exploring_problem` | Exploring the problem |
| `idea` | Idea |
| `concept` | Concept |
| `prototype` | Prototype |
| `mvp` | MVP |
| `pilot` | Pilot |
| `early_users` | Early users |
| `revenue` | Revenue |
| `growth` | Growth |

**Proposal:** opportunities' "eligible stages" (OPP-01) use these same codes, so a project can be matched to opportunities.

## 3. Support needed (fixed: PRJ-05)

| Code | Label | Note |
|---|---|---|
| `co_founder` | Co-founder | |
| `developer` | Developer | |
| `designer` | Designer | |
| `domain_expert` | Domain expert | |
| `mentor` | Mentor | |
| `pilot_customer` | Pilot customer | |
| `supplier` | Supplier | |
| `equipment_workspace` | Equipment or workspace | |
| `partnership` | Partnership | |
| `grant_information` | Grant information | |
| `investment_interest` | Interest from investors | **Informational only until legal review** (C-4, PRJ-15). Label proposal avoids "investment" as an offer |

## 4. Opportunity types (SRS 1.5 + SCP-03)

| Code | Label |
|---|---|
| `grant` | Grant |
| `competition` | Competition |
| `accelerator` | Accelerator or incubator |
| `training` | Training |
| `tender` | Tender |
| `research_call` | Research call |
| `fellowship` | Fellowship |
| `internship` | Internship (SCP-03) |
| `scholarship` | Scholarship (SCP-03) |
| `event` | Event |
| `program` | Program |

## 5. Roles (plan P1.3 T1; used in onboarding and search)

| Code | Label | Note |
|---|---|---|
| `founder` | Founder | |
| `inventor` | Inventor | |
| `researcher` | Researcher | |
| `student` | Student | |
| `small_business_owner` | Small-business owner | |
| `employee` | Employee or professional | **Added:** employment is a valued path (voice-and-tone §1) |
| `mentor` | Mentor | |
| `expert` | Expert | |
| `executive` | Executive | |
| `investor` | Investor | Discovery and follow only (SUP-06) |
| `developer` | Developer | |
| `designer` | Designer | |
| `organization_representative` | Organization representative | |

## 6. Sectors (plan P1.3 T1)

Labels name the field, not the technology, so non-tech businesses fit too (the SRS includes small-business owners).

| Code | Label | Note |
|---|---|---|
| `agritech` | Agriculture and food | |
| `fintech` | Finance | |
| `healthtech` | Health | |
| `edtech` | Education | |
| `cleantech_energy` | Energy | |
| `climate` | Climate and environment | Kept alongside Energy (both in the approved list, D-220) |
| `manufacturing` | Manufacturing | |
| `logistics` | Logistics and supply chain | Relabelled so it stays distinct from mobility (D-220) |
| `mobility` | Transport and mobility | **Kept (D-220).** I'd proposed dropping it because it overlapped "Transport and logistics"; with goods and people now split, both stay |
| `ecommerce_retail` | Retail and e-commerce | |
| `creative_media` | Creative industries and media | |
| `tourism_hospitality` | Tourism and hospitality | |
| `water_sanitation` | Water and sanitation | |
| `govtech` | Public services | |
| `social_impact` | Social impact | |
| `deep_tech` | Deep tech | |
| `ai_data` | AI and data | |
| `construction_housing` | Construction and housing | |
| `other` | Other | |

## 7. "Looking for" and "can help with" (plan P1.3 T1; FD-5c)

**Looking for** (`lookingFor`): `co_founder` Co-founder (FD-5c, keep) · `developer` Developer · `designer` Designer · `domain_expert` Domain expert · `mentor` Mentor · `pilot_customer` Pilot customer · `supplier` Supplier · `equipment_workspace` Equipment or workspace · `partnership` Partnership · `grant_information` Grant information · `investment_interest` Interest from investors (informational only) · `collaborators` Collaborators · `learning` Learning · **added:** `job_internship` A job or internship (**a profile signal only, never a job board**, SCP-03, D-220).

**Can help with** (`canHelpWith`): `co_founding` Co-founding (FD-5c, keep) · `mentoring` Mentoring · `software_development` Software development · `design` Design · `domain_expertise` Domain expertise · `business_strategy` Business strategy · `marketing` Marketing · `finance` Finance · `legal_basics` Legal basics · `fundraising_readiness` Preparing to raise funds · `research` Research · `manufacturing` Manufacturing · `introductions` Introductions.

"Legal basics" and "Preparing to raise funds" are peer help, not professional advice. The profile shows them as tags only.

## 8. Impact tags (plan P1.6: "SDG-aligned"; A-5)

The 17 UN Sustainable Development Goals, by their official short names.

| Code | Label |
|---|---|
| `sdg_01_no_poverty` | No poverty |
| `sdg_02_zero_hunger` | Zero hunger |
| `sdg_03_good_health` | Good health and well-being |
| `sdg_04_quality_education` | Quality education |
| `sdg_05_gender_equality` | Gender equality |
| `sdg_06_clean_water` | Clean water and sanitation |
| `sdg_07_clean_energy` | Affordable and clean energy |
| `sdg_08_decent_work` | Decent work and economic growth |
| `sdg_09_industry_innovation` | Industry, innovation and infrastructure |
| `sdg_10_reduced_inequalities` | Reduced inequalities |
| `sdg_11_sustainable_cities` | Sustainable cities and communities |
| `sdg_12_responsible_consumption` | Responsible consumption and production |
| `sdg_13_climate_action` | Climate action |
| `sdg_14_life_below_water` | Life below water |
| `sdg_15_life_on_land` | Life on land |
| `sdg_16_peace_justice` | Peace, justice and strong institutions |
| `sdg_17_partnerships` | Partnerships for the goals |

We use the names only, not the official SDG icons. The icons have their own usage guidelines, so they'd need checking first.

## 9. Post categories (decided, D-220: option a, one optional merged list)

Two decided items overlap:

- **Plan, R1 (P1.8, NET-14):** a **required** `category` on every post: `progress`, `question`, `insight`, `event`, `resource`, `opportunity_tip`, `milestone`, `call_for_collaboration`.
- **SRS v0.3 NET-15, R2 (D-212):** an **optional** post type with a feed filter: idea for feedback, collaboration request, research or finding, lesson learned, milestone or launch, other.

**Options:**
- **(a)** One vocabulary for both. R1 asks for an **optional** type from a merged list; R2 adds the feed filter. NET-14's "keep content professional" is met by guidelines and moderation, as the SRS says.
- **(b)** Keep the plan's required R1 category, and add NET-15 as a second, optional field in R2.
- **(c)** Required in R1 with the merged list.

**Recommendation: (a)**, with this merged list:

| Code | Label |
|---|---|
| `progress` | Progress update |
| `milestone` | Milestone or launch |
| `idea_feedback` | Idea looking for feedback |
| `question` | Question |
| `collaboration` | Collaboration request |
| `research_finding` | Research or finding |
| `lesson_learned` | Lesson learned |
| `resource` | Useful resource |
| `event` | Event |
| `other` | Other |

`opportunity_tip` was dropped: opportunities belong in the curated hub (OPP-01), where they can be checked.

## 10. Languages and countries

Standard ISO lists (languages: ISO 639-1; countries: ISO 3166-1), with English names. Not reviewed item by item. Ethiopia's languages beyond English, Amharic and Afaan Oromoo are available as *profile* languages (what people speak), not interface languages.

## Summary of proposals (approved D-220, with the changes noted)

1. Opportunity "eligible stages" reuse the project stages (§2).
2. "Interest from investors" as the label for `investment_interest` (§3, §7).
3. Add `employee` (role) and `job_internship` (looking for) (§5, §7).
4. Sector labels name the field, not the technology; **`mobility` kept as "Transport and mobility"** and `logistics` relabelled (D-220); Energy and Climate both kept.
5. SDG names for impact tags, without the official icons (§8).
6. Post categories: option (a), one optional merged list (§9).
