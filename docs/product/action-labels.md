---
title: Action-Label Glossary (R1)
status: Approved (D-216, 2026-10-26), all labels and the full-stop fix; "Start building" plan approved (§10, D-217), shown only once sign-up is live
slice: PM0.4-S48 (D-203, D-215)
rules: docs/product/voice-and-tone.md (approved, D-215): sentence case, US English, specific verbs, no full stop on labels
srs: clean SRS v0.3 (D-215)
---

# Action-Label Glossary (R1)

**What this is.** Every button and action label that R1 members will see, with the action it must perform and the requirement behind it. One action has one label everywhere. A label may only appear where its action works (no dead buttons).

**How to approve.** Mark each row, or reply "approve all" with any exceptions. Approved labels go into the translation files when the feature slice that uses them is built; this slice changes no code.

**Not in this batch:**
- Admin, curator and moderator console labels (P1.2, P1.10 curation, P1.11 moderation, P1.13): a separate batch.
- The legal acceptance wording at sign-up (TRS-08): it comes from the legal documents' review (PM0.4-S01).
- R2+ actions (messaging, sharing, mentorship).

**Already approved** (D-197, D-199, D-202, D-205), reused as is: Post a project, Try again, Close, Go to home, Sign in, Sign up, Reload, Later, Back to app.

## 1. Full-stop fix (approved strings to change)

Rule (voice-and-tone §3): no full stop on labels, titles and headings; full sentences in body text, messages and toasts end with one.

| Key | Now | Proposed | Why |
|---|---|---|---|
| `common:comingSoon.text` | This part of AyoungVest is coming soon | This part of AyoungVest is coming soon. | Body sentence (like "We couldn't find this page.") |
| `common:routeError.title` | This page couldn't load. | This page couldn't load | It's the page heading |
| `common:pwa.updateAvailable` | A new version of AyoungVest is available | A new version of AyoungVest is available. | A toast message is a sentence |

Approved (D-216). They ship in the PM0.3-S10 PR after 2026-11-01, with their test updates.

## 2. General actions (`common:actions.*`)

| Key | Label | Action it performs | Requirement |
|---|---|---|---|
| `cancel` | Cancel | Closes the form or dialog without saving | UI-05 |
| `saveChanges` | Save changes | Saves edits to an existing item | UI-05 |
| `back` | Back | Returns to the previous step of a multi-step flow | ACC-07 |
| `showMore` | Show more | Loads the next page of a list | NET-06, PRJ-09 |
| `edit` | Edit | Opens the item in edit mode (with the item's name as the accessible name) | general |
| `delete` | Delete | Opens a confirmation; the confirming button names the item (see §8) | general |

## 3. Account (`auth:*`, P1.1)

| Key | Label | Action it performs | Requirement |
|---|---|---|---|
| `signUp.submit` | Create account | Creates an unverified account and sends the verification email | ACC-01 |
| `signIn.submit` | Sign in | Starts a session | ACC-04 |
| `signOut` | Sign out | Ends the session | SEC-03 |
| `verify.resend` | Resend verification email | Sends a new verification link | ACC-02, ACC-03 |
| `reset.request` | Send reset link | Emails a one-hour reset link (same response whether or not the email exists) | ACC-05 |
| `reset.submit` | Set new password | Saves the new password; the link can't be used again | ACC-05 |

## 4. Onboarding and profile (`profile:*`, P1.3)

| Key | Label | Action it performs | Requirement |
|---|---|---|---|
| `onboarding.continue` | Continue | Saves this step and opens the next | ACC-07 |
| `onboarding.skip` | Skip for now | Leaves this step empty and opens the next (editable later) | ACC-07 |
| `onboarding.finish` | Finish setup | Saves the last step and opens the profile | ACC-07 |
| `edit` | Edit profile | Opens profile editing | PRF-01 |
| `photo.upload` | Upload photo | Opens the file picker (JPEG, PNG or WebP, up to 5 MB) | PRF-07 |
| `photo.remove` | Remove photo | Removes the profile photo | PRF-07 |
| `experience.add` | Add experience | Adds an experience entry | PRF-02 |
| `education.add` | Add education or training | Adds an education or training entry | PRF-02 |
| `publication.add` | Add research or publication | Adds a research or publication entry | PRF-02 |
| `entry.moveUp` / `entry.moveDown` | Move up / Move down | Reorders an entry (keyboard-accessible alternative to dragging) | PRF-02 |
| `visibility.label` | Who can see your profile | Field label; options below | PRF-06 |
| `visibility.everyone` | Everyone | Profile visible to visitors and search engines | PRF-06 |
| `visibility.members` | Members only | Profile hidden from visitors and search engines | PRF-06 |

## 5. Network (`network:*`, P1.5)

| Key | Label | Action it performs | Requirement |
|---|---|---|---|
| `connect` | Connect | Opens the request form (optional note, up to 300 characters) | NET-01 |
| `sendRequest` | Send request | Sends the connection request | NET-01, NET-03 |
| `withdraw` | Withdraw request | Cancels a pending outgoing request | NET-01 |
| `accept` | Accept | Accepts a connection or join request | NET-02, PRJ-10 |
| `decline` | Decline | Declines it without notifying the sender | NET-02, PRJ-10 |
| `follow` | Follow | Follows a person, project or organization | NET-04 |
| `following` | Following | Shown when followed; activating it unfollows (accessible name "Unfollow {{name}}") | NET-04 |
| `block` | Block | Opens a confirmation, then blocks (no notification to them) | TRS-02 |
| `unblock` | Unblock | Removes the block | TRS-02 |

## 6. Projects and teams (`projects:*`, P1.6, P1.7)

| Key | Label | Action it performs | Requirement |
|---|---|---|---|
| `saveDraft` | Save draft | Saves the project as a draft (also autosaved every 30 seconds) | PRJ-01, UI-05 |
| `publish` | Publish project | Shows the patent-disclosure notice, then publishes | PRJ-01, PRJ-07 |
| `edit` | Edit project | Opens project editing | PRJ-04 |
| `visibility.label` | Who can see this project | Field label: public summary, members only, invited collaborators, private | PRJ-06 |
| `postUpdate` | Post update | Adds a dated update to the progress log and followers' feeds | PRJ-08 |
| `requestToJoin` | Request to join | Opens the request form (role), then notifies the owner | PRJ-10 |
| `inviteMember` | Invite member | Invites a member to the team | PRJ-12 |
| `changeRole` | Change role | Sets a team member's role (admin or editor) | PRJ-12 |
| `removeMember` | Remove from team | Opens a confirmation, then removes the member | PRJ-12 |

## 7. Feed and posts (`feed:*`, P1.8)

| Key | Label | Action it performs | Requirement |
|---|---|---|---|
| `composer.submit` | Post | Publishes the post to connections and followers | NET-05 |
| `addImage` | Add image | Attaches an image (up to 4) | NET-05 |
| `comment` | Comment | Opens or sends a comment | NET-07 |
| `like` | Like | Likes; activating again removes it (accessible names "Like" / "Remove like") | NET-07 |
| `editComment` | Edit comment | Edits your own comment | NET-07 |
| `deleteComment` | Delete comment | Opens a confirmation, then deletes your own comment | NET-07 |

## 8. Search, opportunities, notifications, safety and account data

| Key | Label | Action it performs | Requirement |
|---|---|---|---|
| `common:search.submit` | Search | Runs the search | NET-09, PRJ-09, OPP-05 |
| `common:search.clearFilters` | Clear filters | Removes all filters | NET-09, PRJ-09, OPP-05 |
| `network:findPeople` | Find people | Opens people search (from S49 empty states) | NET-09 |
| `opportunities:explore` | Explore opportunities | Opens the Opportunity Hub (from S49 empty states) | OPP-05 |
| `opportunities:save` | Save | Adds the opportunity to Saved | OPP-06 |
| `opportunities:saved` | Saved | Shown when saved; activating it removes it (accessible name "Remove from saved") | OPP-06 |
| `opportunities:viewSource` | View source | Opens the original listing on the source's site | OPP-01, LEG-05 |
| `opportunities:applyOnSite` | Apply on their site | Opens the application page on the organizer's site (shown only when there is an application link) | OPP-01 |
| `opportunities:includeClosed` | Include closed | Filter that adds closed opportunities to results | OPP-03 |
| `notifications:markAllRead` | Mark all as read | Marks every notification as read | NOT-01 |
| `common:report.open` | Report | Opens the report form with reasons | TRS-01, OPP-07 |
| `common:report.submit` | Send report | Sends the report to the moderation queue | TRS-01, TRS-03 |
| `common:appeal` | Appeal this decision | Opens the appeal form from a removal or restriction notice | TRS-05 |
| `settings:exportData` | Request my data | Starts the data export (a file within 7 days) | PRF-09 |
| `settings:deleteAccount` | Delete account | Opens the deletion flow (email confirmation) | PRF-08 |
| `settings:deleteAccountConfirm` | Delete my account | Confirms deletion; the profile is hidden at once | PRF-08 |

**Confirmation buttons name the item:** "Delete comment", "Remove from team", "Block {{name}}", "Delete my account". Never "Yes" or "OK".

## 9. Labels we deliberately don't use

| Not used | Why | Use instead |
|---|---|---|
| Submit, OK, Click here, Learn more | Vague (voice-and-tone §3) | The specific verb above |
| Support this project, Invest, Back this, Fund | Can read as funding; investment stays informational (D-212) | Request to join, Follow |
| Apply (inside AyoungVest) | We don't process applications in R1 | Apply on their site |
| Log in, Register | Not our approved terms | Sign in, Create account |
| Publish my idea (from entrepreneurial-ux) | "Idea" vs "project"; vague target | Publish project |
| Start building | **Reserved, not unused for good:** see §10 | — until §10's conditions are met |

## 10. "Start building" as the landing page's main call to action (approved, D-217)

**Why it was on the "not used" list.**
1. **No real action yet.** Today a visitor can't sign up (Sign up stays hidden until P1.1, D-197/D-199) or create a project (P1.6). A button would be a dead end, which the no-dead-buttons rule forbids.
2. **It names a journey, not a single action.** The guide asks a label to say exactly what happens when pressed. "Start building" only passes that test if its destination is fixed and the steps after it lead straight to building.
3. It was written in Title Case ("Start Building"); in sentence case it's "Start building". That part is easily fixed.

**Proposal: how it becomes a real action.**

| Who presses it | What happens |
|---|---|
| A visitor | Opens **Create account** (`/sign-up`, P1.1). After verifying their email they go to profile setup (ACC-02, ACC-07); its last step offers **Post a project** next to **Skip for now**, so the path leads straight to a draft project (PRJ-01). |
| A signed-in member | Never sees it: the landing page sends members to Home (VisitorOnly, PM0.3-S06). |

- **Key:** `common:landing.startBuilding` (S52), sentence case.
- **Supporting line under it** (S52, needs approval then): a short sentence saying the next step is creating an account, so the click holds no surprise. (No pricing claim unless approved.) Wording to be proposed in S52.

**When it becomes valid (conditions):**
1. **P1.1 is live:** sign-up and email verification work in production. → The button may appear, leading to Create account.
2. **P1.3 and P1.6 are live:** profile setup ends with the "Post a project" step, and project drafts work. → The promise "start building" is kept end to end.
3. **R1 launch** includes both, so the CTA is valid at the public launch. Before then, S52 ships the landing page **without** it (or with only live links), and it stays disabled in the nav config, like Sign up today.

**Small additions this needs (proposed, for approval):**
- P1.3: a final onboarding step offering "Post a project" or "Skip for now" (both labels are already approved).
- S52: the CTA, shown only when the sign-up feature flag is on.

