---
title: Empty-State Copy (R1)
status: Proposed (PM0.4-S49), every string awaiting founder approval (D-192)
slice: PM0.4-S49 (D-203, D-215)
rules: docs/product/voice-and-tone.md §5 (approved): say what will appear here; encourage briefly without implying anyone is behind; one action that works today, or none
actions: labels from docs/product/action-labels.md (S48, proposed)
srs: clean SRS v0.3 (D-215); UI-03, UI-08
---

# Empty-State Copy (R1)

**What this is.** The text for every R1 empty state members will see, shown by the shared `EmptyState` component (PM0.3-S08): a title, a short description and at most one action. Titles have no full stop; descriptions are sentences and end with one.

**How to approve.** Mark each row, or reply "approve all" with any exceptions. Approved text goes into the translation files when the feature slice that shows it is built.

**Rules applied.** No invented numbers or progress (UI-08), no investment wording (D-212), no action unless it works at the same release, and different text for your own empty space and for someone else's (you can act on yours).

**Not in this batch:** admin, curator and moderator queues (with their labels batch), and R2+ areas (messages, mentors, organizations).

## Proposed empty states

| # | Where (key) | Title | Description | Action (S48 label) | Requirement, phase |
|---|---|---|---|---|---|
| 1 | Your profile, Projects (`profile:empty.ownProjects`) | No projects yet | Every project starts with a question, a problem or an idea. Start with yours. | Post a project (approved) | PRF-03; P1.3, P1.6 |
| 2 | Someone else's profile, Projects (`profile:empty.projects`) | No projects yet | Projects this member creates or joins will appear here. | — | PRF-03 |
| 3 | Your profile, Activity (`profile:empty.ownActivity`) | No activity yet | Your posts, project updates and comments will appear here. | — | PRF-05; P1.8 |
| 4 | Someone else's profile, Activity (`profile:empty.activity`) | No activity yet | Posts, project updates and comments from this member will appear here. | — | PRF-05 |
| 5 | Your connections (`network:empty.connections`) | No connections yet | Connect with people who share your interests or can help with your work. | Find people | NET-01, NET-09; P1.5, P1.9 |
| 6 | Connection requests (`network:empty.requests`) | No pending requests | Requests people send you will appear here. | — | NET-01, NET-02 |
| 7 | Home feed (`feed:empty.feed`) | Your feed is quiet for now | Follow people and projects to see their posts and updates here. | Find people | NET-04, NET-06; P1.8 |
| 8 | Comments on a post or update (`feed:empty.comments`) | No comments yet | Share a thought or ask a question. | — (the comment box is already there) | NET-07 |
| 9 | Your project, Updates (`projects:empty.ownUpdates`) | No updates yet | Share progress, lessons and next steps. Followers see them in their feed. | Post update | PRJ-08; P1.6 |
| 10 | Someone else's project, Updates (`projects:empty.updates`) | No updates yet | Progress updates from the team will appear here. | — | PRJ-08 |
| 11 | Your project, Join requests (`projects:empty.joinRequests`) | No join requests | Requests from people who want to join your team will appear here. Listing the skills you need helps the right people find you. | Edit project | PRJ-05, PRJ-10; P1.7 |
| 12 | Saved opportunities (`opportunities:empty.saved`) | No saved opportunities yet | Save opportunities that fit your goals to keep track of their deadlines here. | Explore opportunities | OPP-06; P1.10 |
| 13 | Opportunity Hub, nothing open (`opportunities:empty.hub`) | No open opportunities right now | New opportunities will appear here once they're added and checked. | — | OPP-01, OPP-03; P1.10 |
| 14 | Search with no results: people, projects or opportunities (`common:empty.search`) | No results | Try different words or remove some filters. | Clear filters | NET-09, PRJ-09, OPP-05; P1.9, P1.10 |
| 15 | Notifications (`notifications:empty`) | You're all caught up | New requests, comments and updates will appear here. | — | NOT-01; P1.4 |
| 16 | Blocked members, settings (`settings:empty.blocked`) | No blocked members | People you block will appear here. You can unblock them at any time. | — | TRS-02; P1.5 |

## New action labels used here (add to S48 on approval)

| Key | Label | Action it performs | Requirement |
|---|---|---|---|
| `network:findPeople` | Find people | Opens people search | NET-09 |
| `opportunities:explore` | Explore opportunities | Opens the Opportunity Hub | OPP-05 |

"Explore opportunities" also appears in entrepreneurial-ux §7; here it's in sentence case and leads to a live page.

## Choices to note

- **Row 1** adapts the entrepreneurial-ux §7 example ("Every meaningful project begins with…") in our own words, shorter and in sentence case.
- **Row 7** says "people and projects", not "organizations": organization pages arrive in R2 (ORG-01), so following them isn't possible in R1.
- **Row 11** nudges toward listing needed skills (PRJ-05) instead of promising that people will come.
- **Row 13** says "added and checked", matching the curators' verification and "last checked" dates (OPP-01, OPP-02); it promises no number or timing.
- **Row 15** "You're all caught up" is the only title that isn't "No … yet"; it fits a list that empties as you read it.
