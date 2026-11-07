---
title: Landing page copy (PM0.4-S52)
status: Approved (D-227, 2026-10-27); string 4 changed by the founder
rules: docs/product/voice-and-tone.md (sentence case, US English, no claims, no numbers, no investment wording); only approved text ships (D-207); "Start building" hidden until sign-up is live (D-217)
keys: common:landing.* (translation file packages/shared/locales/en/common.json)
---

# Landing page copy (S52)

**How to approve:** reply "approve all" with any exceptions, or mark individual numbers. Strings marked **(approved)** are already approved and listed only for context.

**Layout at a glance:**
- **Hero:** headline, tagline, description, illustration; the CTA is hidden until sign-up.
- **"What you can build here":** 3 informational cards, not clickable.
- **"From problem to impact":** 4 stages, with the sketch-to-prototype illustration.
- **"Start where you are":** a short list, with the connected-nodes illustration.

## Hero

| # | Key | Text | Note |
|---|---|---|---|
| 1 | `landing.hero.title` | The future isn't just something you find. It's something you build. | H1. From entrepreneurial-ux §3, in sentence case (D-226) |
| 2 | `landing.hero.tagline` | Where young ideas meet opportunity. | Tagline (design-references §5; D-226) |
| — | `meta.description` | AyoungVest is an innovation network and venture ecosystem, starting in Ethiopia. | **(approved, D-199)**, reused |
| — | `landing.startBuilding` | Start building | **(approved, D-217)**; **hidden until sign-up is live** |
| 3 | `landing.startBuildingHint` | First, you'll create your account. | Shown under "Start building", so the click holds no surprise. Hidden with it. No pricing claim |
| 4 | `landing.status` | AyoungVest is getting ready to open. | **Shown only while sign-up isn't live**, in place of the button, so the page doesn't imply features people can use today |

## What you can build here

The cards describe what AyoungVest is for. They aren't links (no dead buttons), and string 4 makes clear the platform isn't open yet.

| # | Key | Text | Icon (S50) |
|---|---|---|---|
| 5 | `landing.build.title` | What you can build here | Section heading |
| 6 | `landing.build.venture.title` | Start a venture | `rocket` |
| 7 | `landing.build.venture.text` | Turn a problem you care about into a project, and a project into a business. | |
| 8 | `landing.build.invention.title` | Prototype an invention | `wrench` |
| 9 | `landing.build.invention.text` | Share what you're making and get feedback from people who know the field. | |
| 10 | `landing.build.team.title` | Find people to build with | `network` |
| 11 | `landing.build.team.text` | Meet co-founders, mentors and collaborators who bring the skills you need. | |

## From problem to impact

| # | Key | Text |
|---|---|---|
| 12 | `landing.journey.title` | From problem to impact |
| 13 | `landing.journey.problem.title` | Notice a problem |
| 14 | `landing.journey.problem.text` | Start with something that matters to you or your community. |
| 15 | `landing.journey.idea.title` | Shape an idea |
| 16 | `landing.journey.idea.text` | Describe it, even roughly. It doesn't need to be perfect. |
| 17 | `landing.journey.build.title` | Build and test |
| 18 | `landing.journey.build.text` | Make a first version and learn from real feedback. |
| 19 | `landing.journey.grow.title` | Grow your impact |
| 20 | `landing.journey.grow.text` | Find the people and opportunities to take it further. |

## Start where you are

| # | Key | Text |
|---|---|---|
| 21 | `landing.start.title` | Start where you are |
| 22 | `landing.start.intro` | You can begin with just one of these: |
| 23 | `landing.start.problem` | A problem you want to solve |
| 24 | `landing.start.question` | A question you want to research |
| 25 | `landing.start.idea` | A rough idea |
| 26 | `landing.start.skill` | A skill you want to put to work |

## Checks I applied

- **Voice:** sentence case, US English, no exclamation marks, no full stops on headings or labels; full sentences end with one.
- **No claims, numbers or investment wording.** No "AI", "verified", user numbers, partners or funding promises. "Opportunities" means the curated hub, not money.
- **Honest status:** string 4 says the platform isn't open yet, so the cards and stages read as what AyoungVest is for, not as features available today. When sign-up goes live, string 4 is replaced by "Start building" and string 3.
- **Employment respected:** nothing suggests a job is the lesser path (voice-and-tone §1).
- **Illustrations and icons** are decorative, with no text in them.
- **Translation:** whole sentences per key; no Amharic or Afaan Oromoo text written by Claude.

## Headline wrap (checked 2026-10-27)

- **360 px phone at 30 px:** 3 even lines. At 36 px it takes 4 lines with "build." alone, so I propose 30 px on phones.
- **Desktop at 48 px:** within a 672 px box, "build." ends up alone on a third line. I propose a wider box and balanced wrapping (`text-wrap: balance`), giving two lines, one per sentence. To be verified in the build screenshots.
