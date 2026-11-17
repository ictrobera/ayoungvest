# Phase P1.8 — Posts, project updates, comments, likes, mentions, feed, profile activity: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.8 — Posts, project updates, comments, likes, mentions, feed, profile activity" (tasks T1–T10), with §1.4, §2.1–§2.4, §2.6, §2.7, §12, §13.3 (Q-12).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.7/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP1.8-Sxx`. **Sizing rule:** 300–500 production LOC per slice.
**Status:** planning only. No code has been written.

---

## 1. Phase P1.8 scope summary

**Objective (from the plan, refined by your decisions):** members publish posts (text ≤ 3,000, ≤ 4 images, links, a required category) to their connections and followers; project teams post dated progress updates; members comment (one reply level), like, and mention others within limits; each member's feed shows, newest first, posts from people they follow and updates from projects they follow or belong to; new members get rule-based picks; profiles get an Activity tab. Posts are members-only, edits are labelled and versioned for moderation, and owners can tidy their own spaces.

**Earlier decisions that already settle plan proposals:**
- **Likes require verification** — P1.5 shared `socialAction` rule (the plan proposed allowing unverified likes).
- **Like notifications are grouped while unread per target** — P1.4 (the plan proposed per target per day).
- **The feed uses follows only** — P1.5 (connecting creates mutual auto-follows), so "connections ∪ followed users" equals followed users.
- **Comments from a blocked teammate are collapsed** for the blocker — P1.7.
- **Mentions never notify across blocks** — P1.4/P1.5 rules.

**What P1.8 inherits:** `BlockQuery`, `FollowQuery`, `ConnectionQuery`, `socialAction`, `VerifyEmailPrompt`, `PersonRow` (P1.5); `ProjectVisibilityQuery`, project media processor, `ModerationHoldQuery` port, `ProjectSummaryCard` (P1.6); `ProjectMembershipQuery`, team policy, teammate display rule (P1.7); notification engine, `registerNotificationHandler`, `registerTargetResolver`, `retract`, `deleteForTarget` (P1.4); profiles, sectors/interests (P1.3); `AuditService`, `requireRole`, admin section registry (P1.2); rate-limit policies `post` (20/h), `comment` (60/h), `upload` (M0.2); `Cache` port (P1.3).

**Requirements in scope:**

| SRS ID | Text (Edited SRS) | P1.8 part |
|---|---|---|
| NET-05 | "When a member publishes a post (text up to 3,000 characters, up to 4 images, links), the system shall show it to their connections and followers in the feed." | Posts, media, links, audience |
| NET-06 | "The system shall build each member's feed from people, projects and organizations they connect with or follow, newest first in R1 …" | Feed (people and projects; organizations in R2) |
| NET-07 | "The system shall let members comment on and like posts and project updates, and edit or delete their own comments." | Comments (one reply level), likes |
| NET-14 | "… keep all content in the startup, innovation and professional context through posting guidelines, categories and moderation." | Required categories, guidelines link; moderation hooks for P1.11 |
| PRJ-08 | "When the owner posts a progress update, the system shall add it to the project's dated progress log and to followers' feeds." | Project updates (owner, admins and editors — your decision; SRS change-log note required) |
| PRF-05 | "… a profile activity tab with the user's posts, project updates and comments, newest first." | Activity |
| NOT-01 | Comments, likes, mentions | Handlers on the P1.4 engine |
| TRS-02 | Blocks stop visibility and mentions | Feed, comments, likers, mentions, direct links |
| ACC-03 | Unverified cannot post | `socialAction` on post, comment, like, update |
| PERF-01 / PERF-02 | Feed first content ≤ 3 s on slow 3G; API p95 ≤ 500 ms | Keyset feed, cached ID lists, lazy images, skeletons (load test in P1.14) |

**Your decisions for this phase (2026-10-17):**

- **Post audience:** feeds show posts to the author's connections and followers; any signed-in member with the link can open a post; visitors never see posts. Post IDs are UUIDs. Visitors opening a post link get the same sign-in prompt for existing and missing posts, then return to it after sign-in. Blocks hide in both directions, including direct links (same response as missing). Posts are `noindex` with only a generic AyoungVest preview. A per-post audience choice is a possible later feature.
- **Comments: one reply level.** Top-level comments oldest first; when a comment has more than 3 replies, newer ones collapse behind "View N replies". A deleted top-level comment keeps its replies and shows "Comment deleted". Replies notify the parent comment's author and anyone mentioned (respecting blocks and notification settings). Comment limit 2,000 characters (config); same limits, rate limits, reporting and moderation rules as posts.
- **Editing anytime with an "Edited" label** (posts, updates, comments). Previous versions kept 90 days (config), longer while under an open report or moderation case, deleted with the item; a reported version is frozen as moderation evidence; previous versions are visible only to moderators and admins, with access audited; edits don't re-notify followers or move the item up.
- **Empty feed: rule-based picks.** Up to 5 members and 5 visible projects sharing the member's sectors or interests, most recently active first; only active, verified members and projects the member can see; blocks and self excluded; with few matches, fill with recently active ones labelled "Active on AyoungVest"; up to 3 open opportunities matching the member's sectors (via a port filled by P1.10); links to People search, Projects and Opportunities; hidden once the member follows or connects with 5 or more people or projects (a "Find people and projects" link stays).
- **Featured projects (admin-pinned):** shown only in empty-feed picks, labelled "Featured by the AyoungVest team" with a linked criteria page (picks are based on project-page completeness and variety of sectors and stages; "not an endorsement, verification or investment recommendation"); never the words "verified", "recommended" or "top"; pin/unpin in the admin console (audited), max 10, public-summary projects only, reviewed and rotated (e.g. monthly); the owner is notified and can opt out.
- **Links: domain only.** Clickable cards showing the full domain and the URL; open in a new tab with `rel="noopener noreferrer nofollow ugc"`; only http/https (javascript: and data: stripped); a warning when a link's text and address differ; server-fetched previews left for later (with SSRF protection).
- **Likers list:** anyone who can see the post can open it; paginated and rate-limited; blocked users never appear and counts don't reveal blocks; the author sees the same list with Connect/Follow buttons.
- **Mentions:** any member visible to the author, capped at 10 per post or comment and 50 per user per day (config). Over the cap the post saves, extra mentions become plain text without notifications, and the author is told. Never notify someone in a block relationship with the author; edits don't re-notify people already mentioned. A setting to turn off mention notifications from non-connections arrives with R2 notification settings.
- **Opportunities in the empty feed:** P1.8 defines `OpportunityPicksQuery` (stub returns nothing); **P1.10 must add a task and test**: "Implement OpportunityPicksQuery: up to 3 open, verified listings matching the member's sectors, soonest deadline first, excluding expired ones", plus an E2E check that the empty feed shows them once the Hub has data.
- **Project updates: owner, admins and editors** post; each update shows "Posted by Liya, editor"; owner and admins can edit or remove any update; editors edit or delete only their own. **SRS change-log note required:** PRJ-08 now covers admins and editors, not only the owner (founder action).
- **Owners tidy their space:** post authors delete comments on their posts; project owners/admins remove other members' updates and comments on their updates. Removed items are hidden (not purged) for 30 days (config) for moderator review; removals are audited; the comment's author is notified that it was removed by the post author or project team (no reason required); the remover can report the item in the same step; removing a top-level comment keeps its replies ("Comment removed" placeholder).
- **Feed freshness: immediate.** A member's cached follow/membership lists are cleared on follow, unfollow, connect, connection removal, block, unblock and team changes (for both people where relevant); blocks are also checked at read time, so a stale cache never shows blocked content; a test asserts a new follow's posts appear on the next feed load.

**Phase dependants:** P1.9 (no post indexing in R1), P1.10 (`OpportunityPicksQuery`), P1.11 (reports, `moderation_status`, frozen snapshots, revision access UI, remover's report step), P1.12 (content deletion/export; 30-day purge of deleted/removed content), P2.2 (mention-notification settings), P2.4 (risk flags), P2.6 (sharing), P3.8 (ranking).

**Out of scope:** sharing (NET-08, R2), organizations in the feed (R2), ranking (P3.8), server-fetched link previews, per-post audience, search over posts.

---

## 2. Decomposition principles and LOC methodology

**Principles:** one cohesive feature per slice at 300–500 LOC; model and shared rules first; API split by content type (posts, project updates, comments + likes) and read side (feed, activity, picks, featured); web split by surface (composer + post card, comments + likes, feed/post page/empty state, progress log + activity). TDD: unit tests for policies, the mention parser (incl. Ethiopic names) and the feed merge (property test: strictly descending, no duplicates); integration tests per endpoint with `[SEC-01] authorization` (author, other member, team roles, blocked, visitor, unverified); E2E `feed.spec.ts`.

**LOC methodology** (unchanged). All numbers are **estimates**; measure actual LOC with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=test,e2e,fixtures <changed paths>`.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PP1.8-S01 | Content model, shared rules and mention utilities | P1.5–P1.7 | ~470 | Categories vocab, schemas, mention tokens, link sanitizer, migration `p1_8_content`, content policies, limits. |
| PP1.8-S02 | Posts API with media, links, mentions and revisions | S01 | ~450 | Post media upload/attach, create/get/edit/delete, mention caps, revisions + frozen snapshots, moderator revision access, cleanup and revision purge jobs. |
| PP1.8-S03 | Project updates API | S01 | ~300 | Create (owner/admin/editor), list, edit/remove rules, author role, media, `last_activity_at`, revisions. |
| PP1.8-S04 | Comments and likes API | S01–S03 | ~480 | Comments with one reply level, edit/delete/remove-by-owner, likes with counters, likers list, notification handlers. |
| PP1.8-S05 | Feed, activity, empty-feed picks and featured projects API | S02–S04 | ~440 | `FeedQuery` with immediate invalidation, activity (PRF-05), mention search, picks with `OpportunityPicksQuery` port, featured pins. |
| PP1.8-S06 | Composer and post card | S02 | ~470 | Composer (category, counter, images, links, mentions, guidelines), post card (mentions, link cards, media, edited, menu), edit dialog. |
| PP1.8-S07 | Comments and likes UI | S04, S06 | ~430 | Comment thread with replies, forms, edit/delete/remove (+ report step), placeholders, blocked collapse, like button, likers dialog. |
| PP1.8-S08 | Feed page, post page and empty state | S05–S07 | ~410 | Home feed (infinite scroll, skeletons), post page with visitor prompt, empty-feed picks, featured criteria page, admin featured section. |
| PP1.8-S09 | Project progress log and profile activity | S03, S05–S07 | ~300 | Progress log + update composer on the project page, update cards, profile Activity tab. |
| | **Total** | | **~3,750** | All nine in range. |

---

## 4. Detailed slice specifications

### PP1.8-S01 — Content model, shared rules and mention utilities

**1. Identity**
- **Feature:** the data and rules for all content: post categories, shared request/response schemas, shared mention-token utilities and a link sanitizer (used by web and API), the `p1_8_content` migration, view/edit/delete policies for posts, updates and comments (incl. owner tidy rights and team rules), and all limits as config.
- **Value:** NET-05/07/14, PRJ-08, PRF-05 rules in one place.

**2. Traceability**
- **SRS:** NET-05, NET-06, NET-07, NET-14, PRJ-08, PRF-05, TRS-02.
- **Plan tasks:** T1 (vocab, schemas, mention utilities incl. Ethiopic names), T2 (migration with indexes), T3 (policies). Files `packages/shared/src/vocab/postCategories.ts`, `src/schemas/content.ts`, `src/content/mentions.ts`, `modules/content/domain/{post.ts, comment.ts, like.ts, mention.ts, content.policy.ts}`.
- **Inherited acceptance:** "Unit: content policies, mention parser".

**3. Scope**
- **Included:**
  - `postCategories` (plan list: `progress`, `question`, `insight`, `event`, `resource`, `opportunity_tip`, `milestone`, `call_for_collaboration`; to confirm in PM0.4-S12) with labels.
  - **Limits/config:** post body ≤ 3,000; update body ≤ 3,000; comment ≤ 2,000 (`COMMENT_MAX_LENGTH`); links ≤ 5 per post; images ≤ 4 per post/update (≤ 10 MB each); mentions ≤ 10 per item (`MENTIONS_PER_ITEM`), ≤ 50 per user per day (`MENTIONS_PER_DAY`); revision retention 90 days (`CONTENT_REVISION_RETENTION_DAYS`); removed-content hold 30 days (`REMOVED_CONTENT_HOLD_DAYS`); feature pins ≤ 10.
  - **Mention utilities** (`packages/shared/src/content/mentions.ts`): `formatMention(name, id)` → `@[name](uuid)`; `parseMentions(text)` → tokens with offsets (names may contain Ethiopic and spaces; brackets escaped); `renderSegments(text, resolved)` → text/mention segments; `downgradeMentions(text, keepIds)` → turns non-kept tokens into plain `@name`.
  - **Link sanitizer** (`packages/shared/src/content/links.ts`): accepts only `http:`/`https:` URLs, normalizes, extracts the full hostname (punycode shown decoded with the ASCII form available for look-alike detection), and flags `displayTextDiffers(text, url)`.
  - **Migration `p1_8_content`:**
    - `posts`: `id` (UUIDv7), `authorId`, `body`, `category`, `moderationStatus` (default visible), `likeCount`, `commentCount`, `createdAt`, `editedAt?`, `deletedAt?`; index (`authorId`, `createdAt`), (`createdAt`, `id`).
    - `post_media`: `id`, `postId?`, `projectUpdateId?`, `uploaderId`, `storageKey`, `width`, `height`, `position`, `createdAt`.
    - `post_links`: `id`, `postId`, `url`, `position`.
    - `project_updates`: `id`, `projectId`, `authorId`, `body`, `moderationStatus`, `likeCount`, `commentCount`, `createdAt`, `editedAt?`, `deletedAt?`, `removedBy? { team }`, `removedAt?`; index (`projectId`, `createdAt`).
    - `comments`: `id`, `authorId`, `targetType { post, project_update }`, `targetId`, `parentId?` (one reply level), `body`, `moderationStatus`, `replyCount`, `createdAt`, `editedAt?`, `deletedAt?`, `removedBy? { post_author, project_team }`, `removedAt?`; indexes (`targetType`, `targetId`, `parentId`, `createdAt`), (`authorId`, `createdAt`), (`parentId`, `createdAt`).
    - `likes`: (`userId`, `targetType`, `targetId`) PK, `createdAt`; index (`targetType`, `targetId`, `createdAt`).
    - `mentions`: `id`, `sourceType { post, comment }`, `sourceId`, `mentionedUserId`, `authorId`, `createdAt`; indexes (`sourceType`, `sourceId`), (`authorId`, `createdAt`) for the daily cap.
    - `content_revisions`: `id`, `targetType { post, project_update, comment }`, `targetId`, `body`, `meta` (Json: links, media IDs), `frozenForCaseId?`, `createdAt`; index (`targetType`, `targetId`, `createdAt`), (`createdAt`).
    - `featured_projects`: `projectId` PK, `pinnedBy`, `pinnedAt`, `reviewAt`; `projects.featureOptOut` (default false).
  - **Policies** (`content.policy.ts`): `canViewPost(viewer, post, blocked)` — signed-in member, not blocked either way, not deleted, moderation visible (visitors never); `canViewUpdate(viewer, update, projection)` — project projection `full` (visitors never, even on public-summary projects — plan proposal kept), not blocked with the author; `canEditPost` (author); `canDeletePost` (author); `canPostUpdate` (owner/admin/editor via team policy); `canEditUpdate` (owner/admin any, editor own); `canRemoveUpdate` (owner/admin for others'); `canEditComment` (author); `canDeleteComment` (author); `canRemoveComment` (post author for comments on their post; project owner/admin for comments on their project's updates); comment visibility follows its target; `collapsedForViewer(comment, viewer)` when the viewer blocked the author and both are on the target project's team (P1.7 rule).
- **Excluded:** services and routes (S02–S05).
- **Behavior after:** schema applied; rules and utilities tested.
- **Edge cases:** mention token with a name containing `]` → escaped; a reply to a reply → stored with the top-level comment as parent (one level); link text "paypal.com" pointing to "paypa1.com" → flagged.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `packages/shared/src/vocab/postCategories.ts`, `locales/en/vocab.json`, `feed.json` | New/existing | Categories | T1 |
| `packages/shared/src/schemas/content.ts` | New | Contracts | T1 |
| `packages/shared/src/content/mentions.ts`, `links.ts` | New | Shared utilities | T1 + your decisions |
| `packages/shared/src/constants/limits.ts`, `apps/api/src/config/env.ts` | Existing | Limits and config | Your decisions |
| `apps/api/prisma/schema.prisma` + migration | Existing / new (generated) | Tables | T2 |
| `apps/api/src/modules/content/domain/{post.ts, comment.ts, like.ts, mention.ts, content.policy.ts}` | New | Rules | T3 |
| `apps/api/src/modules/content/index.ts`, `src/modules/index.ts` | New/existing | Module | Wiring |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Vocab + labels + `feed.json` base | New/modified | 30 |
| `schemas/content.ts` | New | 95 |
| `mentions.ts`, `links.ts` | New | 75 |
| `limits.ts`, `env.ts` | Modified | 20 |
| `schema.prisma` | Modified | 130 |
| Domain files | New | 110 |
| `index.ts`, `modules/index.ts` | New/modified | 10 |
| **Total** | | **~470** |

**6. Implementation steps:** mention and link utility tests (incl. Ethiopic `@[ሊያ ተስፋዬ](uuid)`, escaping, downgrade) → utilities → policy tests (matrix per role and block state) → policies → migration (no drift) → schema integration test.

**7. Testing plan:** unit — mention parse/format/render/downgrade incl. Ethiopic names; link sanitizer (javascript:/data: rejected, IDN shown, text/URL mismatch); policy matrix; one-level reply normalization. Integration — constraints and cascades.

**8. Acceptance criteria:** schema applied; utilities and policies pass their tests.

**9. Dependencies and integration:** prerequisites P1.5–P1.7; provides schemas, utilities, policies, tables; downstream all slices, P1.11, P1.12; first slice. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S01 notes (2026-11-12, the first half of this section, split by D-340):**
- **Built:** the 8 post categories (`vocab/content.ts`, in `VOCABS` and `isValidCode`, English labels as approved in D-340); `limits.content` (post and update 3,000, comment 2,000, 5 links of up to 2,048, 4 images of 10 MB, 10 featured projects); server settings `MENTIONS_PER_ITEM` (10), `MENTIONS_PER_DAY` (50), `CONTENT_REVISION_RETENTION_DAYS` (90), `REMOVED_CONTENT_HOLD_DAYS` (30) with `.env.example`; the mention helper (`content/mentions.ts`: `formatMention`, `parseMentions`, `renderSegments`, `downgradeMentions`, `mentionedIds`; names with Ethiopic letters and spaces, `]` and `` escaped); the link checker (`content/links.ts`: http(s) only, no credentials, a normal form, the host decoded from punycode with its ASCII form kept, `displayTextDiffers` for look-alike link text); the shared request rules (`createPostSchema`, `editPostSchema`, `projectUpdateSchema`, `commentSchema`, `editCommentSchema`) and answer types (`PostDto`, `ProjectUpdateDto`, `CommentDto`, `MentionsDowngradedDto`).
- **Note:** the shared package has no browser or Node type library, so `links.ts` declares the part of the standard `URL` class it uses (present at run time in both).
- **Tests:** shared `content/content.test.ts` (10): Ethiopic names, escaping, malformed tokens, rendering, downgrading; schemes, credentials, punycode, look-alike text; post and comment rules. `vocab.test.ts` covers the new kind and its labels. Shared 80, API unit 404, web 349 pass; lint without errors (7 earlier warnings), typecheck and depcruise clean.
- **No new public text** beyond the category labels approved in D-340.
- **Approved (D-342):** committed on the founder's "continue the next work".
- **Actual LOC:** about 245 production lines (estimate ~350): below 300, as the first half of a split slice.

**S02 notes (2026-11-12, the second half of this section, split by D-340):**
- **Built:** migration `0008_p1_8_content`: `posts`, `post_media` (images of posts and updates, unattached until published), `post_links`, `project_updates` (with `removed_by`/`removed_at` for team tidying), `comments` (one reply level through `parent_id`, `reply_count`), `likes` (one per person and item, primary key), `mentions` (by-author index for the daily cap), `content_revisions` (earlier versions, `frozen_for_case_id`), `featured_projects`, and `projects.feature_opt_out`; enums for targets, sources and `RemovedBy`. Deleting a post takes its links and images; a top comment its replies; a project its updates, their images and its pin; an account its posts, updates, comments, likes and the mentions of it. Earlier versions are kept on their own (moderation evidence; purged by the S03 job). The rules (`modules/content/domain/content.policy.ts`): posts, updates and comments are members-only and never shown across a block; updates only with the full project (A-7); authors edit and delete their own; owners and admins post, edit any and remove others' updates, editors post and edit their own; a post's author removes comments on it, owners and admins comments on the project's updates; one reply level; teammates who blocked each other see folded comments.
- **Layering:** the domain may not import another module, so the team ranks are repeated in the content rules (matching `projects/domain/project.policy.ts`), and the services pass the project view and permission in.
- **Mistake caught by the tests:** the first migration put `feature_opt_out` on `profiles` (a text match hit the Profile model first); the schema test found it; the field moved to `projects`, the SQL was regenerated and the local test database rebuilt with the founder's consent (D-343).
- **Tests:** unit `content.policy.test.ts` (12, a matrix by role and block state); integration `content.schema.test.ts` (6: defaults, one like per person, cascades for posts, comments, projects and accounts, revisions kept). API unit 416, integration 393 pass; typecheck, depcruise clean; lint without errors.
- **No public text.** **Approved (D-344).**
- **Actual LOC:** about 225 production lines (schema 160, rules 65; estimate ~400): the plan counted the migration SQL, which is generated.

---

### PP1.8-S02 — Posts API with media, links, mentions and revisions

> **Split (D-345, 2026-11-12):** built as S03 (upload, create, read, edit with kept versions, delete, links, mentions with caps, events) and S04 (moderator access to versions, freezing, cleanup jobs, mention notifications).

**1. Identity**
- **Feature:** verified members upload up to 4 images, then publish a post with a body, required category, up to 5 links and mentions (capped); members open posts by link; authors edit (with an "Edited" label and a stored previous version) and delete them. Visitors get one identical sign-in response for any post link; blocked pairs get the same response as a missing post. Previous versions are kept 90 days (longer under moderation), can be frozen as evidence when reported, and are readable only by moderators/admins with audited access. Unattached media and expired revisions are cleaned up by jobs.
- **Value:** NET-05, NET-14 (category), TRS-02, ACC-03, your edit/mention decisions.

**2. Traceability**
- **SRS:** NET-05, NET-14, TRS-02, ACC-03, SEC-04, SEC-05 (`post` limit).
- **Plan tasks:** T4 (post service, media attach verifying uploader and unattached, mention extraction, events). API rows `POST /posts/media`, `POST /posts`, `GET /posts/:id`, `PATCH /posts/:id`, `DELETE /posts/:id`. File `jobs/cleanup-unattached-media.ts`.
- **Inherited acceptance:** "[NET-05] a 3,001-char body → 422; 5 images → 422; another user's media id → 422"; "[TRS-02] … a mention of a blocked user is not linked and not notified".

**3. Scope**
- **Included:**
  - `POST /posts/media` (`socialAction`, `rateLimit('upload')`, `upload(images, 10 MB)`): P1.6 image processor (WebP ≤ 1600 px, metadata stripped), private bucket `posts/<uuid>.webp`, unattached → `{ mediaId, previewUrl }` (signed, uploader only).
  - `POST /posts` (`socialAction`, `rateLimit('post')`): validates body/category/links (sanitizer; invalid → 422)/`mediaIds` (≤ 4, each uploaded by the actor and unattached → else 422); **mentions:** parse tokens; keep users that exist, are active, visible to the author (`canViewProfile`) and not blocked either way; apply caps (first 10 per item; daily remaining from `mentions` by author in the last 24 h) — extra/invalid tokens downgraded to plain text; response includes `mentionsDowngraded: { overItemCap, overDailyCap, notAllowed }` counts so the author is told; one transaction: post, links, attach media, mentions, first revision; publishes `PostCreated` and `MentionCreated` per kept mention.
  - `GET /posts/:id` (optional auth): visitor → constant sign-in-required 404 (identical for missing posts, A-1); member → `PostDTO` if `canViewPost`, else the same 404 as missing; `X-Robots-Tag: noindex` always; signed media URLs (10 min) in the DTO.
  - `PATCH /posts/:id` (author): body/category/links/media changes; stores the previous version in `content_revisions`; sets `editedAt`; new mentions only (people newly mentioned) are notified, already mentioned are not (your decision); feed order unchanged (feed orders by `createdAt`).
  - `DELETE /posts/:id` (author): `deletedAt`; `PostDeleted` → P1.4 `deleteForTarget` (likes) and comments hidden with the post; purge after 30 days by P1.12's retention job (boundary).
  - **Snapshots for moderation:** `ContentSnapshots.freeze(targetType, targetId, caseId)` (exported; P1.11 calls it on report) → copies the current version into `content_revisions` with `frozenForCaseId`.
  - **Moderator revision access:** `GET /admin/content/:targetType/:targetId/revisions` (`requireRole('moderator','admin')`) → versions; each access recorded with `AuditService.record` (`content.revisions.view`).
  - **Jobs:** `content.cleanup-unattached-media` (daily: unattached post media older than 24 h → delete object + row); `content.purge-revisions` (daily, batched: revisions older than 90 days whose target has no open moderation case (`ModerationHoldQuery`) and that are not frozen for an open case).
  - Notification type use: `mention.created` (P1.4 registry); target resolver `post` (excerpt computed live for notifications, P1.4) registered here.
  - Error codes as needed (`MEDIA_NOT_OWNED`, `INVALID_LINK`).
- **Excluded:** comments/likes (S04); feed (S05); web (S06).
- **Behavior after:** posts work end to end through the API.
- **Edge cases:** mentioning yourself → plain text; a mentioned user who later blocks the author → mention rendered as plain text at read time (resolver checks blocks); post with only images and no text → allowed if body ≥ 1 char? (A-2: body required, min 1 char); deleting a post deletes its unattached? (media attached to it are deleted with the purge).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/content/application/post.service.ts` | New | Posts | T4 |
| `apps/api/src/modules/content/application/mention.service.ts` | New | Extraction, caps, downgrade | Your decision |
| `apps/api/src/modules/content/application/content-revisions.ts` | New | Revisions, snapshots, purge | Your decision |
| `apps/api/src/modules/content/infrastructure/prisma-post.repository.ts`, `prisma-revision.repository.ts` | New | Persistence | T4 |
| `apps/api/src/modules/content/http/posts.routes.ts`, `admin-revisions.routes.ts` | New | Routes | Plan + decisions |
| `apps/api/src/modules/content/notifications.ts` | New | Mention handler, `post` resolver | T9 |
| `apps/api/src/jobs/cleanup-unattached-media.ts`, `content-purge-revisions.ts`, `jobs/index.ts` | New/existing | Jobs | Plan + decision |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `post.service.ts` | New | 130 |
| `mention.service.ts` | New | 55 |
| `content-revisions.ts` | New | 50 |
| Repositories | New | 85 |
| Routes | New | 60 |
| `notifications.ts` | New | 30 |
| Jobs | New/modified | 40 |
| **Total** | | **~450** |

**6. Implementation steps:** integration tests (`content.posts.test.ts`) → repositories → mention service → post service → revisions/snapshots → routes → handlers → jobs.

**7. Testing plan**
- **Integration:** [NET-05] 3,001 chars → 422; 5 images → 422; another user's media id → 422 (plan); category missing → 422; `javascript:` link → 422; post visible to a member via link; visitor response identical for existing and missing posts; blocked either way → same as missing; [TRS-02] mention of a blocked user → plain text, no notification (plan); 11 mentions → 10 kept, 1 downgraded and reported in the response; 51st mention in 24 h → downgraded; edit → `editedAt`, previous version stored, only newly mentioned users notified; delete → likes notifications removed; freeze snapshot keeps the reported version after edits; revisions purged after 90 days unless held; moderator revision access audited; unattached media cleaned after 24 h.
- **`[SEC-01] authorization`:** visitor → 401 on writes; unverified → 403; non-author edit/delete → 404/403; non-moderator revision access → 403.

**8. Acceptance criteria:** posts are created with categories, images, safe links and capped mentions; visible only to members (identical responses for visitors and blocked pairs); edits are labelled and versioned with moderator-only, audited access.

**9. Dependencies and integration:** prerequisites S01, P1.6 (image processor, `ModerationHoldQuery`), P1.4, P1.2; provides posts API, `PostCreated/PostDeleted/MentionCreated`, `ContentSnapshots.freeze`, revision access API; downstream S04–S06, S08, P1.11, P1.12; parallel with S03. Unresolved: A-1, A-2.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S03 notes (2026-11-12, the core of this section, split by D-345):**
- **Built:** a new `content` module with the posts API. `POST /posts/media` (verified members, the upload rate limit, JPEG/PNG/WebP up to 10 MB, re-encoded by the project image processor to WebP within 1600 px, stored privately at `posts/<id>.webp`, unattached; answers `{mediaId, previewUrl}` with a 10-minute link). `POST /posts` (the post rate limit, 20 an hour): body, category, up to 5 checked links, up to 4 of the author's own unattached images (anything else 422 `mediaIds: INVALID`); mentions resolved (active members only, never yourself or across a block, the first `MENTIONS_PER_ITEM` per post, at most `MENTIONS_PER_DAY` over 24 hours; the rest become plain "@name"), the counts returned as `mentionsDowngraded`; the first version stored; events `PostCreated` and one `MentionCreated` per kept mention. `GET /posts/:id`: members only, never across a block; visitors, blocked people, deleted or moderated posts and unknown ids all get the same 404 `POST_NOT_FOUND`; always `noindex`. `PATCH /posts/:id` (author): changes, the new version stored (every version kept), `editedAt`, only newly mentioned people recorded and notified; `PostUpdated`. `DELETE /posts/:id` (author): `deletedAt`, `PostDeleted`. Answers: author name and photo, links with their host, images as 10-minute links, counts, `likedByMe`, `editedAt`.
- **Shared:** `POST_NOT_FOUND` with its message; `CreatePostData`; the projects module exports its image processor for reuse.
- **Tests:** `posts.test.ts` (7, mention caps set to 2 and 3): publishing with links and an image; refusals (3,001 characters, 5 images, unknown category, someone else's or a used image); members read, visitors, blocked people and unknown ids get one identical 404; mentions kept or turned into text for blocked people, yourself and unknown ids; per-post and daily caps; edits keep every version and add only new mentions; only the author deletes. Shared 80, API unit 416, integration 400, web 349 pass.
- **Size:** about 715 production lines, **over the 500 limit** (estimate ~470): the repository and the service are longer than estimated, and formatting spreads them over many lines. The founder chose to commit it as one (D-346). The message "We couldn’t find this post." awaits approval.

**S04 notes (2026-11-12, the rest of this section, split by D-345):**
- **Built:** `GET /admin/content/:targetType/:targetId/revisions` (moderators and admins; every kept version, oldest first; each read written to the audit log as `content.revisions.view` with the number of versions; unknown types or ids → 404). `RevisionService.freeze(tx, type, id, caseId)` marks the latest version as evidence (P1.11 calls it when something is reported). Since every version is stored (S03), the latest version is the current one. Daily jobs: `content.cleanup-unattached-media` (03:15 UTC: images never used by a post or an update, older than 24 hours, deleted from storage and then the database; an image used in the meantime stays) and `content.purge-revisions` (03:30 UTC: versions older than `CONTENT_REVISION_RETENTION_DAYS`, never the frozen ones; until P1.11 provides case status, frozen versions are never purged). Mention notifications: `MentionCreated` from a post → `mention.created` to the person mentioned (the engine drops it across a block); a `post` link resolver: `/posts/<id>` while the reader may see the post, else "no longer available". Mentions in comments come with the comments slice.
- **Note:** the web page `/posts/:id` comes in a later P1.8 slice; until then a mention notification's link would open "Page not found". All of P1.8 ships in one pull request, so this never reaches members.
- **Tests:** `content.versions.test.ts` (4): moderators read both versions in order and the read is audited, members get 403, bad types 404; a frozen version survives the 90-day purge while others go; unused images go after 24 hours with their files, used ones stay; the mention notification links to the post and loses the link after the post is deleted. API unit 416, integration 404 pass.
- **No public text.**
- **Approved (D-348).**
- **Actual LOC:** about 280 production lines (estimate ~280).

---

### PP1.8-S03 — Project updates API

> **Split (D-349, 2026-11-12):** built as S05 (post, log, edit, delete; images, mentions, role, versions) and S06 (owners' and admins' removal with audit and notification, report option disabled until P1.11, link resolver).

**1. Identity**
- **Feature:** owners, admins and editors post dated progress updates (body ≤ 3,000, ≤ 4 images, mentions) on a project; viewers with full access read the log newest first; owners/admins edit or remove any update, editors edit or delete their own; each update records the author's role; posting bumps the project's `lastActivityAt`; edits are versioned like posts.
- **Value:** PRJ-08 (with your expansion to admins and editors).

**2. Traceability**
- **SRS:** PRJ-08, PRJ-06 (visibility), NET-14.
- **Plan tasks:** T5. API rows `POST /projects/:id/updates`, `GET …/updates`, `PATCH`/`DELETE …/updates/:uid`.
- **Inherited acceptance:** "[PRJ-08] an update appears on the project log and in the feeds of project followers; a non-team member cannot post updates".

**3. Scope**
- **Included:** `POST /projects/:id/updates` (`socialAction`, `rateLimit('post')`, team owner/admin/editor; published or archived? — published only, archived read-only → 409); media via `POST /posts/media` (shared table, `projectUpdateId`); mentions via the S02 mention service; `authorRoleAtPosting` returned in the DTO (computed from `project_members` at read time, A-3); `projects.lastActivityAt` updated; `ProjectUpdatePosted` event; `GET /projects/:id/updates?cursor=` (projection `full` only; newest first); `PATCH` (owner/admin any; editor own) with revision; `DELETE` (author own) → deleted; owner/admin removing another member's update → `removedBy: team`, `removedAt`, audit (`content.update.remove`), author notified (`content.removed_by_owner`), hidden 30 days for moderators; `remover can report` — the route accepts `{ report?: { reason } }` and forwards to P1.11's report service when available (port stub, A-4); target resolver `project_update`.
- **Excluded:** feed delivery (S05); UI (S09).
- **Behavior after:** progress logs work through the API.
- **Edge cases:** editor demoted to member → can no longer edit their old updates (owner/admin still can); project deleted → updates hidden with it; draft project → updates not allowed (409).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/content/application/project-update.service.ts` | New | Updates | T5 |
| `apps/api/src/modules/content/infrastructure/prisma-project-update.repository.ts` | New | Persistence | T5 |
| `apps/api/src/modules/content/http/project-updates.routes.ts` | New | Routes | Plan API |
| `apps/api/src/modules/content/application/ports.ts` | New/existing | `ReportPort` stub, `ProjectMembershipQuery`, `ProjectVisibilityQuery` | Your decision |
| `apps/api/src/modules/content/notifications.ts` | Existing (S02) | `content.removed_by_owner`, resolver | Your decision |
| `packages/shared/src/notifications/types.ts` | Existing | New type | Notifications |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `project-update.service.ts` | New | 120 |
| `prisma-project-update.repository.ts` | New | 60 |
| `project-updates.routes.ts` | New | 50 |
| `ports.ts` | New | 25 |
| `notifications.ts`, `types.ts` | Modified | 30 |
| Schemas | Modified | 15 |
| **Total** | | **~300** |

**6. Implementation steps:** integration tests (`content.updates.test.ts`) → repository → service → routes → handler/resolver.

**7. Testing plan:** [PRJ-08] team editor posts → appears on the log; non-team → 403/404 (plan); owner/admin edit any, editor own only; removal by owner of an editor's update → hidden, audited, author notified; draft project → 409; viewer without full projection → 404; `lastActivityAt` bumped; revisions stored on edit; `[SEC-01]` block cases.

**8. Acceptance criteria:** owners, admins and editors post updates shown as a dated log with author and role; edit/remove rules hold; removals are audited and notified.

**9. Dependencies and integration:** prerequisites S01, P1.7 (membership), S02 (mention service, media); provides updates API and events; downstream S04, S05, S09. Unresolved: A-3, A-4.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S05 notes (2026-11-12, the core of this section, split by D-349):**
- **Built:** `POST /projects/:id/updates` (owners, admins and editors; the post rate limit; published projects only: archived → 409 `PROJECT_ARCHIVED`, draft → 409 `PROJECT_NOT_PUBLISHED`; a site member not on the team → 403; up to 4 of the author's own unused images; mentions with the same caps as posts; the first version stored; the project's last activity moved forward; `ProjectUpdatePosted`). `GET /projects/:id/updates?cursor=` (signed-in readers with the full project only, A-7; visitors 401, others the project's own 404 or 403 `PROJECT_PRIVATE`; newest first, 20 a page; updates from anyone the reader blocks or is blocked by left out). `PATCH …/updates/:updateId` (owners and admins any, editors their own while they are editors; every version kept with the editor's id; only new mentions recorded; `ProjectUpdateEdited`). `DELETE …/updates/:updateId` (the author, also after leaving the team; `ProjectUpdateDeleted`). Answers carry the project, the author's current role (`null` once they have left, A-3), images as 10-minute links, counts and `editedAt`.
- **Migration `0009_p1_8_update_mentions`:** mentions can come from an update (`MentionSource` gains `project_update`). A new migration instead of changing 0008, so the local test database didn't need rebuilding.
- **Bug found and fixed in S03:** editing only a post's text would have erased its links and images (the edit rules reused the create rules, whose lists default to empty). Edits now change only the fields sent (`editPostSchema`, new `editProjectUpdateSchema`); tests added for both (shared) and for posts (integration).
- **Shared:** `UPDATE_NOT_FOUND` with its message; posts and updates now build their answers from one shared base.
- **Tests:** `content.updates.test.ts` (6): owners and editors post, the log newest first with roles, last activity moved; non-team 403, archived and draft 409; visitors 401, invited-only 403, blocks hide updates; owners edit any, editors their own until demoted, every version kept; authors delete their own after leaving, role shown as gone, owners can't delete others' (S06). Shared 81, API unit 416, integration 411, web 349 pass.
- **Actual LOC:** about 625 lines added and 38 removed (≈590 net), **over the 500 limit** (estimate ~380): the service and repository came out longer than estimated again, plus the edit fix and the migration. The founder chose to commit it as one (D-350); "We couldn’t find this update." approved.

**S06 notes (2026-11-12, the rest of this section, split by D-349):**
- **Built:** `DELETE …/updates/:updateId` now also lets owners and admins remove someone else's update (editors can't): it is marked `removed_by = project_team` and leaves the log, stays for moderators until P1.12's purge, is written to the audit log as `content.update.remove` (a member action, with the project and author), and `ProjectUpdateRemoved` tells the author with the new notification type `content.removed_by_owner`, linking to the project. Mentions in updates now notify (`mention.created` with the update as target). A `project_update` link resolver opens `/projects/<id>` while the reader may still see the update. `ProjectUpdateService.get` reads one update for those links.
- **The "also report" option (A-4):** nothing in the API until P1.11 adds reports; the web form shows it disabled (UI slice).
- **Tests:** `content.removal.test.ts` (3): the owner removes an editor's update (gone from the log, audited, the author told with a link to the project); admins remove too, editors can't remove others', a second removal is "not found"; a mention in an update notifies with the project link, which goes once the update is deleted. The S05 check that owners couldn't yet remove others' updates was dropped. Shared 81, API unit 416, integration 414, web 349 pass.
- **Approved (D-351):** `content.removed_by_owner` "{{actor}} removed your update from {{target}}."
- **Actual LOC:** about 95 lines added and 20 removed (≈75 net), well below 300: S05 had already built most of the groundwork.

---

### PP1.8-S04 — Comments and likes API

> **Split (D-352, 2026-11-12):** built as S07 (comments: list, write, reply, edit, delete, owners' removal, blocks, notifications) and S08 (likes, likers list, like notifications).

**1. Identity**
- **Feature:** members comment on posts and project updates with one reply level (top-level oldest first; replies included with counts so newer ones can collapse), edit (labelled, versioned) and delete their comments, and post authors / project owners and admins remove comments in their space (hidden 30 days, audited, author notified, optional report). Members like and unlike posts and updates (idempotent, counters in the same transaction) and view block-aware, paginated likers lists. Notification handlers deliver comments, replies, likes (grouped by P1.4) and mentions.
- **Value:** NET-07, NOT-01, TRS-02.

**2. Traceability**
- **SRS:** NET-07, NOT-01, TRS-02, ACC-03, SEC-05 (`comment` limit).
- **Plan tasks:** T6 (comments, likes, counters in tx), T9 (notification handlers). API rows `GET /comments`, `POST /comments`, `PATCH`/`DELETE /comments/:id`, `PUT`/`DELETE /likes/:targetType/:targetId`.
- **Inherited acceptance:** "[NET-07] edit own comment OK, edit others' → 403; delete → 'deleted' placeholder; a like toggle is idempotent and counts are correct"; "[NOT-01] a comment notifies the author once; a self-comment produces no notification".

**3. Scope**
- **Included:**
  - `GET /comments?targetType=&targetId=&cursor=` (viewer of the target): top-level comments oldest first (keyset), each with `replyCount` and the first 3 replies oldest first; `GET /comments/:id/replies?cursor=` for the rest; deleted → placeholder `{ state: 'deleted' }`; removed → `{ state: 'removed_by_post_author' | 'removed_by_project_team' }`; replies of deleted/removed parents kept; comments by users in a block relationship with the viewer omitted, except the P1.7 teammate case → returned with `collapsedForViewer: true`; author display via the teammate display rule where applicable.
  - `POST /comments` (`socialAction`, `rateLimit('comment')`) `{ targetType, targetId, parentId?, body }`: target viewable; reply to a reply → normalized to the top-level parent; mentions via the S02 service (caps); counters (`commentCount`, `replyCount`) in the transaction; `CommentCreated` (+ `MentionCreated`).
  - `PATCH /comments/:id` (author; revision; "Edited"); `DELETE /comments/:id` (author → `deletedAt`, placeholder); `POST /comments/:id/remove` (post author or project owner/admin) `{ report?: { reason } }` → `removedBy`, `removedAt`, audit (`content.comment.remove`), `content.removed_by_owner` notification to the comment author, optional report via the port; hidden 30 days for moderators (purge in P1.12).
  - Likes: `PUT /likes/:targetType/:targetId` / `DELETE` (`socialAction`): idempotent; counters in transaction; `LikeCreated`/`LikeRemoved`.
  - Likers: `GET /likes/:targetType/:targetId/users?cursor=` (viewer of the target; rate limit `connectionsList`-style policy `likersList` 60/h, A-5): newest first, block-aware both directions; counts exclude users blocked by/blocking the **author** (cannot reveal blocks); each row with the viewer's connection/follow status.
  - **Notification handlers** (`content/notifications.ts`): `CommentCreated` top-level → post author or project owner + admins (excluding the commenter, blocked pairs); reply → parent comment author (+ target author if different? A-6: only the parent author and mentioned users, per your decision); `MentionCreated` → mentioned user (`mention.created`); `LikeCreated` → target author via P1.4 grouping; `LikeRemoved` → P1.4 `retract`; resolver `comment`.
- **Excluded:** UI (S07).
- **Behavior after:** discussions and likes work through the API with correct notifications.
- **Edge cases:** commenting on a deleted post → 404; like by the author on their own post → allowed, no notification (self-suppression); like on a target the viewer can't see → 404; two parallel likes by the same user → PK keeps one, counter correct.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/content/application/comment.service.ts`, `like.service.ts` | New | Comments, likes | T6 |
| `apps/api/src/modules/content/infrastructure/prisma-comment.repository.ts`, `prisma-like.repository.ts` | New | Persistence | T6 |
| `apps/api/src/modules/content/http/comments.routes.ts`, `likes.routes.ts` | New | Routes | Plan API |
| `apps/api/src/modules/content/notifications.ts` | Existing | Handlers, `comment` resolver | T9 |
| `apps/api/src/shared/http/rate-limit-policies.ts` | Existing | `likersList` | Your decision |
| `packages/shared/src/schemas/content.ts`, codes | Existing | Contracts | — |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `comment.service.ts` | New | 150 |
| `like.service.ts` | New | 55 |
| Repositories | New | 110 |
| Routes | New | 70 |
| `notifications.ts` | Modified | 55 |
| Rate policy, schemas, codes | Modified | 40 |
| **Total** | | **~480** |

**6. Implementation steps:** integration tests (`content.comments.test.ts`, `content.likes.test.ts`) → repositories → services → routes → handlers.

**7. Testing plan:** [NET-07] edit own OK, others' → 403; delete → placeholder; replies kept under deleted/removed parents; reply-to-reply normalized; like idempotent, counts correct under concurrency (plan); [NOT-01] comment notifies the author once, self-comment none (plan); reply notifies the parent author and mentions only; removal by post author → audited, comment author notified, hidden; blocked commenter omitted for the viewer, teammate case collapsed; likers list paginated, rate-limited, block-aware, counts unaffected by others' blocks; `[SEC-01]` unverified/visitor/blocked cases.

**8. Acceptance criteria:** comments (one reply level) and likes work with correct counters, placeholders, owner removal and notifications (NET-07, NOT-01), respecting blocks (TRS-02).

**9. Dependencies and integration:** prerequisites S01–S03, P1.4; provides comment/like API, events, handlers; downstream S05, S07; P1.11 (report port). Unresolved: A-5, A-6.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S07 notes (2026-11-12, the comments half of this section, split by D-352):**
- **Built:** `GET /comments?targetType=&targetId=&cursor=` (signed-in readers of the post or update: top comments oldest first, 20 a page, each with its reply count and first 3 replies) and `GET /comments/:id/replies`; `POST /comments` (the comment rate limit; on a post or an update the reader may see and not across a block with its author; a reply to a reply goes under the same top comment; mentions with the same caps; the first version stored; counters in the same transaction; `CommentCreated`); `PATCH /comments/:id` (the author; every version kept; only new mentions recorded); `DELETE /comments/:id` (the author; a placeholder with no text that keeps its replies; counters down); `POST /comments/:id/remove` (the post's author on their post; the project's owner or an admin on its updates; never their own; a placeholder, audited as `content.comment.remove`, `CommentRemoved`). Readers never see comments from someone in a block with them, except teammates on the project, whose comments come folded (`collapsed`). Notifications: a top comment tells the post's author, or the project's owner and admins for an update; a reply tells only the parent's author (A-6); mentions in comments notify with a link to the post or project; a removal tells the commenter with the new type `content.comment_removed`. A `comment` link resolver.
- **Shared:** `createCommentSchema`, `COMMENT_TARGETS`; `CommentDto` gains `state` and `replies`; `COMMENT_NOT_FOUND`.
- **Open question:** S05 hides updates by someone the reader blocks, for teammates too, so a teammate who blocked the update's author can't see it on their own project (or comment on it). Comments between blocked teammates are folded instead (P1.7). The founder chose to fold them for teammates too (D-353), built with S08.
- **Tests:** `content.comments.test.ts` (7): order, first replies, one reply level, counters, visitors 401; edits with versions, others' edits 404, deletion leaves a placeholder with its replies; nothing on a post the reader can't see; notifications to the post's author once, to the parent's author only for replies, none for yourself; mentions link to the post; the post's author removes (placeholder, audit, commenter told); on updates the owner and admins are told and may remove, blocked teammates folded. Shared 81, API unit 416, integration 421, web 349 pass.
- **Actual LOC:** about 705 lines added and 13 removed, **over the 500 limit** again (estimate ~480, already with the extra margin). The founder chose to commit it as one and aim API slices at about 300 by estimate from now on (D-353). Both texts approved (D-354).

**S08 notes (2026-11-12, the likes half of this section, split by D-352):**
- **Built:** `PUT` and `DELETE /likes/:targetType/:targetId` (verified members; posts, updates and comments the reader may see; both can be repeated: the primary key keeps one like per person, and the count moves only when a like was really added or removed, in the same transaction; `LikeCreated` / `LikeRemoved`). `GET /likes/:targetType/:targetId/users` (signed-in readers of the item; the new `likersList` rate limit, 60 an hour; newest first, 20 a page; nobody in a block with the reader; active members only). Notifications: a like tells the item's author (`like.created`, grouped by target while unread, P1.4; never for your own like); an unlike withdraws it. `CommentService.visible` checks a comment for likes.
- **Teammates (D-353):** a teammate in a block with an update's author now sees that update folded (`collapsed: true`) on their own project, can open and like it, and comment on it; others still never see it. Readers outside the team who block the owner get the project's own "not found".
- **Not added:** the plan's per-row connection and follow status in the likers list (each row has name and photo only); it can follow with the UI slice if needed.
- **Tests:** `content.likes.test.ts` (5): repeated and parallel likes keep the count right, `likedByMe`; comments liked; nothing the reader can't see (blocked post, unknown id or type); like notifications grouped, none for yourself, withdrawn by unlikes; the likers list newest first without blocked people, visitors 401; a teammate sees the folded update and can like it, the blocked outsider gets 404. The rate-limit policy test lists `likersList`. Shared 81, API unit 416, integration 426, web 349 pass.
- **No new public text.**
- **Approved (D-354).**
- **Actual LOC:** about 270 production lines (estimate ~320).

---

### PP1.8-S05 — Feed, activity, empty-feed picks and featured projects API

> **Split (D-355, 2026-11-12):** built as S09 (home feed and its cache), S10 (activity, mention suggestions), S11 (picks), S12 (featured projects).

**1. Identity**
- **Feature:** `GET /feed` returns, newest first, posts by people the member follows (incl. themselves) and updates from projects they follow or belong to, filtered by project visibility, blocks and moderation, built from two keyset queries merged in memory, with cached ID lists invalidated immediately on relationship changes. `GET /users/:id/activity` returns a member's posts, updates and comments filtered by the viewer's access. `GET /users/mention-search` suggests mentionable members. `GET /feed/picks` returns empty-feed suggestions (rule-based members and projects, fallback "Active on AyoungVest", featured projects, opportunities through a port, and a `hide` flag at ≥ 5 follows/connections). Admins pin and unpin featured projects (audited; owner notified; owner opt-out).
- **Value:** NET-06, PRF-05, PRJ-08 (followers' feeds), NET-05 (audience), PERF-02, your picks/featured decisions.

**2. Traceability**
- **SRS:** NET-05, NET-06, PRJ-08, PRF-05, TRS-02, PRJ-14 (featured compliance), PERF-02.
- **Plan tasks:** T7 (`PrismaFeedQuery`, cached IDs, keyset merge), T8 (activity), mention search route, T10 empty state (API part). API rows `GET /feed`, `GET /users/:id/activity`, `GET /users/mention-search`.
- **Inherited acceptance:** "[NET-05] … a post appears in the feed of a connection and a follower, but not of an unrelated member"; "[NET-06] ordering newest first across posts and updates; pagination stable while new posts arrive (keyset)"; "[PRF-05] the activity tab returns the user's items newest first and omits items from projects the viewer cannot see"; "[TRS-02] the blocked author's posts are absent from the feed"; unit "feed merge function (property test …)".

**3. Scope**
- **Included:**
  - **`FeedQuery.forUser(userId, cursor, limit)`:** loads followed user IDs (`FollowQuery`, user targets, incl. self) and project IDs (followed ∪ member, filtered with `ProjectVisibilityQuery.visibleProjectIds` → projection `full` only) from Redis (`feed:ids:<userId>`, 60 s TTL); queries posts (`authorId IN …`, not deleted, visible, `(createdAt, id) < cursor`, `limit+1`) and updates (`projectId IN …`, same rules); merges by (`createdAt` desc, `id` desc), cuts to `limit`, next cursor; removes items whose author is in `BlockQuery.blockedIdsFor(userId)` (read-time check, your decision); batched author/project lookups.
  - **Invalidation:** handlers on `Followed`/`Unfollowed`, `ConnectionAccepted`, connection removal, `UserBlocked`/`UserUnblocked`, team membership changes (P1.7 events), project visibility changes → delete `feed:ids:<userId>` for each affected user.
  - **`ActivityQuery.forUser(ownerId, viewer, cursor)`:** owner's posts (viewer must be a member and not blocked), updates authored by the owner on projects the viewer sees fully, comments by the owner whose target the viewer can see (deleted/removed excluded); merged newest first; profile must be viewable (P1.3 policy).
  - **Mention search** `GET /users/mention-search?q=`: connections first, then other visible members (prefix on display name), excluding blocked, max 8; rate-limited.
  - **Picks** `GET /feed/picks`: `hide: true` when the member follows/connects with ≥ 5 people or projects; otherwise members (active, verified, sharing a sector/interest code, not followed, not blocked, not self; by `lastActiveAt`), projects (published, `public_summary` or `members`, viewable, sharing sectors, not followed, not the member's own; by `lastActivityAt`), each up to 5, filled with "Active on AyoungVest" items when short (`fallback: true`); featured projects (pinned, not opted out, viewable; `featured: true`); `opportunities` from `OpportunityPicksQuery` port (stub returns `[]` until P1.10); cached per user 5 minutes.
  - **Featured admin** (`requireRole('admin')`): `GET /admin/featured-projects`, `PUT /admin/featured-projects/:projectId` (max 10; project must be published `public_summary` and not opted out; sets `reviewAt = now + 30 days`) and `DELETE …` — each audited (`project.featured.pin`/`unpin`); owner notified (`project.featured`); owner opt-out `PUT /projects/:id/feature-opt-out` (owner) → unpins if pinned.
  - `OpportunityPicksQuery` port + stub in `content/application/ports.ts`.
- **Excluded:** UI (S08, S09); ranking (P3.8).
- **Behavior after:** feeds, activity, mention search, picks and featured management work through the API.
- **Edge cases:** cursor pagination stays stable as new posts arrive (keyset); a project losing visibility for the member → updates disappear after invalidation; deleted posts vanish immediately; featured project changed to private → excluded at read.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/content/application/feed.query.ts` (port), `infrastructure/prisma-feed.query.ts` | New | Feed | T7 |
| `apps/api/src/modules/content/application/feed-merge.ts` | New | Pure merge | Property test |
| `apps/api/src/modules/content/application/feed-cache.handlers.ts` | New | Invalidation | Your decision |
| `apps/api/src/modules/content/application/activity.query.ts`, `infrastructure/prisma-activity.query.ts` | New | Activity | T8 |
| `apps/api/src/modules/content/application/picks.service.ts`, `featured.service.ts` | New | Picks, featured | Your decisions |
| `apps/api/src/modules/content/http/{feed.routes.ts, activity.routes.ts, admin-featured.routes.ts}` | New | Routes | Plan + decisions |
| `apps/api/src/modules/content/application/ports.ts` | Existing (S03) | `OpportunityPicksQuery` | Your decision |
| `packages/shared/src/notifications/types.ts` | Existing | `project.featured` | Your decision |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Feed query + merge | New | 120 |
| Cache handlers | New | 30 |
| Activity query | New | 70 |
| Picks + featured services | New | 110 |
| Routes | New | 70 |
| Ports, types, schemas | Modified | 40 |
| **Total** | | **~440** |

**6. Implementation steps:** property test for `mergeFeeds` → merge → integration tests (`content.feed.test.ts`, `content.activity.test.ts`, `content.picks.test.ts`) → feed query and cache → invalidation handlers → activity → mention search → picks → featured admin.

**7. Testing plan:** unit — merge is strictly descending with no duplicates (property test, plan); integration — [NET-05] connection and follower see the post, unrelated member doesn't (plan); [NET-06] mixed ordering and stable keyset pagination (plan); [PRJ-08] update in project followers' feeds (plan); [PRF-05] activity newest first, omits invisible projects (plan); [TRS-02] blocked author absent even with a stale cache; **a new follow's posts appear on the next feed load** (your decision); picks rules (sectors, verified/active, exclusions, fallback label, hide at 5); featured: max 10, audited, owner notified, opt-out unpins; opportunities empty with the stub. Performance smoke: feed p95 < 300 ms on seeded data in CI (full load test in P1.14).

**8. Acceptance criteria:** the feed shows the right items newest first with immediate freshness and blocks enforced at read; activity follows viewer access; picks and featured behave as decided and stay PRJ-14-compliant.

**9. Dependencies and integration:** prerequisites S02–S04, P1.5–P1.7, P1.2; provides `FeedQuery`, `ActivityQuery`, picks, featured API, `OpportunityPicksQuery` port; downstream S08, S09, P1.10 (implements the port), P3.8. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S09 notes (2026-11-12, the home feed, split by D-355):**
- **Built:** `GET /feed?cursor=` (signed-in members; 20 a page, newest first, never indexed): the member's own posts and those of people they follow, and updates from projects they follow or are on when they may see the full project. Built fresh on each request (no cache, D-356): followed people, followed and own projects (3 indexed queries), the visible projects filtered by the projects module, then two keyset queries (posts and updates, older than the cursor) merged in memory by a small pure function. Deleted, removed and moderated items are left out. Blocks are checked at read time: anything by someone in a block with the reader is dropped, except a teammate's update on the reader's own project, which comes folded (D-353); the cursor comes from the merged page, so dropping never shifts the pages. Answers are `{ kind: 'post', post }` or `{ kind: 'update', update }` with the same shapes as elsewhere (author, images as 10-minute links, counts, `likedByMe`).
- **Not built (D-356):** the plan's cached follow lists and their invalidation handlers.
- **Tests:** unit `feed-merge.test.ts` (2, one checks 50 random cases page by page against a plain sort); integration `content.feed.test.ts` (4): own and followed people's posts newest first, not strangers', deleted posts vanish, visitors 401; updates from followed and own projects only when fully visible (an invited-only project is left out even if followed); paging stays stable while a new post arrives; a blocked person's posts are gone and a blocked teammate's update is folded. Shared 81, API unit 418, integration 430, web 349 pass.
- **No public text.**
- **Approved (D-357).**
- **Actual LOC:** about 235 production lines (estimate ~350, target ~300).

**S10 notes (2026-11-12, activity and mention suggestions, split by D-355):**
- **Built:** `GET /users/:id/activity?cursor=` (signed-in members, on a profile they may open (P1.3 rules), never across a block, unknown ids 404; never indexed): the member's posts, the updates they wrote on projects the reader may fully see, and their live comments on posts and updates the reader may see, merged newest first, 20 a page; comments come with a link to what they are on (`/posts/<id>` or `/projects/<id>`). `GET /users/mention-search?q=` (signed-in members; the new `mentionSearch` limit, 300 an hour, as typing sends a request per pause): up to 8 active members whose name starts with the text (any case, Ethiopic too), connections first, never the reader or anyone in a block with them.
- **Approved (D-358),** including the `mentionSearch` limit of 300 an hour.
- **Tests:** `content.activity.test.ts` (3): posts, updates and comments newest first, an invited-only update left out, a comment dropped once its post's author blocks the reader, the owner sees everything; visitors 401, unknown ids and blocked pairs 404; suggestions with connections first, Ethiopic names, never yourself or blocked people, empty text nothing. The rate-limit test lists `mentionSearch`. Shared 81, API unit 418, integration 433, web 349 pass.
- **No public text.**
- **Actual LOC:** about 325 production lines (estimate ~280).

**S11 notes (2026-11-12, empty-feed picks, split by D-355):**
- **Built:** `GET /feed/picks` (signed-in members; never indexed): `hide: true` once the member follows 5 or more people or projects; otherwise up to 5 members and 5 projects. Members: active and verified, sharing a sector or interest code with the member (interests use the sector codes), most recently active first. Projects: published at Public summary or Members level, visible to the member, sharing a sector (main or extra), most recently active first. When there are too few, "Active on AyoungVest" ones fill the rest (`fallback: true`). Never the member, their own projects, anything they follow, or anyone in a block with them (including projects of an owner in a block). `opportunities` from an `OpportunityPicksQuery` port, empty until P1.10. Featured projects come in S12.
- **Change from the plan:** the plan cached picks per member for 5 minutes; they are built fresh each time instead (like the feed, D-356), so a pick disappears as soon as it is followed. Approved by the founder ("aa", then "aac"; D-359).
- **Tests:** `content.picks.test.ts` (2): matching member and project first, then fallback ones; never the member's own, followed, blocked people or their projects, or invited-only projects; hidden at 5 follows. Shared 81, API unit 418, integration 435, web 349 pass.
- **No public text** ("Active on AyoungVest" is the web's label, written with the UI slice).
- **Actual LOC:** about 200 production lines (estimate ~250).

**S12 notes (2026-11-13, featured projects, split by D-355):**
- **Re-estimate:** about 270 production lines, so one slice (target ~300, D-353).
- **Built:**
  - Admin routes (admins only): `GET /admin/featured-projects` lists the pins, newest first, with `eligible: false` once a project stops qualifying. `PUT /admin/featured-projects/:projectId` pins a project. `DELETE …` unpins it.
  - Pinning: only published, visible projects at Public summary level that haven't opted out (otherwise `409 NOT_FEATURABLE`). At most 10 (`409 FEATURED_FULL`, with the cap). `reviewAt` is set 30 days ahead. Pinning again renews `reviewAt` without notifying the owner again.
  - Audit: pins and unpins are recorded (`project.featured.pin` / `unpin`).
  - Notification: the owner gets the new type `project.featured` with no named actor ("The AyoungVest team").
  - Owner opt-out: `PUT /projects/:id/feature-opt-out` with `{ optOut }`, owner only. Other team members get 403; anyone else gets 404. Opting out unpins the project. Both directions are audited as member actions (`project.featured.opt_out` / `opt_in`).
  - Picks: a new `featured` list, newest pin first. It applies the same rules as the other picks (visible to the reader, not their own or followed, nobody in a block) and drops any project that no longer qualifies. Featured projects are not repeated among the other projects.
- **Changes from the plan:**
  - Featured projects come as their own `featured` list in the picks instead of a `featured: true` flag on projects, because the web shows them in their own labelled section.
  - Opt-out takes `{ optOut: true | false }`, so an owner can opt back in.
  - The 10-pin cap is checked under the project's lock. Two admins pinning different projects at the same moment could reach 11; this is accepted, and the admin list shows every pin.
- **Tests:**
  - `content.featured.test.ts` (3):
    - Pin: audited, owner notified once, first in the picks and not repeated; renewing; unpin, and unpinning twice gives 404.
    - Admins only; Members-level projects refused; unknown projects 404; cap of 10.
    - Owner opt-out (unpins, audited, blocks pinning) and opt-in; non-team members 404; a project made Members-level drops out of the picks and shows `eligible: false`.
  - `content.picks.test.ts` updated for `featured`.
  - Shared 81, API unit 418, integration 438 pass; lint has 0 errors; depcruise is clean.
- **Public text, approved (D-360):**
  - Notification `project.featured`: "The AyoungVest team featured {{target}} for new members."
  - Error `NOT_FEATURABLE`: "Only published projects shown at Public summary level, whose team hasn’t opted out, can be featured."
  - Error `FEATURED_FULL`: "You can feature up to {{cap}} projects. Unpin one first."
- **Actual LOC:** about 325 production lines (estimate ~270).

---

### PP1.8-S06 — Composer and post card

> **Split (D-363, 2026-11-13):** built as S13 (composer) and S14 (post card, edit and delete dialogs).

**1. Identity**
- **Feature:** the composer (category select, 3,000-character counter, up to 4 images with upload progress, up to 5 links, mention input with search and cap feedback, posting-guidelines link, "Verify your email to continue" prompt) and the post card used everywhere (author, time, category, body with mention links, domain-only link cards with mismatch warnings, image grid via signed URLs, "Edited" label, menu with Edit, Delete and Report placeholder), plus the edit dialog.
- **Value:** NET-05, NET-14, your link and mention decisions, UI-05.

**2. Traceability**
- **SRS:** NET-05, NET-14, UI-05, ACC-03, ACC-A-01.
- **Plan tasks:** T10 (composer: category, counter, images, links, guidelines link; cards). Files `features/feed/components/{Composer, PostCard, MediaGrid, LinkPreview, MentionInput}.tsx`.
- **Inherited acceptance:** E2E `feed.spec.ts` step "B posts".

**3. Scope**
- **Included:** `Composer` (React Hook Form + shared schema; category required; counter; images via `POST /posts/media` with previews and remove; links field with sanitizer feedback; `MentionInput` (typing `@` opens mention search; inserts tokens; shows "Mention limit reached" at 10); guidelines link to the Code of Conduct section; after submit shows a notice if mentions were downgraded ("2 mentions weren't linked because you reached today's limit"); `VerifyEmailPrompt`); `PostCard` (segments via `renderSegments`; mention links to profiles; `LinkCard` with full domain, URL, `rel="noopener noreferrer nofollow ugc"`, `target="_blank"`, mismatch warning; `MediaGrid` with lazy images and width/height; category chip; relative time; "Edited"; actions menu); `EditPostDialog`; `DeletePostDialog`; Report item disabled ("Coming soon", P1.11); strings `feed.json`.
- **Excluded:** comments/likes UI (S07); feed page (S08).
- **Behavior after:** members compose and see posts rendered safely.
- **Edge cases:** draft text kept on error and on accidental close (local state); image upload failure shows per-image error; Ethiopic text and mentions render; `en-XA` counters.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/feed/components/{Composer, MentionInput, PostCard, LinkCard, MediaGrid, EditPostDialog, DeletePostDialog}.tsx` | New | Composer and card | Plan file table + decisions |
| `apps/web/src/features/feed/api.ts`, `hooks.ts` | New | Calls | Wiring |
| `packages/shared/locales/en/feed.json` | Existing (S01) | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `Composer.tsx`, `MentionInput.tsx` | New | 190 |
| `PostCard.tsx`, `LinkCard.tsx`, `MediaGrid.tsx` | New | 150 |
| Edit/Delete dialogs | New | 50 |
| `api.ts`, `hooks.ts` | New | 45 |
| `feed.json` | Modified | 35 |
| **Total** | | **~470** |

**6. Implementation steps:** component tests (composer validation, mention insertion and cap, link warning, card rendering incl. Ethiopic mentions) → components → strings → gallery entries.

**7. Testing plan:** unit as above; E2E (with S08) posting with an image, a link and a mention; axe on the composer and cards.

**8. Acceptance criteria:** posts can be composed with category, images, safe links and capped mentions, and render safely with clear domains and edited labels.

**9. Dependencies and integration:** prerequisites S02, P1.5-S04 (`VerifyEmailPrompt`); provides composer and `PostCard`; downstream S07–S09. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S13 notes (2026-11-13, composer, split by D-363):**
- **Read first:** `docs/product/action-labels.md` §7 (approved "Post" and "Add image"), `voice-and-tone.md`, `empty-states.md` and `icon-mapping.md` (`image-plus`, `link-2`).
- **Built:**
  - `features/feed/components/Composer.tsx`:
    - A text box with a live "{{used}} of {{max}} characters" counter, which counts what is sent, mention tokens included.
    - A native category select with the 8 categories.
    - Up to 4 images (JPEG, PNG or WebP under 10 MB), uploaded at once with a progress bar; each can be removed, and each failure is explained.
    - Up to 5 links. Each shows the domain readers will see, and the encoded form too for look-alike (punycode) domains. Wrong addresses are explained next to the field.
    - A Code of Conduct link (`/legal/conduct`).
    - The verify-email prompt instead of "Post" for unverified members.
    - Everything typed is kept on any error. Leaving the page with unsent text asks first. After posting, a toast says "Post published", and any mentions the server didn't link are explained (per post, daily limit, not allowed).
  - `MentionInput.tsx`:
    - Typing "@" and a letter lists up to 8 members, connections first, 250 ms after typing stops. Arrows, Enter, Tab and Escape work; it is an ARIA combobox and listbox.
    - At 10 mentions it shows "Mention limit reached".
    - The box shows "@Name", and only when sending does each picked name become the `@[Name](id)` token (`mention-text.ts`). Editing a picked name makes it plain text again.
  - `api.ts`, `hooks.ts`, `keys.feed`, and the new `feed.json` strings (also loaded in the test helper).
  - A "Posts" section in the dev component gallery, until the home feed page (plan S08) shows the composer.
- **Tests:**
  - `mention-text.test.ts` (4): tokens including Ethiopic names, edited names, the "@…" search, inserting a pick.
  - `Composer.test.tsx` (4): required text and category with the typed text kept, posting and clearing; @mention suggestions and the token sent, plus the daily-limit notice; the punycode link note and the wrong-address error; the verify prompt for unverified members.
  - Web 357 pass, lint has 0 errors, `tsc` is clean, and the gallery E2E passes on mobile and desktop (9, including the accessibility scan and the en-XA overflow check).
- **Public text, approved (D-364):** the 28 strings in `packages/shared/locales/en/feed.json` ("Post" and "Add image" were already approved, D-216).
- **Actual LOC:** about 590 production lines (estimate ~260), over the 500 limit. The composer's form markup took far more lines than estimated. Committed as one by the founder's choice (D-364).

**S14 notes (2026-11-13, post card and dialogs, split by D-363):**
- **Re-estimate:** about 440 lines with markup counted in full (D-364), so one slice.
- **Built:**
  - `PostCard.tsx`:
    - The author's photo and name, linking to the profile.
    - The relative time, with the full date on hover, and "Edited" when changed.
    - The category badge.
    - The text, with each kept mention as a link to the profile (Ethiopic names too). Line breaks are kept.
    - Link cards and images, with a `children` slot for comments and likes (plan S07).
  - The author's menu ("Post options") has Edit and Delete.
  - `LinkCard.tsx`: the full domain, then the address. Opens in a new tab with `rel="noopener noreferrer nofollow ugc"`. A domain written with letters from another alphabet shows a warning with its encoded form.
  - `MediaGrid.tsx`: one wide image or two columns; width and height set, lazy loading, and alt text "Image {{number}} of {{total}}".
  - `EditPostDialog.tsx`: the text with mentions (turned back into "@Name") and the category. Links and images stay as they are. Counter, typed text kept on error.
  - `DeletePostDialog.tsx`: a confirmation that names the item ("Delete post").
  - `editPost`/`deletePost` calls and the `useChangePost` hook, which refreshes feed queries.
  - A sample card in the dev gallery.
- **Change from the plan:** no disabled "Report" item. The plan listed it as "Coming soon", but the no-dead-buttons rule (D-197, D-203; voice-and-tone §6) wins, as on profiles. Report arrives with P1.11.
- **Tests:**
  - `PostCard.test.tsx` (4): author, time, "Edited", category, mention links with an Ethiopic name, image alt and loading; link `rel`/`target` and the look-alike warning; editing keeps mention tokens and changes the category; deleting after the confirmation; no menu on someone else's post.
  - `mention-text.test.ts` gains `fromBody`.
  - Web 362 pass, lint has 0 errors, `tsc` is clean, and the gallery E2E passes (9, including the accessibility scan).
- **Public text, approved (D-365):** 11 new strings under `post` in `feed.json`. Reused: "Edit", "Delete", "Cancel", "Save changes".
- **Actual LOC:** about 410 production lines (estimate ~440).

**S15 notes (2026-11-13, comments, split by D-366):**
- **Built:**
  - `CommentThread.tsx`: top comments oldest first, 20 at a time with "Show more comments", a skeleton while loading, and the approved empty state ("No comments yet", D-216), then the comment box.
  - `CommentItem.tsx`:
    - The author, the time and "Edited", with the text's mentions linking to profiles.
    - Deleted and removed comments keep their place as a note (deleted / removed by the post's author / removed by the project team), so replies stay readable.
    - A comment from someone the reader blocked is folded behind "Show comment".
    - The author's menu has "Edit comment" (inline) and "Delete comment" (with a confirmation).
    - The post's author can remove others' comments, as can a project owner or admin on an update (`canModerate` from the parent; the server checks again). This comes with a confirmation; the author is told.
    - Top comments show their first 3 replies; "View N more replies" loads the rest.
    - "Reply" opens a reply box; replies sit under their top comment (one level).
  - `CommentForm.tsx`: new comment, reply or edit, with a 2,000-character counter and @mentions. Typed text is kept on error, the mention downgrade notes reuse the composer's text, and unverified members get the verify prompt.
  - `MentionText.tsx`: mention rendering moved out of `PostCard` so posts and comments share it.
  - Comment calls and hooks (`useComments`, `useReplies`, `useCommentActions`) and `keys.feed.comments`/`replies`.
- **No "Also report to moderators" checkbox** until P1.11 (D-366).
- **Tests:** `CommentThread.test.tsx` (5):
  - Empty state, then a comment sent.
  - First replies, "View 1 more reply" and a reply with `parentId`.
  - Placeholders and the folded comment.
  - The author edits (inline) and deletes.
  - The post's author removes another's comment; no menu for others.
- **Results:** web 367 pass. A first full run had one unrelated timing failure (the app-update prompt), which passed alone and on a full rerun. Lint has 0 errors and `tsc` is clean.
- **Not in the gallery:** the thread needs a real post to load. Its end-to-end and accessibility checks come with the feed and post pages (plan S08).
- **Public text, approved (D-367):** 22 new strings in `feed.json` (`comments.*`). "Comment", "Edit comment" and "Delete comment" (action-labels §7) and the empty state (D-216) were already approved.
- **Actual LOC:** about 590 lines added (about 560 net, since about 30 lines moved out of `PostCard`); estimate ~470; over the 500 limit. The comment item (menu, two confirmations, inline edit, replies) took about 240 lines. Committed as one by the founder's choice (D-367).

**S16 notes (2026-11-13, likes, split by D-366):**
- **Found and fixed:** the plan's likers list (A-5) gives each row "the viewer's connection/follow status", but the S08 API left it out. `GET /likes/:type/:id/users` rows now carry `following` and `connected` (`LikerDto`), read in two queries per page. This is the same shape as the followers list (P1.5).
- **Built:**
  - `LikeButton.tsx`:
    - Changes at once: the icon fills and the count moves. If saving fails (offline, for example), it goes back and shows the error message.
    - Accessible name "Like" or "Remove like" (approved, action-labels §7); unverified members get the verify prompt.
    - The count ("{{formatted}} like" / "likes", locale digits) opens the likers list.
  - `LikersDialog.tsx`: "People who liked this", newest first, 20 at a time with "Show more". Each person links to their profile, with Connect (the P1.5 connect dialog) and Follow when the reader hasn't yet, and no buttons on the reader's own row. Following refreshes the list.
  - The Like button sits under each post (`PostCard`) and each visible comment (`CommentItem`); updates get it with their card (plan S09).
- **Tests:**
  - API: `content.likes.test.ts` gains the `following`/`connected` flags test.
  - Web: `LikeButton.test.tsx` (3): like and remove like with the count; going back offline; the likers list with Connect and Follow only where they apply, and Follow sent.
  - Results: shared 81, API unit 418, integration 439, web 370 pass. Lint has 0 errors, depcruise is clean, and the gallery E2E passes (9, including the accessibility scan, now with the Like button).
- **Public text, approved (D-368):** 3 new strings in `feed.json`: "{{formatted}} like", "{{formatted}} likes", "People who liked this". "Like" and "Remove like" were already approved.
- **Actual LOC:** about 230 production lines (estimate ~180; the API addition wasn't in the estimate).

**S17 notes (2026-11-13, home feed and post page, split by D-369):**
- **Built:**
  - `/home` (`HomeFeedPage`): replaces "Coming soon".
    - The composer, then the feed newest first, 20 at a time. More load when the end of the list scrolls into view, or with "Show more".
    - Card skeletons first; error with retry (`QueryBoundary`); loaded again when the member returns to the tab.
    - An empty feed shows the approved empty state (D-216), without its "Find people" button until the picks (S18) give it somewhere to go.
  - `UpdateCard` (minimal; the progress log comes in plan S09):
    - A "Project update" badge with the project linked, then the author with their team role or "Former team member", the time and "Edited".
    - Text, images, Like and comments.
    - A teammate in a block with the author sees it folded behind "Show update" (D-353).
    - Removing others' comments on updates happens from the progress log, where the reader's role is known.
  - `ItemActions`: Like plus "Comment" or "{{formatted}} comments". It opens the comments on demand, so a feed page doesn't load 20 threads.
  - `/posts/:id` (`PostPage`): the post with its comments open, never indexed.
    - A visitor gets the same sign-in prompt whether the post exists or not; the post isn't even asked for. After signing in they come back.
    - A member gets "Page not found" for a post they can't see.
  - The post's time now links to its page, which is where notifications already point.
  - Routes `post` and `postPath`/`projectPath`; hooks `useFeed`/`usePost`.
- **Accessibility fix:** the E2E accessibility scan found a target under 24px. The slim link-style buttons (Reply, Show comment, View more replies, Show update) and the time link are now at least 24px.
- **Tests:**
  - `FeedPages.test.tsx` (6): feed with a post, an update and a folded update, plus "Show more"; empty state; comments on demand; the post page for a member; the visitor prompt with the return path and no post request; "Page not found" for a member.
  - E2E `feed.spec.ts` (the plan's test): A follows B, B posts, A sees it at /home and comments, B finds the notification and it opens the post with the comment. Passes on phone and desktop with the accessibility scan.
  - Other checks: web 376 pass, lint has 0 errors, and the specs that land on /home pass (routing, layouts, onboarding, shell, gallery; 53). The first combined E2E run had one text check time out under load; it passed on two reruns.
- **Public text, approved (D-370):** 10 new strings in `feed.json` (`comments.count`, `update.*`, `page.*`). The empty feed text was already approved.
- **Actual LOC:** about 370 production lines (estimate ~330).

**S18 notes (2026-11-13, picks and featured, split by D-369):**
- **Built:**
  - `EmptyFeedPicks` on /home, under the composer. It is hidden once the member follows 5 or more (`hide`) or when there's nothing to suggest. It shows:
    - "People you might follow", with Connect (the P1.5 dialog) and Follow.
    - "Featured by the AyoungVest team", with the link "How we choose featured projects".
    - "Projects you might follow", with Follow.
    - "Active on AyoungVest" under the fill-in picks.
    - Following one refreshes the picks and the feed.
  - `/about/featured` (`FeaturedCriteriaPage`, open to everyone): how featured projects are chosen, ending with the required statement that being featured is not an endorsement, verification or investment recommendation (PRJ-14).
  - Admin "Featured projects" (`/admin/featured`, admins only, in the section registry):
    - The pins, newest first, with "Pinned … · Review by …", and "Not shown: no longer qualifies" when a project stops qualifying.
    - Pin by pasting a project link or ID; unpin with one named button.
    - The server's reasons appear in words (approved D-360), and text without an ID is caught first.
- **Changes from the plan:**
  - No links to People, Projects or Opportunities search, and no "Find people and projects" link once the picks are hidden: those pages don't exist yet (no dead links).
  - The opportunities block waits for P1.10, which returns them.
  - The criteria text lives in `feed.json` (loaded with the feed) rather than `common.json`.
  - The owner's opt-out switch is S19 (D-371).
- **Tests:**
  - `PicksAndFeatured.test.tsx` (6): picks with the criteria link and a project followed; hidden at 5 follows; the criteria page for visitors with the not-an-endorsement statement; admin list, pin by link and unpin; the 10-pin message and the missing-ID check; members never reach the section.
  - `sections.test.ts` and `router.test.tsx` (the admin nav lists Featured projects) updated.
  - **Fixed an S17 test bug:** `feed.spec.ts` looked for "Following" when the admin already follows the member, but that button is named "Unfollow …". It passed only on a fresh account; now it accepts either state.
  - Web 382 pass, lint has 0 errors, and the E2E specs for /home, layouts, routing, onboarding, shell and the gallery pass (54, with the accessibility scan).
- **Public text, approved (D-372):** 11 strings in `feed.json` (`picks.*`, `about.featured.*`) and 14 in `admin.json` (`nav.featured`, `featured.*`). **Added to the counsel review list:** the criteria page (PRJ-14 wording).
- **Actual LOC:** about 360 production lines (estimate ~330).

**S19 notes (2026-11-13, owner opt-out switch, D-371):**
- **Built:**
  - The project data for editors now includes `featureOptOut` (record, repository, mapper, shared `ProjectDto`).
  - In the project editor, the owner sees "Keep out of featured picks" (`FeatureOptOutToggle`), with a short explanation and the link "How we choose featured projects".
  - Switching it on calls `PUT /projects/:id/feature-opt-out` (S12), which unpins at once and is audited. Switching it off lets the project be considered again. Admins, editors and members don't see the switch.
- **Tests:**
  - `FeatureOptOutToggle.test.tsx` (2): the owner turns it on and the choice is sent; others don't see it.
  - `content.featured.test.ts`: the owner's project data shows `featureOptOut` after opting out.
  - Results: lint has 0 errors, depcruise is clean, API unit 418 pass, web 384 pass, and the E2E specs for projects (17), join-project (11) and the feed pass.
  - **Fixed an older test weakness:** in `join-project.spec.ts`, the phone and desktop runs share the admin account. When both ownership offers arrived together, the inbox had two "Accept ownership" buttons. The test now accepts the offer for its own project.
  - **Local environment problem, not code:** the integration test that sends mail through Mailpit (`email.test.ts`, "delivers a message with HTML and text parts") fails on this machine; the other 438 integration tests pass. Mailpit answers inside its container, but Docker Desktop's port forwarding for 1025 hangs on the Windows side, and restarting or recreating the container didn't help. Restarting Docker Desktop should clear it. CI runs its own Mailpit.
- **Public text, approved (D-373):** 3 strings in `projects.json` (`featured.*`).
- **Actual LOC:** about 65 production lines (estimate ~90).

**S20 notes (2026-11-13 to 2026-11-16, progress log, split by D-374):**
- **Built:**
  - `ProgressLog` on the project page, for readers with the full project once it is published:
    - "Updates", newest first, 20 at a time, with "Show more".
    - The approved empty state (empty-states row 9; its line only for the team).
  - `UpdateComposer`: for owners, admins and editors of a published project.
    - Up to 3,000 characters with @mentions and up to 4 images; "Post update" (approved).
    - Mention notes as in the composer; typed text is kept on error.
  - `UpdateMenu` on each update card, following the team rules (the server checks again):
    - Edit: owners and admins any update, editors their own.
    - Delete: authors their own.
    - Remove: owners and admins, on someone else's update; the author is told.
    - In the feed the viewer's role is known only for their own updates (`authorRole`).
    - An archived log is read-only.
  - Owners and admins can also remove comments on updates from the log.
  - Shared pieces: `ImageAttachments` (moved out of the composer so updates reuse it; same behaviour) and `ConfirmDialog`.
  - Update calls and hooks (`useUpdates`, `useUpdateActions`).
- **Tests:**
  - `ProgressLog.test.tsx` (4): the team posts and the empty state shows; members read without the box and archived logs are read-only; an owner edits or removes another's update; in the feed an editor edits and deletes their own.
  - E2E `feed.spec.ts` (the plan's test): the owner posts an update on a published project, a follower sees it at /home, and the owner deletes it.
  - Results (2026-11-16, after Docker Desktop restarted and the Mailpit port worked again): lint has 0 errors, depcruise is clean, integration 439 pass (the mail test included), web 388 pass, and projects E2E 17 pass.
  - The new feed test passed once and once failed the accessibility scan (color contrast on phone, not reproduced in three debug runs). The likeliest cause is the "Update deleted" toast still fading in during the scan. The test now waits for that message, which also checks it, and then passed three runs in a row.
- **Public text, approved (D-375):** 15 new strings under `updates` in `projects.json`. Already approved: "Post update" and the empty state.
- **Actual LOC:** about 620 lines added (about 510 net; about 100 moved from the composer into `ImageAttachments`); estimate ~340. The menu with its edit dialog took about 155 lines. Committed as one by the founder's choice (D-375).

**S21 notes (2026-11-16, profile Activity tab, split by D-374):**
- **Built:** the profile Activity tab (`ActivityTab`) replaces "Coming soon".
  - The member's posts (post cards), project updates (update cards) and comments, newest first, 20 at a time, with "Show more". The server leaves out what the reader may not see.
  - A comment shows its text with "Commented on a post" or "Commented on a project update", linking to what it was on.
  - Empty, the owner and other readers see their approved messages (empty-states rows 3 and 4, D-216).
  - Visitors (public profiles) get a sign-in line instead; nothing is asked for.
- **Tests:**
  - `ActivityTab.test.tsx` (3): posts and comments with the comment's link; the two empty messages; visitors get the sign-in line and no request.
  - E2E `feed.spec.ts` adds the plan's step: A opens B's profile and sees B's new post under Activity.
  - `profile-view.spec.ts` expected "Coming soon" in the Activity tab; it now expects the owner's empty message.
  - Results: web 391 pass, lint has 0 errors, and the feed and profile-view E2E pass (7, with the accessibility scan).
- **Public text, approved (D-376):** 3 new strings in `profile.json` (`activity.*`). The empty messages were already approved.
- **Actual LOC:** about 130 production lines (estimate ~150).
- **P1.8 complete in code** with S21: 21 slices, stacked up to `slice/pp1.8-s21`.

---

### PP1.8-S07 — Comments and likes UI

> **Split (D-366, 2026-11-13):** built as S15 (comments) and S16 (likes). The "Also report to moderators" checkbox waits for P1.11.

**1. Identity**
- **Feature:** under posts and updates, a comment thread (top-level oldest first; replies shown up to 3 with "View N replies"; reply form; edit, delete, and — for the post author or project team — remove with an optional "also report" step; placeholders for deleted/removed; collapsed "Comment from a blocked member" with expand), a like button with count, and a likers dialog (paginated, with Connect/Follow buttons).
- **Value:** NET-07 in the UI; your comment, removal and likers decisions.

**2. Traceability**
- **SRS:** NET-07, TRS-02, UI-03, UI-05, ACC-A-01.
- **Plan tasks:** T10 (`LikeButton`, `CommentThread`, `CommentForm`). 
- **Inherited acceptance:** E2E `feed.spec.ts` step "A … comments".

**3. Scope**
- **Included:** `CommentThread` (infinite top-level, replies preview + "View N replies"), `CommentItem` (segments, edited, menu: Edit/Delete for own; Remove for post author/project team with `RemoveCommentDialog` including a "Also report to moderators" checkbox — disabled until P1.11 with a note; placeholders; collapsed blocked state), `CommentForm` (2,000 counter, mentions via `MentionInput`, reply mode), `LikeButton` (optimistic toggle, count), `LikersDialog` (`PersonRow` with Connect/Follow), strings.
- **Excluded:** reporting itself (P1.11).
- **Behavior after:** members discuss and like content with correct states.
- **Edge cases:** like toggled offline → revert with toast; editing keeps text on error; a removed comment's replies still shown.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/feed/components/{CommentThread, CommentItem, CommentForm, RemoveCommentDialog, LikeButton, LikersDialog}.tsx` | New | UI | Plan + decisions |
| `apps/web/src/features/feed/api.ts`, `hooks.ts` | Existing (S06) | Calls | Wiring |
| `packages/shared/locales/en/feed.json` | Existing | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Thread + item + form | New | 230 |
| Remove dialog | New | 35 |
| Like button + likers dialog | New | 75 |
| API/hooks | Modified | 50 |
| Strings | Modified | 40 |
| **Total** | | **~430** |

**6. Implementation steps:** component tests → components → strings → E2E steps.

**7. Testing plan:** unit — reply collapsing, placeholders, collapsed blocked comment, remove flow, optimistic like; E2E — comment, reply, edit, delete, post author removes a comment (author notified), likers list; axe passes.

**8. Acceptance criteria:** comments and likes behave as specified in the UI, including owner removal and blocked-teammate collapsing.

**9. Dependencies and integration:** prerequisites S04, S06; provides thread/like components; downstream S08, S09. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.8-S08 — Feed page, post page and empty state

> **Split (D-369, 2026-11-13):** built as S17 (home feed and post page) and S18 (empty-feed picks, featured criteria page, admin featured section).

**1. Identity**
- **Feature:** `/home` shows the composer and the feed (infinite scroll, skeletons, post and update cards with comments and likes, new-content refresh on focus) and, for new members, the empty-feed picks (members, projects, featured with its label and criteria link, opportunities when available, links to People, Projects and Opportunities; hidden at ≥ 5 follows with a "Find people and projects" link). `/posts/:id` shows a single post (visitor sign-in prompt identical for missing posts, return after sign-in; `noindex`). A criteria page explains featured picks. An admin "Featured projects" section manages pins.
- **Value:** NET-06 and PERF-01 in the UI; your empty-feed and featured decisions.

**2. Traceability**
- **SRS:** NET-06, NET-05, PERF-01, PRJ-14, UI-03.
- **Plan tasks:** T10 (feed with infinite scroll, empty feed state). Files `features/feed/pages/HomeFeedPage.tsx`, `hooks.ts (useInfiniteQuery)`.
- **Inherited acceptance:** E2E `feed.spec.ts`: "A follows B → B posts → A sees it and comments → B sees the notification".

**3. Scope**
- **Included:** `HomeFeedPage` (replaces "Coming soon" at `/home`; `useInfiniteQuery`; skeleton first paint; images lazy; `ProjectUpdateCard` placeholder from S09 or minimal card here); `EmptyFeedPicks` (sections, `featured` label "Featured by the AyoungVest team" + link to `/about/featured`; "Active on AyoungVest" labels; Follow/Connect buttons; opportunities block only if non-empty); `PostPage` (`/posts/:id`, `AdaptiveLayout`, `PostSignInPrompt` for visitors on any 404); `FeaturedCriteriaPage` (`/about/featured`, content from `common.json` keys, includes the "not an endorsement, verification or investment recommendation" sentence); admin section "Featured projects" (`features/admin/featured/FeaturedProjectsPage.tsx`: list, pin by project URL/ID, unpin, review date; registered in the P1.2 section registry, admin only); strings.
- **Excluded:** progress log and activity tab (S09).
- **Behavior after:** members see a working feed; new members see picks; admins manage featured projects.
- **Edge cases:** feed error → `ErrorState` with retry; offline → cached last page with offline notice (M0.3); picks hidden after the 5th follow on next load.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/feed/pages/HomeFeedPage.tsx`, `PostPage.tsx` | New | Pages | Plan + decision |
| `apps/web/src/features/feed/components/{EmptyFeedPicks, PostSignInPrompt}.tsx` | New | Empty state, prompt | Your decisions |
| `apps/web/src/features/about/pages/FeaturedCriteriaPage.tsx` | New | PRJ-14 documentation | Your decision |
| `apps/web/src/features/admin/featured/FeaturedProjectsPage.tsx`, `features/admin/sections.ts` | New/existing | Admin pins | Your decision |
| `apps/web/src/features/feed/api.ts`, `hooks.ts` | Existing | Feed, picks | Wiring |
| `apps/web/src/app/router.tsx` | Existing | Routes | Wiring |
| `packages/shared/locales/en/feed.json`, `common.json`, `admin.json` | Existing | Strings | C-7 |
| `apps/web/e2e/feed.spec.ts` | New (test, 0 LOC) | Plan E2E | Plan |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `HomeFeedPage.tsx`, `PostPage.tsx` | New | 115 |
| `EmptyFeedPicks.tsx`, `PostSignInPrompt.tsx` | New | 105 |
| `FeaturedCriteriaPage.tsx` | New | 25 |
| `FeaturedProjectsPage.tsx`, `sections.ts` | New/modified | 75 |
| API/hooks, router | Modified | 40 |
| Strings | Modified | 50 |
| **Total** | | **~410** |

**6. Implementation steps:** write `feed.spec.ts` (plan + picks + post page) → pages and components → admin section → strings → Lighthouse spot check on the preview (PERF-01 groundwork).

**7. Testing plan:** E2E — plan scenario (A follows B, B posts, A comments, B notified); new member sees picks and hides them after 5 follows; visitor on a post link → sign-in prompt → returned to the post; featured label and criteria page; admin pins a project (audited) and the owner is notified. Unit — picks rendering incl. empty opportunities. Axe on feed, post and admin pages.

**8. Acceptance criteria:** the feed works end to end; empty-feed picks and featured projects behave as decided; post links behave identically for missing and existing posts for visitors.

**9. Dependencies and integration:** prerequisites S05–S07; provides feed and post pages; downstream P1.10 (opportunities block fills), P2.6, P3.8. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

### PP1.8-S09 — Project progress log and profile activity

> **Split (D-374, 2026-11-13):** built as S20 (progress log) and S21 (Activity tab).

**1. Identity**
- **Feature:** the project page's Updates section shows the dated progress log (newest first, "Posted by Liya, editor", Edited label, comments and likes) with an update composer for owners, admins and editors, edit/delete for authors and remove for owners/admins (author notified, optional report). The profile Activity tab lists the member's posts, project updates and comments newest first, filtered by the viewer's access.
- **Value:** PRJ-08 and PRF-05 in the UI.

**2. Traceability**
- **SRS:** PRJ-08, PRF-05, NET-07, UI-03.
- **Plan tasks:** T10 (project progress log, profile activity tab). Files `features/projects/components/ProgressLog.tsx`, `features/profile/components/ActivityTab.tsx`.
- **Inherited acceptance:** plan tests "[PRJ-08] an update appears on the project log …" and "[PRF-05] …" (UI side).

**3. Scope**
- **Included:** `ProgressLog` (replaces the P1.6 "Updates" placeholder; infinite list; `UpdateComposer` reusing `Composer` without category; permissions from the team policy), `ProjectUpdateCard` (author + role, date, body, media, Edited, menu: Edit/Delete own, Remove for owner/admin with optional report, `CommentThread`, `LikeButton`); `ActivityTab` (replaces the P1.3 placeholder; mixed list of post cards, update cards, and comment snippets "commented on …" linking to the target); strings.
- **Excluded:** feed page (S08).
- **Behavior after:** projects show their progress logs and profiles show activity.
- **Edge cases:** archived project → log read-only; editor demoted → their old updates no longer editable by them; comment snippet on a post the viewer can't see → omitted by the API.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/projects/components/{ProgressLog, UpdateComposer, ProjectUpdateCard, RemoveUpdateDialog}.tsx` | New | Progress log | Plan file table |
| `apps/web/src/features/profile/components/ActivityTab.tsx` | New | PRF-05 | Plan file table |
| `apps/web/src/features/projects/pages/ProjectPage.tsx`, `features/profile/pages/ProfilePage.tsx` | Existing | Replace placeholders | Integration |
| `apps/web/src/features/feed/api.ts`, `hooks.ts` | Existing | Updates, activity | Wiring |
| `packages/shared/locales/en/projects.json`, `profile.json` | Existing | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Progress log components | New | 170 |
| `ActivityTab.tsx` | New | 70 |
| Page integrations | Modified | 10 |
| API/hooks | Modified | 25 |
| Strings | Modified | 25 |
| **Total** | | **~300** |

**6. Implementation steps:** component tests → components → page integration → E2E (editor posts an update; follower sees it in the feed; owner removes it; activity tab lists items).

**7. Testing plan:** E2E — team editor posts an update → shown with "Posted by …, editor" on the log and in a follower's feed; owner removes another member's update → author notified; activity tab shows posts, updates and comments newest first and hides items from projects the viewer can't see. Axe passes.

**8. Acceptance criteria:** progress logs and the Activity tab behave as specified (PRJ-08, PRF-05).

**9. Dependencies and integration:** prerequisites S03, S05–S07; P1.6/P1.3 pages; provides progress log and activity UI; downstream P2.6. Unresolved: none.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

---

## 5. Slice dependency graph

```
P1.5 + P1.6 + P1.7 (+ P1.2, P1.3, P1.4)
   └──▶ PP1.8-S01 (model, rules, utilities)
           ├──▶ PP1.8-S02 (posts API) ──┬──▶ PP1.8-S06 (composer + post card)
           ├──▶ PP1.8-S03 (updates API) │
           │        └─────────────┬─────┘
           └──────────────▶ PP1.8-S04 (comments + likes API) ──▶ PP1.8-S07 (comments + likes UI) ◀── S06
                                  └──▶ PP1.8-S05 (feed, activity, picks, featured API)
   S05 + S06 + S07 ──▶ PP1.8-S08 (feed page, post page, empty state, admin featured)
   S03 + S05 + S06 + S07 ──▶ PP1.8-S09 (progress log, activity tab)
```

- S01: P1.5–P1.7
- S02: S01
- S03: S01 (S02 mention service, media)
- S04: S01, S02, S03
- S05: S02, S03, S04
- S06: S02
- S07: S04, S06
- S08: S05, S06, S07
- S09: S03, S05, S06, S07

No cycles.

---

## 6. Parallelizable slices and required execution order

**Recommended order:** S01 → S02 → S03 → S04 → S05 → S06 → S07 → S08 → S09.

| Window | Slices in parallel | Condition |
|---|---|---|
| After S02 | S03, S06 | — |
| After S04 | S05, S07 (needs S06) | — |
| After S05 + S07 | S08, S09 | — |

**Critical path:** S01 → S02 → S03 → S04 → S05 → S08.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Part | Slice(s) |
|---|---|---|
| NET-05 | Post with text ≤ 3,000, ≤ 4 images, links | S01, S02, S06 |
| NET-05 | Shown to connections and followers | S05 (feed), S08 |
| NET-06 | Feed from followed people and projects, newest first | S05, S08 (organizations R2) |
| NET-07 | Comment and like posts and updates; edit/delete own comments | S04, S07 |
| NET-14 | Categories, guidelines link, moderation hooks | S01, S02, S06; P1.11 |
| PRJ-08 | Dated progress log and followers' feeds | S03, S05, S09 (owner/admin/editor per your decision) |
| PRF-05 | Activity tab | S05, S09 |
| NOT-01 | Comment, like, mention notifications | S02, S04 |
| TRS-02 | Blocks in feeds, comments, likers, mentions, direct links | S01, S02, S04, S05 |
| ACC-03 | Unverified cannot post, comment, like, update | S02–S04 (`socialAction`), S06 |
| PRJ-14 | Featured picks compliant | S05, S08 |
| PERF-01/02 | Feed speed | S05 (keyset, cache), S08 (skeleton, lazy images); load test P1.14 |

| Plan task | Slice(s) |
|---|---|
| T1 vocab, schemas, mention utilities | S01 |
| T2 migration | S01 (+ replies, revisions, removal fields, featured) |
| T3 policies | S01 |
| T4 post service, media attach, mentions | S02 |
| T5 project update service | S03 |
| T6 comments and likes with counters | S04 |
| T7 feed query | S05 |
| T8 activity | S05 |
| T9 notification handlers | S02, S04 |
| T10 web | S06–S09 |

| Plan test / DoD | Verified in |
|---|---|
| Unit: policies, mention parser, feed merge property | S01, S05 |
| [NET-05] limits, foreign media, audience | S02, S05 |
| [NET-06] ordering, keyset stability | S05 |
| [NET-07] comment edit/delete, like idempotence | S04 |
| [PRJ-08] log + followers' feeds; non-team cannot post | S03, S05 |
| [PRF-05] activity rules | S05 |
| [TRS-02] blocked author; blocked mention | S02, S05 |
| [NOT-01] comment notifies once; no self | S04 |
| E2E feed.spec | S08 |
| DoD: feed < 300 ms p95 on seeded data | S05 smoke; P1.14 load test |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Mention tokens and link sanitizer (`packages/shared/src/content`) | S01 | Web and API; P2.3 messaging, P3.x |
| Content policies (view/edit/delete/remove/collapse) | S01 | All slices; P1.11 |
| Events `PostCreated`, `PostDeleted`, `ProjectUpdatePosted`, `CommentCreated`, `LikeCreated`/`LikeRemoved`, `MentionCreated` | S02–S04 | P1.4 handlers, P1.13 metrics |
| `ContentSnapshots.freeze(targetType, id, caseId)` | S02 | P1.11 (on report) |
| Moderator revision access (audited) | S02 | P1.11 UI |
| `ReportPort` stub (remover's optional report) | S03 | P1.11 implements |
| `FeedQuery`, cache invalidation on relationship events | S05 | P3.8 ranking |
| `ActivityQuery` | S05 | P1.12 export |
| `OpportunityPicksQuery` port (stub) | S05 | **P1.10 must implement** (task + test + E2E, your decision) |
| Featured pins API, criteria page, owner opt-out | S05, S08 | P1.13 settings may list them |
| `PostCard`, `Composer`, `CommentThread`, `LikeButton` | S06, S07 | P2.6 sharing, P1.11 report UI |

**Boundary with P1.10:** add to the P1.10 decomposition: "Implement `OpportunityPicksQuery`: up to 3 open, verified listings matching the member's sectors, soonest deadline first, excluding expired ones", a test for it, and an E2E check that the empty feed shows them once the Hub has data.
**Boundary with P1.11:** report buttons become active (posts, updates, comments, and the remover's "also report" step); moderation sets `moderationStatus`; `ModerationHoldQuery` extends revision retention; moderators read revisions through the audited API.
**Boundary with P1.12:** the retention job hard-deletes deleted/removed posts, updates and comments after 30 days (unless held), with their revisions and media; account deletion removes a user's content.
**Boundary with P2.2:** adds the "mentions from non-connections" notification setting.

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? |
|---|---|---|
| S01 | ~470 | Yes |
| S02 | ~450 | Yes |
| S03 | ~300 | Yes |
| S04 | ~480 | Yes |
| S05 | ~440 | Yes |
| S06 | ~470 | Yes |
| S07 | ~430 | Yes |
| S08 | ~410 | Yes |
| S09 | ~300 | Yes |
| **Total** | **~3,750** | All in range; no exceptions |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: target phase P1.8; same conventions; 300–500 LOC sizing.
- D-b: posts members-only (feed to audience, URL to members), UUIDs, identical visitor prompt, blocks on direct links, `noindex`, generic previews; per-post audience later.
- D-c: one reply level with collapsing, deleted parents keep replies, reply notifications, 2,000-character comments (config), same rules as posts.
- D-d: edit anytime with "Edited" label; versions kept 90 days (longer under moderation), frozen on report, moderator/admin-only with audited access; no re-notify or re-order.
- D-e: rule-based empty-feed picks with exclusions, fallback label, opportunities via P1.10, links, admin featured picks, hide at 5.
- D-f: featured picks only in the empty feed with a criteria page and compliant wording, owner notified and opt-out, rotation, audited pins.
- D-g: domain-only link cards with safety rules; server previews later.
- D-h: likers list for anyone who can see the post, paginated, rate-limited, block-aware.
- D-i: mentions for any visible member with caps (10/item, 50/day), downgrade with author notice, no cross-block notifications, no re-notify on edit, R2 setting.
- D-j: `OpportunityPicksQuery` port now; P1.10 task, test and E2E required.
- D-k: updates by owner/admin/editor with author role shown; owner/admin edit or remove any, editors own only.
- D-l: owners tidy their space (post authors, project owners/admins) with 30-day hidden hold, audit, author notification, optional report, replies kept.
- D-m: immediate feed freshness via cache invalidation; blocks also checked at read; test for next-load appearance.

**Founder action (from D-k):** update the SRS change log: **PRJ-08 now covers owners, admins and editors, not only the owner.** (The SRS file is not edited by this plan.)

**Assumptions (please confirm or correct):**
- **A-1:** visitors on any post link get the same constant 404 "sign in to view" response; the web shows the sign-in prompt and returns to the post after sign-in.
- **A-2:** a post needs at least 1 character of text (images alone are not enough), matching NET-05 "text up to 3,000".
- **A-3:** the role shown on an update ("Posted by Liya, editor") is the author's current role on the team at read time; if they left the team it shows "former team member".
- **A-4:** the remover's optional "also report" step sends a report through a `ReportPort` stub until P1.11 implements it; until then the checkbox is shown disabled with a note.
- **A-5:** likers lists use a new rate-limit policy `likersList` (60 requests per hour per user), like the P1.5 list policy.
- **A-6:** replies notify only the parent comment's author and mentioned users (not the post author again), per your reply-notification rule; top-level comments notify the post author (or project owners/admins for updates).
- **A-7:** project updates are visible only to viewers with full project access; visitors never see updates even on public-summary projects (plan proposal).
- **A-8:** the purge of deleted and owner-removed content after 30 days is done by P1.12's retention job (plan §5.2 row), with the moderation hold respected; P1.8 only purges expired revisions and unattached media.

**Answers (D-339, 2026-11-11):** sizing as P1.6 and P1.7: each slice is re-estimated when it starts and split if over 500 lines. A-1 to A-8 confirmed as written.

**Split and categories (D-340, 2026-11-11):** the plan's S01 is built as **S01** (categories, limits, contracts, mention and link helpers) and **S02** (migration and rules); the plan's S02–S09 become S03–S10. Post categories: the plan's 8 (Progress update, Question, Insight, Event, Resource, Opportunity tip, Milestone, Call for collaboration).

**Risks:**
- **R-1:** fan-out-on-read with large follow lists (`IN` queries) may slow down for heavy users; mitigated by keyset pagination, cached ID lists and indexes; verified in P1.14 load tests (10k users, 200k posts).
- **R-2:** many invalidation sources for feed caches; a missed one only delays freshness by ≤ 60 s (blocks are enforced at read regardless).
- **R-3:** featured picks could be perceived as endorsement; mitigated by placement, wording, criteria page and owner opt-out (PRJ-14).
- **R-4:** mention caps may confuse authors; mitigated by an explicit post-submit notice.

**Gaps:** **G-1** sharing (NET-08, P2.6); **G-2** organizations in the feed (R2); **G-3** reports and moderation UI (P1.11); **G-4** mention-notification settings (P2.2); **G-5** opportunities in the empty feed until P1.10.

**Unresolved questions:** none block S01–S09. A-1 to A-8 are open for your confirmation.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase P1.8 requirement mapped | Yes: NET-05, NET-06, NET-07, NET-14, PRJ-08, PRF-05, NOT-01, TRS-02, ACC-03 (§7) |
| Every plan task T1–T10 mapped | Yes (§7) |
| Every plan test and DoD item verified | Yes (§7) |
| Your decisions D-b to D-m reflected | Yes, across S01–S09 |
| Cross-phase actions recorded | Yes: P1.10 task/test/E2E (§8), SRS change-log note (§10) |
| One cohesive feature per slice; 300–500 LOC | Yes (§9) |
| Clear scope boundaries | Yes |
| LOC excludes tests, fixtures, generated SQL | Yes |
| Valid dependency order | Yes (§5) |
| No reliance on unimplemented functionality | Yes; `OpportunityPicksQuery` and `ReportPort` stubs explicit |
| Observable acceptance criteria | Yes |
| No scope leakage | Yes; sharing, ranking, organizations, server previews and reporting excluded |
