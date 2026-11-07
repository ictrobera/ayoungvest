---
title: Voice and Tone Guide
status: Proposed (PM0.4-S47), for founder approval
slice: PM0.4-S47 (D-203, D-214)
sources: docs/product/entrepreneurial-ux-context.md; approved strings in packages/shared/locales/en; D-192, D-199, D-212, D-214
used_by: PM0.4-S48 (action labels), S49 (empty states), S52 (landing), and every P1 slice that writes interface text
---

# Voice and Tone Guide

> **What this is.** The rules for every word a person sees in AyoungVest: buttons, labels, page text, empty states, errors, notifications and emails. It doesn't approve any text by itself. Every visible string still needs the founder's approval (D-192) and goes in the translation files (C-7).
>
> **Examples** marked **"approved"** are strings already shipped. Examples marked **"illustration, not approved"** only show a rule; S48, S49 and S52 propose the real strings.

## 1. Our voice

The voice stays the same everywhere. AyoungVest sounds like a capable friend who builds things: someone who believes you can start, tells you plainly what to do next, and never oversells.

| We are | So we write | We are not |
|---|---|---|
| **Encouraging** | Assume people can start with what they have: a problem, a question, a rough idea. | Pushy, preachy or a motivational poster |
| **Plain** | Short sentences, common words, one idea at a time. | Jargon, buzzwords, startup slang |
| **Practical** | Every message leads to a real next step that works today. | Inspiration with nowhere to go |
| **Honest** | Say only what is true now. Show what is uncertain. | Hype, invented numbers, guarantees |
| **Respectful** | Every path counts: founding, researching, inventing, and employment too. | Belittling jobs, or making anyone feel behind |
| **Confident and calm** | Clear statements, no exclamation marks needed. | Loud, cute or alarmist |

**Employment is a valued path.** Never suggest that a job is "settling" or that everyone must found a company. Entrepreneurship, research and invention are made visible alongside it, not instead of it.

## 2. Tone by situation

The voice is constant; the tone adjusts to what the person is doing and feeling.

| Situation | Tone | Rules |
|---|---|---|
| First steps, onboarding, empty states | Warm, encouraging | Say what this space is for and give one clear action. Never imply the person is behind. |
| Doing a task (forms, settings) | Neutral, brief | Labels say what to enter; help text says why only when it matters. |
| Success | Brief, factual | Confirm what happened ("Project published"); no celebration beyond that. |
| Errors and problems | Calm, clear, no blame | What happened, then what to do. No codes, no "oops". (See §5.) |
| Safety, scams, moderation | Serious, precise | State the risk and the action plainly; never soften a scam warning. |
| Legal, privacy, investment | Precise, neutral | Exact wording approved through legal review; never imply a feature that doesn't exist (§6). |
| Notifications and emails | Short, specific | Who did what, and the one action that follows. |
| The AI Mentor (R3) | Supportive, clearly AI | Always labelled as AI; marks "Verified", "Guidance" or "Unknown" (AI-05, AI-14). |

## 3. Mechanics

| Rule | Detail | Example |
|---|---|---|
| **Sentence case for all labels** (D-214) | Buttons, tabs, menu items, headings, titles: capitalize only the first word and proper names. | "Post a project", "Try again", "Go to home" (approved) |
| **US English** (D-214) | "organization", "program", "color", "center". | "Organization admins" |
| **Second person** | Talk to the person as "you"; AyoungVest is "we" only when the platform itself acts. | "We couldn't find this page." (approved) |
| **Contractions are fine** | They read naturally; keep them consistent within a message. | "You're offline. Check your connection and try again." (approved) |
| **Active voice, verbs first on actions** | A button says what happens when you press it. | "Save draft", not "Draft saving" (illustration, not approved) |
| **Specific labels** | Avoid "Submit", "Click here", "Learn more", "OK" when a precise verb exists. Use the same label for the same action everywhere. | "Publish project" instead of "Submit" (illustration, not approved) |
| **Short** | Aim for sentences under 20 words and labels under 4 words. Text grows by up to 40% in translation (UI-06). | |
| **Punctuation** | No full stop on buttons, labels, titles or single-line headings. Full sentences in body text end with one. No exclamation marks in interface text. | |
| **Numbers and dates** | Always through the formatters (PM0.3-S04): locale digits, the user's calendar, "just now" for under a minute. Never write a date or number into a string. | "{{month}} {{day}}, {{year}} {{era}}" (approved) |
| **"Please"** | Use it when asking someone to act after a problem or to wait; not on every instruction. | "Please sign in to continue." (approved) |
| **Accessible names** | Icon-only buttons get a label that says the action ("Close", "Theme"), never the icon's name. | "Close" (approved) |

## 4. Words we use

| Use | Avoid | Why |
|---|---|---|
| project | listing, pitch (for projects) | The SRS term (1.5); "listing" sounds like something for sale. |
| member; builder; helper (for roles) | user (in interface text) | People, not accounts. |
| opportunity | deal, offer | Opportunities are grants, programs, fellowships and similar (1.5). |
| Marketplace (the section name, approved) | "buy", "sell", "invest now" anywhere near it | Must never imply investment transactions (D-197, PRJ-15). |
| Sign in / Sign up (approved) | Log in / Register | Consistency with approved labels. |
| Request to join, Offer to help, Follow | Support this project (unqualified) | "Support" can read as funding (Part C of the SRS proposals, D-212). |
| verified (only with a real process) | verified, trusted, recommended (without one) | PRJ-14; OPP-01 verification status. |
| stage (as described by the team) | maturity scores, rankings | PRJ-03: stages are self-described. |

## 5. Errors, warnings and empty states

**Errors** follow the approved pattern: *what happened* (plainly, no blame) + *what to do*.
- "We couldn't connect. Check your connection and try again." (approved)
- "Some details need another look. Check the form and try again." (approved)
- Never show error codes or technical words; a short reference (approved: "Reference: {{id}}") is enough for support.
- Keep what the person typed (UI-05); say which field needs attention, next to the field.

**Warnings** (scams, irreversible actions) name the risk and the consequence, then the safe choice. Destructive buttons name exactly what they do ("Delete project"), never "Yes" or "OK".

**Empty states** turn a blank screen into a first step:
1. Say what will appear here.
2. Encourage, briefly, without implying the person is behind.
3. Offer one action that works today; if none exists yet, no button.

*Illustration, not approved* (adapted from entrepreneurial-ux §7, sentence case): "Every project starts with a question, a problem or an idea. Start with yours." Action: "Create your first project". S49 proposes the real messages.

## 6. Honesty rules

These apply to every string, including marketing copy and the landing page.

- **No claims that aren't true yet.** "AI-powered" is internal vision only (D-199, D-203, D-212 Part D). No user numbers, partners, funding, traction or "verified" without real data and a real process.
- **Investment stays informational** until legal review (C-4, LEG-02, PRJ-15): no "invest", "back", "fund this", returns, valuations or "guaranteed". "Invest in Ideas" stays off the landing page (D-212).
- **No fake urgency or pressure:** no countdowns, "only 2 left", or guilt-based prompts. Real deadlines (opportunity closing dates) are stated as facts.
- **Progress is never invented** and activity volume is never rewarded (UI-08).
- **No dead ends dressed as actions:** if a control can't do something today, it isn't shown (D-197, D-203).
- **No outcome promises:** never suggest that a profile, project or application will lead to funding, a job or acceptance.

## 7. Inclusive language

- Write for a wide range of education levels, locations, abilities and backgrounds; plain language helps everyone.
- Gender-neutral wording; no assumptions about gender, age, religion, ethnicity or location.
- No idioms, slang or culture-specific jokes ("hit it out of the park", "unicorn"): they don't translate and can exclude.
- Describe people by what they do (builders, researchers, mentors), not by labels they didn't choose.
- Never imply that someone without a startup, degree or team is less capable.

## 8. Writing for translation (Amharic and Afaan Oromoo)

AyoungVest ships English first; Amharic (R2) and Afaan Oromoo (R3) follow (L10N-01). English text is written so it can be translated well:

- **Whole sentences in one key.** Never build a sentence from fragments; word order differs between languages.
- **Named placeholders** ("{{count}}", "{{name}}"), and plurals through the translation library's plural forms, never "(s)".
- **Room to grow:** layouts allow text up to 40% longer than English and Ethiopic script (UI-06).
- **No text in images.**
- **Emphasis without italics:** our Ethiopic font (Noto Sans Ethiopic) has upright styles only, so a browser would fake the slant. Emphasize with wording or weight, never italic alone.
- **Respectful, gender-neutral address** (D-214): in Amharic and Afaan Oromoo, prefer the respectful form of "you" that doesn't mark gender. **Native-speaker reviewers make the final choice** for each language.
- **No machine translation, and no Amharic or Afaan Oromoo text written by Claude.** Translations come from qualified people and are reviewed by native speakers; until then, every non-English string is listed in `docs/i18n/needs-human-review.md`.
- Each language gets its own small glossary (project, opportunity, member, Marketplace…), kept by its reviewers so the same word is used everywhere.

## 9. Before you submit text

- [ ] Sentence case; US English; no exclamation marks.
- [ ] The label says exactly what happens, and the action works today.
- [ ] The message is true now: no claims, numbers, "verified", investment or outcome wording without a basis (§6).
- [ ] Errors say what happened and what to do; no codes.
- [ ] Empty states give one working next step, or none.
- [ ] Whole sentences in one key, named placeholders, plural forms.
- [ ] The new string is listed for the founder's approval (D-192) and, for other languages, in `needs-human-review.md`.

## 10. Open points for S48 and S49

- **S48 (action-label glossary):** the approved labels and the action each performs, in sentence case; resolves "Submit"-style labels before P1.1 builds forms.
- **S49 (empty-state copy):** messages for the R1 empty states (projects, connections, saved opportunities, notifications, search results), each with its working action.
- Existing approved strings are mostly consistent with this guide. One inconsistency for S48 to settle: "This part of AyoungVest is coming soon" has no full stop, while "We couldn't find this page." has one.
