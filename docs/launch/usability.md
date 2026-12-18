# Usability test (USE-01, A4 and W5)

Decision D-639. Slice plan §5 (PP1.14-S10), D-590 Q-5. This kit was written on **2026-12-12**, before
any sessions. It holds the sessions' plan and their results. The consent text and the script were
approved by Sabona on 2026-12-12.

**Pass line (USE-01):** at least 4 of 5 participants publish a project in under 10 minutes, starting
from sign-up, without help. **Fail:** fix the blockers, then retest with 3 new participants, who must
all pass. Required for Gate A. A usability exception is allowed only with a written reason and a
fix date.

## Before the first session

| Needed | Why | Owner |
|---|---|---|
| Legal v1 published (A3) | Participants accept the real Terms and Privacy Notice at sign-up | Robera; counsel |
| Production email (S00b), smoke check's mail line passing | The verification email is part of the timed task | Robera; Sabona (smoke check) |
| `APP_ENV=production` deployed | Sessions run on production (D-590 Q-5) | Sabona; Robera |
| Sign-up opened in production (pre-check P-1) | Production builds show "Coming soon" at `/sign-up`, and the header's Sign in and Sign up links and the home page's "Start building" are hidden, until counsel's data-hosting wording replaces the placeholder (D-229, D-245) | Counsel (the wording); Sabona (the switch PR) |
| Robera's contact line filled into the consent text | Participants need someone to contact after the session | Robera |
| Amharic and Afaan Oromo versions of the consent text and the spoken script | Each written by a fluent speaker and checked by a second speaker; the English text is the reference | Robera |
| A venue and 5–7 time slots of 45 minutes | In person, on the participant's own phone | Robera |
| One trial session with someone outside the pool (not counted) | Checks the script, the timing sheet and the email on production | Sabona; Robera |

## Pre-check (D-640)

The task walked through by Sabona with Claude on **2026-12-12**, before any session: a fresh account
on the test build of `main`'s stack plus #142 to #161, local API and Mailpit, Chromium at 360 × 740
with touch, network at 150 ms and 1.6 Mbit/s, CPU slowed 4 times. Scripted, the path takes 19 s and
the email 0.8 s; a participant's time is reading and typing, so the sessions measure it.

| # | Screen | What happens | Severity | Fix |
|---|---|---|---|---|
| P-1 | Home page, `/sign-up` | No way in: the home page says "AyoungVest is getting ready to open." with no link; production builds show "Coming soon" at `/sign-up` | Blocker (for the sessions) | The sign-up switch after legal v1 (above) |
| P-2 | "Save draft" → the project editor | The app never resets the scroll position on navigation, and the browser's scroll anchoring then pins the long editor to its bottom: the participant lands on "Images and documents", 3,900 px below "Publish project" | Major | Fixed: UX-F1 (D-641) |
| P-3 | Onboarding; "Post a project" | The floating "+" (Post a project) covers the corner of Continue on step 1, and the end of the "Main sector" list on the form | Major | Fixed: UX-F2 (D-642) |
| P-4 | Own profile after "Finish setup" | On a phone the only way to post a project is the unlabelled "+"; the empty Projects section has no link | Major (likely) | Fixed on the profile: UX-F3 (D-643); Home and Marketplace: watch in the sessions |
| P-5 | Publish dialog | The IP box shows only after choosing Members only or Public, and the Publish button is below the fold; publishing without the box ticked shows "Please tick the box…" | Minor | None now; watch in the sessions |

Fine on the walk: sign-up, "Check your email", the email and its link, the eight onboarding steps
(each optional, Continue and "Skip for now" on each), the five fields of "Post a project", and
"Project published." (on top of the tab bar once it has slid in). Still to check in the trial
session: the email's delivery time on production (Resend).

## Who takes part

Recruited by Robera from the market-validation survey volunteers who agreed to be contacted.
**Invite 7 to get at least 5.**

- **Mix:** at least one student, one founder (running or starting a venture), one non-technical
  person (not working or studying in IT or software) and one low-end Android user (an Android phone
  with 3 GB of RAM or less, Android Go, or a phone more than 4 years old). One person can count for
  more than one group.
- **Each participant:** 18 or older (the minimum age is still with counsel); has never had an
  AyoungVest account; isn't on the team or a family member or close friend of it; reads English well
  enough to use the app, which is English only.
- **No incentive:** participants are not paid (Robera, 2026-12-12). They use their own phone and
  mobile data.
- **Names stay out of this repository.** Robera keeps the list that links participant numbers (P1,
  P2, …) to names and contact details, apart from the notes, and deletes it once the results are
  written up. This file and the notes use numbers only.

## Roles and setting

- **Sabona moderates** and reads the script. **Robera takes notes** and times the session on the
  timing sheet.
- **In person**, on the participant's own phone, with its own browser. Sessions run on the
  **production web address** with real accounts (D-590 Q-5).
- The consent text and the spoken script are available in **English, Amharic and Afaan Oromo**. The
  participant chooses; the app stays in English.
- **Screen recording** only with the consent box ticked, the screen only, deleted once the results are
  written up and no later than 30 days after the session.
- After the session the participant's account and project are **deleted unless they ask to keep
  them**. They delete it themselves in Settings → Delete account, with Sabona showing them where (not
  timed). Robera checks the next day that the deletion was confirmed.

## Consent text (approved 2026-12-12)

Printed, one copy per participant. Signed forms are kept by Robera with the contact list, apart from
the notes.

> **Taking part in an AyoungVest test session**
>
> AyoungVest is a website where young people in Ethiopia find collaborators, mentors and
> opportunities for their projects. We want to see whether a new member can set up a profile and
> publish a project easily. We are testing the website, not you.
>
> **What happens**
>
> - The session takes about 40 minutes, on your own phone.
> - You create a real AyoungVest account with your own email address, fill in your profile and
>   publish a project. The project can be a real idea or a made-up one.
> - Sabona guides the session. Robera takes notes and times each step. We may ask what you are
>   thinking as you go.
>
> **Your information**
>
> - Your account and project are handled like any member's, under the Terms and the Privacy Notice
>   you accept when you sign up. Other members can see a project you publish, and anyone can if you
>   choose Public, until it is deleted.
> - Our notes record how long each step took, where you got stuck and what you said about the
>   website. They use a number, not your name. Robera keeps the list that links your number to your
>   name and contact details apart from the notes, and deletes it when the results are written up.
> - We record your phone screen only if you tick the box below. The recording shows the screen, not
>   you, and we delete it once the results are written up, no later than 30 days after the session.
> - After the session we delete your account and project, unless you tell us you want to keep them.
>   Deletion is complete within 30 days.
>
> **Your choices**
>
> - Taking part is voluntary. You can skip any step, take a break or stop at any time without giving
>   a reason. If you stop, we delete your account and the notes about you.
> - You are not paid for taking part.
> - If you have questions, or change your mind later, contact Robera: [phone or email].
>
> ☐ I have read this, or had it read to me, and I agree to take part.
>
> ☐ I agree to a recording of my phone screen. (Optional. You can take part without it.)
>
> ☐ I want to keep my AyoungVest account after the session. (Optional.)
>
> Name: ______ Signature: ______ Date: ______ Participant number (filled in by us): ______

## Moderator script (approved 2026-12-12)

**Before (not timed).** "Thank you for coming. Before we start, please read this form, or I can read
it to you, in English, Amharic or Afaan Oromo. Ask me anything about it."

The participant signs. Robera notes the phone model, the Android or iOS version and the browser.
Sabona checks that the browser opens, the phone is online, they can open their email on it, and they
have never visited AyoungVest, then opens the production home page on their phone.

"We're testing the website, not you. There are no wrong answers. If something is confusing, that's
what we need to find. Please think aloud: tell me what you're looking at, what you expect and what
surprises you. During the task I won't help with the website, because we want to see what happens
when you're on your own. If you want to stop, just say so."

**Task card (timed).** Read aloud and also shown on paper:

> "Imagine a friend has just told you about AyoungVest. Starting from this page, create an account,
> set up your profile, and publish a project so other members can see it. The project can be a real
> idea or a made-up one. Tell me when you think you're done."

**During the task, only these prompts:** "What are you looking for?" · "What do you expect to
happen?" · "What would you do if you were at home?" · "Please carry on as you would on your own." ·
When they ask about the website: "What would you try?"

**If help is needed** (see the help rule): "Let's look at this together." Give the smallest hint that
gets them moving.

**After (not timed).** "Thank you, that's the task done. A few questions: What was easiest? What was
hardest or most confusing? Was there anything you expected and didn't find? From 1 to 5, where 5 is
very easy, how easy was it?"

"Would you like to keep your account, or shall we delete it now? If you'd like to delete it, it's in
Settings, and I can show you." (Not timed.) "Thank you for your time. It really helps us."

## The help rule

- **Help** is anything that shows the way in the website: pointing at the screen, naming a button,
  field or page, explaining a word, touching the phone, or confirming a choice ("yes, that's right").
- **Not help:** the prompts in the script, reading the task card again, and dealing with a fault
  outside the website (no network, a flat battery, an incoming call, the browser crashing). For those,
  pause the timer, note the reason and the paused time, and resume.
- **When the moderator helps:** after the participant asks for help twice, after 3 minutes on the
  same screen without progress, or when they want to give up. Note the time, the screen and the hint
  given. From then on the session counts as **with help** (a fail for USE-01), but it continues to
  the end, so the rest of the flow is still observed.
- **The verification email is part of the task.** The wait counts, and the moderator doesn't say
  "check your spam folder" (that would be help). An email that hasn't arrived 5 minutes after "Create
  account" is logged as a blocker.
- **The 10 minutes aren't announced.** The task stops at 20 minutes ("not finished").

## Timing sheet

One row per participant, filled in by Robera. Times are clock times (hh:mm:ss) on one phone or
watch.

- **Start:** the task card has been read and the home page is on the screen.
- **Stop:** the "Project published." message, at Members only or Public. A project left Private or
  Invited isn't published for this task.
- **Profile:** the onboarding wizard finished ("Finish setup"). Its steps are optional in the app,
  so skipping is allowed; note how many steps were filled in.
- **Net time** = stop − start − paused time. **Pass** = net time under 10:00 and no help.
- **Cross-check** (Sabona, a read-only query the same day): `users.created_at`,
  `users.email_verified_at` and `projects.published_at` for the participant's account. Plausible's
  `signup_completed`, `onboarding_completed` and `project_published` events are used instead if
  analytics is on by then (S07, D-600).

| # | Groups | Phone, OS, browser | Language | Start | Account created | Email verified | Onboarding finished (steps filled) | Draft saved | Published (level) | Paused | Help (time, screen, hint) | Net time | Pass |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| P1 | | | | | | | | | | | | | |
| P2 | | | | | | | | | | | | | |
| P3 | | | | | | | | | | | | | |
| P4 | | | | | | | | | | | | | |
| P5 | | | | | | | | | | | | | |

## Results

Not held yet. Filled in after the sessions.

| # | Net time | Help | Pass | Ease (1–5) | Kept account | Recording deleted (date) |
|---|---|---|---|---|---|---|
| P1 | | | | | | |
| P2 | | | | | | |
| P3 | | | | | | |
| P4 | | | | | | |
| P5 | | | | | | |

**USE-01:** ☐ passed (≥ 4 of 5) · ☐ failed → blockers fixed, retest below

**Issues.** Severity: **blocker**, the task can't be finished without help; **major**, finished, but
with a wrong path, an error or more than a minute's confusion; **minor**, a hesitation or something
cosmetic. Blockers and majors get their own fix slice.

| # | Participants | Screen | What happened | Severity | Fix (slice, D-number) |
|---|---|---|---|---|---|
| | | | | | |

**Retest (only after a fail):** 3 new participants, the same script; all 3 must pass.

| # | Net time | Help | Pass |
|---|---|---|---|
| P6 | | | |
| P7 | | | |
| P8 | | | |
