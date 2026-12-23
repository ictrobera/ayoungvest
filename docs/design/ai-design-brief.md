# AyoungVest: page brief for AI design tools (Stitch, Figma AI)

How to use it: paste **Part 1 (master context)** first, or at the top of every prompt. Then paste
one page block from Part 3 at a time, or a group of them. Each page block says what the page is for,
what is on it, and the states it must show. Ask the tool for **mobile (360 px) and desktop
(1280 px)**, **light and dark**, for every page.

---

## Part 1. Master context (paste this first)

> Design screens for **AyoungVest**, an innovation network and venture ecosystem for young people,
> starting in Ethiopia. Members post projects (ventures, inventions, research), find co-founders
> and collaborators, follow each other, share updates, and browse curated opportunities
> (scholarships, grants, competitions, fellowships, jobs). Tagline: "Where young ideas meet
> opportunity." Headline: "The future isn't just something you find. It's something you build."
>
> **Character:** premium and trustworthy; ambitious but practical; youthful but professional.
> African in confidence, global in standards. The look comes from colour, weight, spacing and
> restraint, not decoration. Think Linear or Notion calm, with LinkedIn-level clarity, not a
> flashy startup site.
>
> **Users:** students and young founders in Ethiopia, mostly on mid-range Android phones over
> slow connections. Mobile first. Every screen must stay readable at 360 px wide.
>
> **Colour (light / dark):**
> - Page background: warm white `#fbfaf7` / `#0e1311`
> - Text: charcoal `#1c211e` / `#e9eeea`; secondary text `#555c57` / `#a5afa8`
> - Cards: `#ffffff` / `#151c18`; quiet areas `#f0eee8` / `#1e2622`
> - Brand: forest green `#17643f` / emerald `#4cc48a` (buttons, links, active nav, focus ring)
> - Hover and selected tint: `#e4f0e8` / `#1f3329`
> - Highlight: gold `#a8741a` / `#e2b34e`, decorative only (milestone dots, thin lines), never
>   on green fills
> - Status: success green, warning amber, danger red, always paired with an icon or words
> - WCAG 2.2 AA contrast in both themes
>
> **Type:** system font stack (system-ui, Segoe UI, Roboto), Noto Sans Ethiopic for Amharic.
> Weights 400 (text) and 600 (headings, buttons) only. Body 16 px, never smaller on mobile.
> Page headings 24 px, section headings 20 px, landing display 48 px. Sentence case everywhere.
> Layouts must survive text 40% longer than English (Amharic and Afaan Oromoo come later).
>
> **Shape and spacing:** 8 px radius (4–12 px variants), no pill buttons (only small badges and
> avatars are round). 4 px spacing grid; 16–24 px between blocks. Every tap target at least
> 44 px tall. Flat controls: borders, no shadows on buttons or inputs. One primary button per
> view; secondary actions as outline or ghost buttons. One focus style: a 2 px green outline,
> offset 2 px.
>
> **Icons:** lucide, 2 px stroke, always next to a word, never emoji.
>
> **Illustrations:** abstract 2 px line drawings, no people: seed growing into a tree (growth),
> sketch becoming a prototype (building), connected nodes (collaboration). Charcoal lines, green
> highlights, gold only for milestone dots.
>
> **Logo:** a charcoal "AV" style mark whose V's rising arm is forest green (emerald on dark),
> wordmark "AyoungVest" in Jost 500.
>
> **Don't:** gradients, glassmorphism, neon, floating blobs, stock photos, fake statistics,
> invented "verified" badges, decorative animation. Every list needs real empty, loading
> (skeleton) and error states.
>
> **Footer on public pages:** "AyoungVest doesn't grant startup designation. Designation comes
> only from the official StartupET platform."

---

## Part 2. The three page frames

Design these first; every page sits in one of them.

### Frame A. Public (visitors, not signed in)
Top bar: the AyoungVest logo on the left; on the right the language select (English for now),
a light/dark toggle and a **Sign in** link. (**Sign up** sits next to it once sign-up opens;
design it, but show it as a separate variant.) Below 640 px the header links become icon buttons.
Footer: the designation notice; space for legal links (Terms, Privacy, Code of conduct, IP notice).

### Frame B. App (signed-in members)
- **Desktop (768 px and up):** left side navigation, in this order: Home, Network, Marketplace
  (projects), Opportunities, Notifications (with an unread count), Profile. A green "Post a
  project" button at the top of the side nav. Space for later items, shown as disabled or "Soon":
  Messages, Mentors, Lab, Challenges.
- **Mobile:** a top bar (logo, notifications bell with count, avatar) and a bottom tab bar with
  Home, Network, Marketplace, Opportunities, More. "More" opens a sheet with Profile, Settings,
  Sign out and the later items.
- An optional site-wide announcement banner just under the top bar (dismissible, set by admins).
- An offline notice strip when the connection drops.

### Frame C. Admin (admins and moderators)
A dense, calm back office: left nav grouped as **Overview** (Dashboard, Metrics), **People**
(Users, Data requests, Retention review), **Moderation** (Queue, Appeals, Self-reviews,
Moderation metrics, Search abuse), **Content** (Opportunities, Sources, Verifications, Curation
reports, Featured projects), **System** (Settings, Runtime limits, Team caps, Audit log).
A "Back to app" link at the top. Tables first, generous row height, filters above each table.

---

## Part 3. Pages

### 3.1 Public pages (Frame A)

**1. Landing page** (`/`)
The front door. Hero: the headline, the tagline, one line "AyoungVest is an innovation network
and venture ecosystem, starting in Ethiopia", and the seed-to-tree illustration. Primary button
"Start building" (goes to sign-up; while sign-up is closed, show the line "AyoungVest is getting
ready to open" in its place). Sections: "What you can build here" (three cards: Start a venture,
Prototype an invention, Find people to build with, each with its line icon); "From problem to
impact" (four numbered steps: notice a problem, shape the idea, find your team, build and share
progress); featured projects (cards, only real ones); open opportunities preview; a closing call
to action. Must feel premium on a phone.

**2. Sign in** (`/sign-in`)
A focused, centred card, not a bare form on an empty page. Desktop: two columns, the brand side
(logo, "Welcome back", tagline, the growth illustration) and the form side. Mobile: the card only.
Fields: Email, Password (with show/hide). Primary button "Sign in". Links: "Forgot your
password?", and "New to AyoungVest? Create account" (only when sign-up is open; otherwise
"AyoungVest is getting ready to open"). States: wrong email or password; too many attempts
(a countdown until you can try again, button disabled); email not verified (with "Resend
verification email"); "Your password was changed, sign in again" notice.

**3. Sign up** (`/sign-up`)
Same frame as sign-in. Fields: full name, email, password (strength hint, rules listed),
date of birth or age confirmation, agree to Terms and Privacy (links), a short note on where
data is hosted. Primary button "Create account". Variant: "Coming soon" page while sign-up is
closed (illustration, one line, link back home).

**4. Check your email** (`/check-email`)
After sign-up or a reset request: a mail line illustration, "Check your email", the address it was
sent to, "Resend" (with a cooldown), "Use a different email".

**5. Verify email** (`/verify-email`)
Opened from the email link. States: verifying (spinner), verified (success, "Continue" to
onboarding), link expired or used (explain, "Send a new link").

**6. Forgot password** (`/forgot-password`)
Email field, "Send reset link", always the same neutral confirmation (never reveals whether the
account exists).

**7. Reset password** (`/reset-password`)
New password and confirm, rules listed, "Set new password". States: link expired, success (go to
sign in).

**8. Account restricted** (`/account-restricted`)
Shown when a suspended or banned member signs in: what happened, the reason category, until
when (for a suspension), and "Appeal this decision". Calm and respectful, not alarming.

**9. Account deletion scheduled** (`/account-deletion-scheduled`)
The account is waiting to be deleted: the date it will be purged, "Cancel deletion" (primary).

**10. Confirm or cancel deletion** (`/account/delete-confirm`, `/account/delete-cancel`)
Opened from email links: a single clear result each ("Your account will be deleted on …" /
"Deletion cancelled, welcome back").

**11. Appeal** (`/appeal`, also `/appeals/:id` when signed in)
Appeal a moderation decision: what was decided (post, comment, project or account), the reason,
a text box "Why should we look again?", "Send appeal". After sending: status (received, under
review, decided) and the decision.

**12. Legal documents** (`/legal/terms`, `/legal/privacy`, `/legal/conduct`, `/legal/ip`)
A comfortable reading page: title, version and date, a "Draft" banner while under legal review,
table of contents (side on desktop, collapsible on mobile), long-form text with good line length.

**13. How we choose featured projects** (`/about/featured`)
A short explainer page: the criteria, who decides, how to be considered.

**14. Not found** (any unknown path)
"Page not found", a small line illustration, buttons to Home and back.

### 3.2 Pages visitors and members both see (Frame A for visitors, Frame B for members)

**15. Marketplace: browse projects** (`/projects`)
Search projects. Search bar on top; filters: sector, stage (idea, prototype, early venture…),
skills needed, location, "accepting join requests". Results as project cards: cover image or a
neutral placeholder, name, one-line summary, sector and stage badges, skills needed, owner avatar
and name, team size, "Accepting requests" tag. Featured projects row on top. Visitors see only
public summaries and a "Sign in to see more" prompt. Empty state: "No projects match" with
"Clear filters". Loading: card skeletons.

**16. Project page** (`/projects/:id`)
Header: cover image, project name, summary, sector and stage, owner and team avatars, visibility
badge (Public summary, Members only, Invited, Private). Primary action depends on the viewer:
"Request to join" (member), "Edit project" (owner), "Sign in to view" (visitor). Sections:
About (problem, solution, progress), Skills needed, Team, Updates (a timeline of posts), Images
and documents. States: private ("This project is private"), visitor sign-in prompt, only the
summary for visitors when it's public summary.

**17. Opportunities hub** (`/opportunities`)
Curated opportunities. Search bar; filters: type (scholarship, grant, competition, fellowship,
job, accelerator), field, eligibility, location, deadline (closing soon). Cards: title,
organisation, type badge, deadline (with "Closes in 5 days" when close), location,
"Verified" badge only when an admin verified it, "Save" bookmark. Toggle "Include unverified".
Empty state: "No open opportunities right now".

**18. Opportunity detail** (`/opportunities/:id`)
Title, organisation, type, deadline, eligibility, amount or benefit, how to apply (button "Apply
on their site", opens a new tab), source link, verified status and date, "Save", "Report a
problem". Closed state: "This opportunity is closed". Visitors: "Sign in to save".

**19. Profile (someone else's)** (`/u/:handle`)
Header: photo, name, headline, location, roles (founder, student, mentor…), "Connect" and
"Follow" buttons (or "Pending", "Connected", "Message" later), more menu (Block, Report).
Mutual connections. Tabs: About (bio, skills, interests, sectors, languages, goals: "Looking
for / Can help with"), Experience and education, Projects, Activity (posts). Members-only
profiles show visitors "Sign in to see this profile" with no data.

**20. Post page** (`/posts/:id`)
A single post: author, time, text, link preview or images, linked project (for a project
update), likes (open "People who liked this"), comments thread with a comment box, edit or delete
for the author, report for others. Visitors: "Sign in to see this post".

### 3.3 Member pages (Frame B)

**21. Onboarding wizard** (`/onboarding`)
Shown right after the first sign-in. One question per screen, a progress indicator (step 3 of 8),
"Continue" (primary), "Back", "Skip for now" on every step. Steps: 1 What do you do? (roles,
multi-select chips), 2 Where are you based? (city, country), 3 Which languages do you speak?,
4 What are your skills? (tag input with suggestions), 5 What are you interested in?,
6 Which sectors do you work in?, 7 What are you looking for, and how can you help?, 8 Who can
see your profile? (Public or Members only, with an explanation), then "Finish setup". Warm,
quick, never a long form.

**22. Home feed** (`/home`)
Centre column: a composer at the top ("Share an update…", attach image or link, pick a project
for a project update), then the feed: posts and project updates from connections, people you
follow and your projects. Each post card: author, time, text, media, like, comment, share link,
more menu. Right column on desktop: "Find people and projects" picks, opportunities closing soon,
your profile completeness. Empty state: "Your feed is quiet for now" with suggestions to follow
people and projects.

**23. Network** (`/network`)
Tabs: Connections, Requests (received and sent, Accept / Decline), Following, Followers,
Suggestions. Each person as a row or card: photo, name, headline, mutual connections, action
button. Search within connections. Empty state per tab ("No connections yet", "No pending
requests"…).

**24. Notifications** (`/notifications`)
A list grouped by Today, This week, Earlier: connection requests, accepted requests, likes,
comments, join requests, team invitations, mentions, opportunity deadlines, moderation notices.
Unread items highlighted, "Mark all as read", undo after an action. Empty state: "You're all
caught up".

**25. My profile** (`/profile`)
Your own profile as others see it, with "Edit profile" and "Copy profile link", a profile
completeness card, and on an empty profile a labelled "Post a project" call to action. Empty
Activity tab: "No activity yet".

**26. Edit profile** (`/profile/edit`)
Sections, each saving on its own: Photo (upload, crop dialog with zoom, remove), Basics (name,
headline, location), About (bio), Roles, Skills, Interests, Sectors, Languages, Goals,
Experience, Education, Publications (each a list you add to, reorder by drag or keyboard, edit and
delete), Visibility (Public / Members only).

**27. Post a project** (`/projects/new`)
Start a draft: project name, one-line summary, type (venture, invention, research, social
project), sector, stage. "Create draft" opens the editor.

**28. Project editor** (`/projects/:id/edit`)
Sectioned editor with autosave ("Saved 2 min ago"): Basics, Problem, Solution, Progress and
stage, Skills needed, Images and documents (upload, set cover, reorder, delete, size limits),
Visibility ("Who can see this project": Public summary, Members only, Invited people, Private,
each explained, with an IP notice for Public summary). Publish panel: "Publish project", and for a
published project "Change who can see this project", "Unpublish", "Archive", "Delete" (type the
name to confirm). Conflict state: "Someone else saved this section" with a choice. Offline state:
the change is kept on this device and offered back.

**29. My projects** (`/projects/mine`)
Tabs: Drafts, Published, Archived, Deleted (restore within a time limit). Project rows with
status, visibility, last edited, team size and quick actions. Empty state per tab.

**30. Project team** (`/projects/:id/team`)
Team: name and avatar list with roles (Owner, Admin, Member); change role, remove, "Step down as
admin", "Leave project", "Offer ownership". Join requests list (Accept / Decline with an optional
message). "Accepting join requests" switch. "Invite member" (search members, add a role and a
note).

**31. Invitations** (`/invitations`)
Team invitations you received and sent: project, who invited you, role offered, note, Accept /
Decline (or Withdraw for sent ones). Empty state.

**32. Saved opportunities** (`/opportunities/saved`)
Your bookmarked opportunities sorted by deadline, closed ones greyed at the bottom, remove from
saved. Empty state: "No saved opportunities yet".

**33. Settings hub** (`/settings`)
A list of settings sections with a one-line description each: Account, Preferences, Privacy,
Blocked members, My reports, Download your data, Data requests, Delete account.

**34. Account settings** (`/settings/account`)
Email (change, with re-verification), password (change, needs current password), active sessions
(this device and others, "Sign out of all other devices"), "Sign out".

**35. Preferences** (`/settings/preferences`)
Language (English; Amharic and Afaan Oromoo marked "coming soon"), theme (Light, Dark, System),
calendar (Gregorian or Ethiopian), email notification choices.

**36. Privacy settings** (`/settings/privacy`)
Profile visibility, "Show my profile in search", who can send connection requests, hide my
connections, include unverified opportunities in suggestions. Each switch explained in one line.

**37. Blocked members** (`/settings/blocked`)
List of blocked people with "Unblock" (confirm dialog). Empty state: "No blocked members".

**38. My reports** (`/settings/reports`)
Reports you filed: what you reported, reason, date, status (received, reviewed, action taken).

**39. Download your data** (`/settings/data-export`)
Explain what's included, "Request export", status (preparing, ready with a download link,
expired after 7 days).

**40. Data requests** (`/settings/data-requests`)
Other privacy requests: correct, restrict, object. A form to submit one and a list of past
requests with status.

**41. Delete account** (`/settings/delete-account`)
Serious but calm: what gets deleted and when (hidden now, purged after a grace period), what
stays (for legal reasons), re-enter password, "Delete my account" (danger button), then "We've
emailed you a link to confirm".

### 3.4 Admin pages (Frame C)

**42. Admin dashboard** (`/admin`)
Today at a glance: new members, active members, projects published, open moderation cases,
overdue requests, appeals waiting; quick links to each queue.

**43. Metrics** (`/admin/metrics`)
Charts and tables by day or week: sign-ups, verified, onboarding finished, activation, retention,
projects, posts, connections; breakdowns by role, location and sector; date range picker;
"Export CSV" (audited).

**44. Users** (`/admin/users`) and **User detail** (`/admin/users/:id`)
Searchable table of members (name, email, status, role, joined, last active), filters by status.
Detail: profile summary, account status, roles (make moderator or admin), suspend, ban, restore,
sessions, reports about and by them, audit history.

**45. Moderation queue** (`/admin/moderation`) and **Case** (`/admin/moderation/cases/:id`)
Queue of reported posts, comments, projects and profiles: item preview, reason, number of
reports, age, overdue flag. Case page: the content in context, all reports, the member's history,
actions (dismiss, hide, remove, warn, suspend) with a required reason, notes, decision log.

**46. Appeals** (`/admin/moderation/appeals`) and **Self-reviews** (`/admin/moderation/self-reviews`)
Appeals waiting for a decision, with the original decision side by side; uphold or reverse with
a reason. Self-reviews: a second moderator checks a sample of decisions.

**47. Moderation metrics** (`/admin/moderation/metrics`)
Cases opened and closed, time to decision, overdue requests, outcomes by moderator.

**48. Search abuse** (`/admin/search-abuse`)
Unusual search patterns (scraping, enumeration), with block or allow actions.

**49. Opportunities curation** (`/admin/opportunities`, `/new`, `/:id`)
Table of listings (draft, open, closed, hidden), filters, "New listing". Editor: every field of
the detail page, source link with duplicate warning, deadline, publish, hide.

**50. Sources** (`/admin/opportunities/sources`)
Registered sources (organisations and feeds): name, link, trust level, last checked; register and
edit.

**51. Verifications** (`/admin/opportunities/verifications`)
Verify a listing (checked against the source, by whom, when), remove verification, spot-check a
sample of verifications.

**52. Curation reports** (`/admin/opportunities/reports`)
Problems members reported on listings (wrong deadline, broken link, scam); resolve each.

**53. Featured projects** (`/admin/featured`)
Choose and order featured projects against the published criteria, with a reason for each.

**54. Data requests (admin)** (`/admin/data-requests`) and **Retention review** (`/admin/retention-review`)
Members' privacy requests with due dates and status; records past their retention period that
need a human decision.

**55. Platform settings** (`/admin/settings`), **Runtime limits** (`/admin/settings/runtime-limits`), **Team caps** (`/admin/settings/team-caps`)
The announcement banner editor (text, link, type, start and end, preview), sign-up switch and
other platform switches; rate and size limits; maximum team sizes. Every change asks for a reason
and is audited.

**56. Audit log** (`/admin/audit`)
Read-only table of every admin and moderator action: who, what, on which record, when, reason;
filters and search.

---

## Part 4. Shared pieces to design once

- Buttons (primary, outline, ghost, danger; 44 px), inputs, selects, chips and tag input,
  switches, tabs, dialogs, bottom sheets (mobile), toasts, tooltips, badges, avatars.
- Cards: project, person, post, opportunity, notification row.
- Empty state, loading skeleton, error state ("Something went wrong" with "Try again"),
  offline notice, announcement banner, "Sign in to see this" prompt.
- Confirm dialogs for destructive actions (delete, remove, block), with the thing named in the
  title.
