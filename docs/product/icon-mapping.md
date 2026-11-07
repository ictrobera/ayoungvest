---
title: Icon Mapping
status: Approved (D-218, 2026-10-26): D1 2 px stroke, D2 thumbs-up, D3 microscope (flask stays for Lab)
slice: PM0.4-S50 (D-203)
sources: entrepreneurial-ux-context.md §6; design-references.md §4; nav config (apps/web/src/app/nav/nav-items.ts); SRS v0.3 UI-04, ACC-A-01
library: lucide-react 1.59.0 (exact pin); every icon below was checked to exist in this version
---

# Icon Mapping

**Goal.** One icon library, one stroke style, and one meaning per icon, so people learn an icon once and it means the same thing everywhere.

## 1. Rules

1. **lucide only** (`lucide-react`, exact version pin). No other icon sets, no emoji as icons, no hand-made icons without approval. Illustrations are separate (S51).
2. **One stroke style:** lucide's default 2 px stroke at every size, never overridden per icon (decision D1). This is what the app uses today.
3. **Sizes** come from the design system (S45 sets the scale). Today: 16 px (`size-4`) inside buttons and text; larger only in navigation and empty states.
4. **Icons support words; they don't replace them.**
   - Next to text, an icon is decorative (`aria-hidden`).
   - Icon-only buttons are allowed only for universally known actions: search, close, menu, notifications, theme, more. They always have an accessible name taken from the approved label ("Close", "Theme").
5. **Colour:** icons inherit the text colour. Status icons always appear with text (UI-04), never colour alone.
6. **One meaning per icon:** a meaning listed here isn't reused for something else. If two features want the same icon, one changes.
7. **Honesty applies to icons too:** no icons that suggest money, returns or growth charts on projects (investment stays informational, D-212), no "verified" badges without a real process (PRJ-14), no AI sparkle before the AI Mentor ships (R3).

## 2. Icons already in use (approved with their features)

| Meaning | lucide icon | Where |
|---|---|---|
| Home | `house` | Navigation |
| Network | `users` | Navigation |
| Marketplace | `folder-kanban` | Navigation |
| Opportunities (discover) | `compass` | Navigation |
| Messages (R2) | `message-square` | Navigation |
| Notifications | `bell` | Top bar |
| Profile | `user-round` | Navigation |
| Settings | `settings` | More sheet |
| Mentors (R2) | `graduation-cap` | Navigation |
| Lab (R3) | `flask-conical` | Navigation |
| Challenges (R3) | `trophy` | Navigation |
| AI Mentor (R3) | `handshake` | Navigation |
| Sign in / Sign up | `log-in` / `user-plus` | Public header (hidden until P1.1) |
| Legal pages | `file-text` | Footer (hidden until legal review) |
| Post a project | `plus` | Side nav button, floating button |
| Search, close, menu, select | `search`, `x`, `menu`, `chevron-down/up/right`, `check` | Controls |
| Loading | `loader-2`, spinning; it must stop when the system asks for reduced motion (ErrorState does; the toast spinner doesn't yet, fix in S46) | Toasts, buttons |
| Status | `circle-check` (success), `info`, `triangle-alert` (warning), `octagon-x` (error) | Toasts, errors |
| Offline | `wifi-off` | Offline notice |
| Empty list | `inbox` | Empty states |
| Theme | `sun`, `moon` | Theme toggle |

## 3. Proposed meanings for R1 content

| Meaning | lucide icon | Used for | Requirement |
|---|---|---|---|
| Idea (project type and stage) | `lightbulb` | Project type "business idea"; stage "idea" | PRJ-02, PRJ-03 |
| Research | `microscope` | Project type "research"; research entries on profiles (decision D3) | PRJ-02, PRF-02 |
| Invention, prototype | `wrench` | Project types "invention", "prototype" | PRJ-02 |
| Open-source product | `code` | Project type "open-source product" | PRJ-02 |
| Startup | `rocket` | Project type "startup" | PRJ-02 |
| Social innovation | `sprout` | Project type "social innovation" | PRJ-02 |
| Progress update, milestone | `milestone` | Project progress log | PRJ-08 |
| Team, collaborators | `network` | Project team section; "skills needed" | PRJ-05, PRJ-11 |
| Connect | `user-round-plus` | "Connect" button (distinct from Sign up's `user-plus`) | NET-01 |
| Verified opportunity | `shield-check` | Opportunity verification status | OPP-01 |
| Not stated by source | `circle-help` | Missing opportunity fields | OPP-04 |
| Deadline | `calendar-clock` | Opportunity deadline, "days remaining" | OPP-01, OPP-06 |
| Location | `map-pin` | Profiles, projects, opportunities | PRF-01, PRJ-04 |
| External site | `external-link` | "View source", "Apply on their site" | OPP-01 |
| Save / saved | `bookmark` / `bookmark-check` | Saved opportunities | OPP-06 |
| Like | `thumbs-up` (decision D2) | Posts, updates | NET-07 |
| Comment | `message-circle` (distinct from Messages' `message-square`) | Posts, updates | NET-07 |
| Edit / delete | `pencil` / `trash-2` | Own content | NET-07, PRF-02 |
| Report | `flag` | Report action | TRS-01 |
| Block | `ban` | Block action | TRS-02 |
| Safety warning | `shield-alert` | Scam-safety notices (R2, TRS-07) | TRS-07 |
| Visibility | `globe` (everyone), `id-card` (members only), `lock` (private) | Profile and project visibility (`users` stays Network's) | PRF-06, PRJ-06 |
| Show / hide password | `eye` / `eye-off` | Password fields | ACC-01 |
| Attachments, links, images | `paperclip`, `link-2`, `image-plus` | Posts, projects | NET-05, PRJ-04 |
| Filters | `list-filter` | Search and hub filters | NET-09, PRJ-09, OPP-05 |
| Download my data / sign out | `download` / `log-out` | Settings, account menu | PRF-09, SEC-03 |

**Wider entrepreneurial-ux metaphors** (blueprint lines, circuit paths, seeds to trees, connected minds) belong to the illustrations (S51), not to icons.

## 4. Icons we avoid

| Avoid | Why |
|---|---|
| Money and growth icons on projects: `circle-dollar-sign`, `banknote`, `coins`, `trending-up`, `chart-line` | Suggest investment returns or valuations (PRJ-15, D-212) |
| `badge-check` on people or projects | Implies verification that doesn't exist yet (PRF-10 is R3; PRJ-14) |
| `sparkles` or other "AI magic" icons | No AI features before R3; then labelled as AI in text (AI-14) |
| `star` ratings, `flame` streaks | No ranking or activity-volume rewards (UI-08) |
| Emoji as icons | Inconsistent across devices; not one stroke style |

## 5. Decisions for the founder

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Stroke width | (a) lucide default 2 px everywhere (today); (b) 1.5 px for a lighter look | **(a):** stays legible at 16 px on low-end screens; no change to shipped icons |
| D2 | Like icon | (a) `thumbs-up`; (b) `heart` | **(a):** professional context (NET-14); "heart" reads as personal or romantic |
| D3 | Research icon | (a) `microscope` for research content, keeping `flask-conical` for the Lab nav item; (b) `flask-conical` for both | **(a):** one meaning per icon (rule 6) |
