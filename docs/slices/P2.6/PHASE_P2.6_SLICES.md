# Phase P2.6 — Profile highlights, sharing, project version history: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §6 "P2.6 — Profile highlights, sharing, project version history" (tasks T1–T6).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.5/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP2.6-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P2.6 scope summary

**Objective (from the plan, refined by your decisions):** users pin up to 5 highlights (projects, posts, publications, media) to the top of their profile; members share a post or project to their feed with a comment; project teams see the version history of their project page, with word-level differences and owner/admin redaction.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| PRF-04 | "Let a user pin up to 5 highlights (projects, posts, publications, media) to the top of their profile." | S01, S02, S05 |
| NET-08 | "Let members share a post or project to their own feed with a comment." | S03, S06 |
| PRJ-13 | "Keep a version history of project page edits with timestamps, visible to the team." | S04, S07 (data recorded since P1.6) |
| TRS-01 | Reports on shares and media | S02, S03 |
| TRS-07 | Detector on share comments and media captions | S02, S03 |
| PRIV-02 | Export/erase of highlights, media, shares | S01–S03 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.6 | `project_revisions` recorded since R1 with the checkpoint rule; history UI in P2.6, team-only | S04, S07 |
| P1.7 | Per-member "hide me on this project" flag; team roles | S01 |
| P1.8 | Posts, mention caps, link sanitizer, `ContentSnapshots`, moderator revision access, feed | S03 |
| P1.11 | Report adapters; evidence rules for redacted content | S02, S03, S04 |
| P1.12 | Export/erase adapters (coverage test) | S01, S02, S03 |
| P2.1 | `highlights`, `sharing`, `project_versions` flags | all |
| P2.2 | Notification rows and channels | S03 |
| P2.4 | ClamAV scanner, scam detector, risk flags on shares (from the original), upload pause | S02, S03 |

**Your decisions for this phase (2026-10-19):**

- **Version history storage:** **reuse P1.6 `project_revisions`** — no new table. P2.6 adds the read API and UI: list paginated newest first (20 per page) with a section filter; detail with **word-level differences for long text fields** and field-level differences for the rest; visible only to the team with the same access checks as editing; viewing is **not** audited; edits by deleted users show "Former member"; P1.6 coalescing and purge rules unchanged; no restore (SRS).
- **Who sees history:** all current team members (any role); former members don't; outsiders get 404; moderators keep their audited P1.8/P1.11 revision access. **Redaction:** the owner and project admins can redact a field in a past revision (shown as "Content removed by owner"); permanent, audited with a reason, keeps editor, time and section; doesn't change the current project. Moderators see redacted content only if it's tied to an open case and was reported before redaction (P1.11 evidence rules — the case snapshot keeps it).
- **Media highlights:** `profile_media` accepts JPEG/PNG/WebP (re-encoded, EXIF stripped) and PDF (P1.6 validator, download only), ≤ 10 MB, ClamAV-scanned before showing (P2.4), caption ≤ 200 characters run through the scam detector; visibility follows the profile; max 5 media items; deleted with the account; not counted toward the attachment quota. **PDFs download only for signed-in members**, even on public profiles (visitors see the caption and "Sign in to view"). Page-1 preview image for PDFs only if cheap to generate, otherwise a file icon. Media can be reported (P1.11) and is in the data export.
- **Highlight targets:** own posts (not shares of others' posts), own publications, own media, and projects where the user is a current team member who hasn't hidden themselves on that project (P1.7). Viewers see a highlight only if they can see the target (checked at render). Leaving a project, hiding yourself on it, or deleting a post/publication/media removes the highlight automatically; moderator-hidden targets and **soft-deleted projects** are hidden but kept (restoring the project within 30 days brings the highlight back in its old position; it's removed only when the project is purged). A project highlight shows the user's team role (e.g. "Co-founder"); archived projects stay with an "Archived" label. Invisible items are skipped without a gap. Pins are in the data export. **Limit 5** (PRF-04) everywhere: strip, picker ("5 of 5 used") and API (6th → 409 `HIGHLIGHT_LIMIT`).
- **Highlights display:** a "Highlights" strip at the top of the profile (horizontal snap-scrolling cards on mobile, grid on desktop); the owner adds via a picker (tabs Projects, Posts, Publications, Media), reorders by drag or up/down buttons (keyboard accessible; screen readers hear "Moved to position 2 of 5"), and removes; reordering saves on drop with a version check, and reloads if another device changed the order; card images load lazily at small size; an empty strip is hidden from others; the owner sees an "Add highlights" prompt.
- **Sharing:** sharing a share shares the original (no chains). The share's audience can't be wider than the target's; **visibility is checked when the share is displayed**, so narrowing the original's audience automatically affects shares. **Team-only or private projects can't be shared** (403, button hidden); invisible targets → 404. Blocked pairs can't see each other's shares. The sharer's comment follows post rules (scam detector, mention caps, length limit). **Rate limit 30 shares per 24 h.** Share counts shown on the original. Deleting the original shows "Content unavailable". Shares are reportable like posts. Risk flags shown from the original. Backlog: authors turning off sharing of their public posts.
- **Share notifications:** `share.created` to the post author, or for projects to the owner and project admins (excluding the sharer and blocked pairs), grouped per target, in-app by default (P2.2 row "Shares", email off); each recipient can **mute share notifications per project**; P2.2 settings respected. Other team members see the share count but aren't notified.

**Out of scope:** project restore (SRS); snapshots of whole pages; share chains; authors disabling sharing (backlog); sharing opportunities or profiles.

**Phase dependants:** P2.8 (organizations may get highlights/shares later), P3.8 (feed ranking treats shares), P3.x (Lab version history is separate, AI-07).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Highlights API → profile media → sharing API with notifications → history API with redaction → three web slices. TDD with integration tests per endpoint (`[SEC-01]`: owner, team member, other member, visitor, moderator), render-time visibility tests, diff unit tests, E2E per feature.

**LOC methodology:** unchanged — production TS/TSX, `schema.prisma`, translation JSON count; tests, fixtures, generated SQL and docs excluded. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP2.6-S01 | Highlights data model and API | P1.3, P1.6–P1.8, P2.1 | ~440 | Migration (highlights, profile_media, share columns, mute table, order version); highlight policy; CRUD + ordered save with version check; viewer projection; auto-removal handlers; export/erase. |
| PP2.6-S02 | Profile media | S01, P2.4 | ~430 | Upload (images, PDF), ClamAV scan, caption detector, members-only PDF download, optional preview, report target, max 5, export/erase. |
| PP2.6-S03 | Sharing API and share notifications | P1.8, P2.2, P2.4 | ~480 | `sharedPostId`/`sharedProjectId` on posts, original-only rule, 403/404 rules, render-time visibility, comment rules, rate limit, counts, report adapter, `share.created` with per-project mute. |
| PP2.6-S04 | Project version history API and redaction | P1.6, P1.7, P1.11 | ~380 | List (paginated, section filter), detail with word diff, redaction (owner/admin, audited, permanent), access checks, "Former member". |
| PP2.6-S05 | Web highlights and media | S01, S02 | ~480 | `HighlightsStrip`, `HighlightPicker`, accessible reorder with version-check reload, media upload/manage, members-only PDF view. |
| PP2.6-S06 | Web sharing | S03 | ~380 | `ShareDialog`, `SharedContentCard`, share buttons, counts, per-project share-notification mute. |
| PP2.6-S07 | Web project history | S04 | ~360 | `ProjectHistoryPage` with filter, pagination, side-by-side word diff, redaction dialog. |

---

## 4. Shared definitions

**Data model (`p2_6_highlights_share_versions`):**
- `highlights`: `id`, `profile_id`, `target_type` `{ project, post, publication, media }`, `target_id`, `position`, `created_at`; UNIQUE (`profile_id`, `target_type`, `target_id`); `profiles.highlights_version` int (order version check).
- `profile_media`: `id`, `profile_id`, `kind` `{ image, pdf }`, `storage_key`, `thumb_key?`, `preview_key?` (PDF page 1, optional), `caption` (≤ 200), `risk_flags` Json, `scan_status` (P2.4 values), `scan_signature_version?`, `size_bytes`, `moderation_status`, `created_at`, `deleted_at?`.
- `posts.shared_post_id?` (FK set null), `posts.shared_project_id?` (FK set null); CHECK at most one; index on each.
- `share_notification_mutes`: (`user_id`, `project_id`) PK, `created_at`.
- `project_revisions` (P1.6): adds `redactions` Json default `[]` (`[{ field, by, at, reasonCode }]`); redacted values replaced by `null` in `changedFields`.

**Error codes:** `409 HIGHLIGHT_LIMIT`, `409 HIGHLIGHT_ORDER_CONFLICT`, `422 HIGHLIGHT_TARGET_NOT_ALLOWED`, `409 MEDIA_LIMIT`, `403 PROJECT_NOT_SHAREABLE`, `404` (invisible target), `429 RATE_LIMITED` (shares), `403 SIGN_IN_REQUIRED` (PDF download by visitors), `422 REDACTION_INVALID`.

**Audit actions:** `project.revision.redacted` (project, revision, field, reason).

---

## 5. Detailed slice specifications

### PP2.6-S01 — Highlights data model and API

**1. Identity**
- **Feature:** users add up to 5 highlights from eligible targets, reorder them with a version check and remove them; profile responses include highlights filtered per viewer, with team role and archived labels; highlights disappear automatically when the target is deleted or the user leaves the project.
- **Value:** PRF-04; plan T1, T2.

**2. Traceability:** SRS PRF-04, PRF-06 (visibility); plan T1 (migration), T2 (service + policy); endpoints `GET/POST/DELETE/PUT order /me/highlights`.

**3. Scope**
- **Included:**
  - §4 migration (all P2.6 tables/columns) + P1.12 classification.
  - `domain/highlight.policy.ts`: `canPin(user, target)` — post: author is user and `shared_post_id`/`shared_project_id` null; publication: own; media: own, `scan_status = clean`, not deleted; project: current member, not hidden (P1.7 flag), project not deleted.
  - `application/highlight.service.ts`: `list(userId)`; `add(userId, { targetType, targetId })` (limit 5 → 409; duplicate → 409; not allowed → 422); `remove`; `reorder(userId, { ids, version })` (version mismatch → 409 `HIGHLIGHT_ORDER_CONFLICT`; increments version).
  - Routes (`requireFlag('highlights')`; auth + CSRF): `GET /me/highlights`, `POST /me/highlights`, `DELETE /me/highlights/:id`, `PUT /me/highlights/order`.
  - **Viewer projection:** profile API (P1.3) includes `highlights[]` resolved in batch: each target checked with its visibility policy for the viewer (projects via `ProjectVisibilityQuery`, posts via post visibility + blocks, publications/media via profile visibility); invisible or moderator-hidden → skipped (no gap); project items include the user's role label and `archived`.
  - **Auto-removal handlers:** `PostDeleted`, `ProjectPurged` (permanent purge only), `ProjectMemberRemoved/Left`, `ProjectMemberHidden`, `PublicationDeleted`, `ProfileMediaDeleted` → delete matching highlights and bump version. Soft-deleted projects are skipped at render (like moderator-hidden targets) and reappear in their old position if restored.
  - Privacy: export `highlights.json` (type, target id, position); erase cascades with the profile.
  - Authz matrix entries.
- **Excluded:** media upload (S02); UI (S05).
- **Edge cases:** a project unhidden later → highlight was removed and must be re-added (A-2, confirmed); archived project kept with label; soft-deleted then restored project → highlight back in its old position (A-1, corrected).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration + classification | Modified/new | 80 |
| `highlight.policy.ts` | New | 60 |
| `highlight.service.ts` + repository | New | 120 |
| `highlights.routes.ts` + Zod | New | 60 |
| Profile projection (batch resolution) | Modified | 70 |
| Auto-removal handlers, export | New | 50 |
| **Total** | | **~440** |

**6. Steps:** policy tests → service tests → service/repository → routes → projection tests → projection → handlers → export.

**7. Testing plan:** `[PRF-04]` 6th highlight → 409; reorder with stale version → 409; another user's post → 422; a share → 422; a private project highlight not shown to outsiders; hidden-on-project → can't pin; leaving the project removes the highlight; archived label; role label; moderator-hidden target skipped; export includes pins; `[SEC-01]`.

**8. Acceptance criteria:** highlights obey the limit, eligibility and per-viewer visibility, and clean up automatically.

**9. Dependencies:** P1.3, P1.6, P1.7, P1.8, P1.12, P2.1. **Unresolved:** A-1, A-2.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.6-S02 — Profile media

**1. Identity**
- **Feature:** users upload up to 5 images or PDFs with captions for use as highlights; files are processed, malware-scanned and shown only when clean; captions are scanned for scam signals; PDFs download only for signed-in members; media is reportable, exportable and deleted with the account.
- **Value:** PRF-04 media; your media decisions.

**2. Traceability:** SRS PRF-04, SEC-04, TRS-01, TRS-07, PRIV-02; plan design ([PROPOSED] `profile_media`).

**3. Scope**
- **Included:**
  - `POST /me/media` (multipart; auth + verified + CSRF; `requireFlag('highlights')`; `UploadPauseQuery` from P2.4; `upload` rate limit): ≤ 10 MB; images via `processAttachment`-style pipeline (re-encode WebP ≤ 2048 px, first frame, no metadata, thumbnail); PDFs via the P1.6 validator; `caption` ≤ 200 with `scamSignals.detect` → `risk_flags`; max 5 non-deleted items → 409 `MEDIA_LIMIT`; store in the private bucket; `scan_status = pending`; enqueue the P2.4 scan job (generalized to `scanTarget: 'attachment' | 'profile_media'`).
  - Optional PDF preview (A-3, confirmed): rendered in the background worker only (never during the upload request), sandboxed (separate child process, no network, 5-second timeout), page 1 only, saved as a re-encoded WebP; on any failure the UI shows a file icon.
  - `PATCH /me/media/:id` (caption), `DELETE /me/media/:id` (removes highlights via S01 handler, deletes objects).
  - `GET /profiles/:id/media/:mediaId/url`: images → signed inline URL per profile visibility; **PDF → requires a signed-in member** (visitor → 403 `SIGN_IN_REQUIRED`), signed 10-minute URL with `Content-Disposition: attachment` and `nosniff`.
  - Report target `profile_media` (P1.11 adapter: snapshot = caption + thumbnail reference; `ContentModerationPort` hide/remove).
  - Privacy: export includes own media files + captions (P1.12 ZIP); erase deletes rows and objects (held ones per P1.12).
- **Excluded:** UI (S05).
- **Edge cases:** infected file → deleted, user notified, P2.4 signal/pause rules apply; caption flagged → warning shown with the media (P2.4 component).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `profile-media.service.ts` + repository | New | 130 |
| Routes (upload, patch, delete, url) | New | 80 |
| Scan job generalization | Modified | 40 |
| Optional PDF preview worker step | New | 60 |
| Report adapter | New | 60 |
| Privacy adapter | New | 60 |
| **Total** | | **~430** |

**6. Steps:** upload tests → service → scan integration (EICAR) → URL rules → preview (behind capability check) → report adapter → privacy.

**7. Testing plan:** 6th media → 409; 11 MB → 413; DOCX → 415 (images and PDF only); EICAR → deleted; pending not shown; caption flagged; visitor gets 403 for PDF but sees caption; member downloads PDF with attachment headers; report creates a case; export includes files; erasure removes objects.

**8. Acceptance criteria:** media is safe, scanned, visibility-correct and reportable as decided.

**9. Dependencies:** S01, P2.4 (scanner, detector, pause), P1.6 (validator), P1.11, P1.12. **Unresolved:** A-3.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.6-S03 — Sharing API and share notifications

**1. Identity**
- **Feature:** members share a visible post or a shareable project to their feed with an optional comment; shares always point to the original, are re-checked for visibility at display time, are rate limited and reportable, and notify the original author or project owner and admins (grouped, mutable per project).
- **Value:** NET-08; plan T3, T6 (shares reportable).

**2. Traceability:** SRS NET-08, TRS-01, TRS-07, NOT-02; plan T3, T6; endpoint `POST /posts` with `sharedPostId` or `sharedProjectId`.

**3. Scope**
- **Included:**
  - `POST /posts` (P1.8; `requireFlag('sharing')` when a share field is present): `sharedPostId` → resolve to the original if the target is itself a share; viewer must see it (else 404); `sharedProjectId` → viewer must see it (404); only published projects (incl. archived) with visibility `public_summary` or `members` are shareable; `invited`, `private` (team-only) and drafts → 403 `PROJECT_NOT_SHAREABLE` (A-4, confirmed); `body` optional ≤ 3,000 with P1.8 mention caps, link sanitizer and the P2.4 detector; rate limit policy `share` 30/24 h; the share's own audience = sharer's normal post audience but rendering is capped by the target (below).
  - **Render-time visibility** in the feed and post views: the shared card is resolved for each viewer — target invisible (narrowed audience, private, deleted, moderator-hidden, blocked pair) → "Content unavailable"; members-only target viewed by a visitor → "Sign in to view"; shares by a blocked user hidden entirely (P1.5).
  - Risk flags rendered from the original (and the sharer's comment flags).
  - Share counts: `share_count` computed (cached per target, invalidated on share create/delete) exposed on post and project DTOs.
  - Report: shares are posts → existing P1.8/P1.11 post adapter; snapshot includes the comment and a reference to the original.
  - **Notifications:** registry type `share.created` (row "Shares" under Content, email off, non-urgent, grouped per target); handler on `PostShared`: post target → author; project target → owner + project admins; excluding the sharer, blocked pairs and recipients with a `share_notification_mutes` row for that project; `PUT /projects/:id/share-notifications` `{ muted }` (team owner/admin only).
  - Feed: shares appear in followers' feeds like posts (P1.8 fan-out unchanged).
  - Privacy: shares are posts (P1.8 adapters); mutes exported/erased.
- **Excluded:** UI (S06).
- **Edge cases:** members may share their own posts, and any current team member (any role) may share a shareable project, including members hidden on it — the share never reveals their team role (A-5); sharing your own content never notifies you; deleting a share doesn't affect the original; original author blocks the sharer later → share hidden from the author and the sharer can't see the original.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Post service share branch + validation | Modified | 110 |
| Shared-card resolver (render-time visibility) | New | 110 |
| Share counts cache | New | 50 |
| Rate-limit policy, report snapshot extension | Modified | 40 |
| `share.created` registry, handler, mute route | New | 120 |
| Privacy (mutes) | New | 50 |
| **Total** | | **~480** |

**6. Steps:** share rule tests → post service branch → resolver tests → resolver → counts → notifications and mute → report snapshot.

**7. Testing plan:** `[NET-08]` share a visible post → appears in followers' feeds with the comment; share an invisible project → 404; team-only project → 403; share of a share points to the original; target later hidden → "Content unavailable"; members-only target for visitors → "Sign in to view"; 31st share in 24 h → 429; comment flagged by the detector; mention caps apply; share reportable; author notified once (grouped); project owner + admins notified; muted project → none; blocked pair → none; counts update.

**8. Acceptance criteria:** shares follow the decided rules with live visibility and notifications.

**9. Dependencies:** P1.8, P1.5, P1.6, P2.2, P2.4, P1.11. **Unresolved:** A-4, A-5.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.6-S04 — Project version history API and redaction

**1. Identity**
- **Feature:** current team members list a project's revisions (paginated, newest first, filter by section) and open one to see before/after values with word-level differences for long text; the owner and project admins redact a field in a past revision permanently, with an audited reason.
- **Value:** PRJ-13; plan T4 (data from P1.6), T6 (privacy/moderation).

**2. Traceability:** SRS PRJ-13, PRIV-02, TRS-01; plan T4 (capture exists — P1.6 decision), `GET /projects/:id/versions`, `GET /projects/:id/versions/:vid`.

**3. Scope**
- **Included:**
  - `GET /projects/:id/versions?section=&cursor=` (`requireFlag('project_versions')`; current team member, same check as editing → else 404): 20 per page; items `{ id, section, editor: { id, name } | "Former member", createdAt, changedFieldKeys, redactedFields }`.
  - `GET /projects/:id/versions/:vid`: `changedFields` with `{ before, after }`; long text fields (description, problem, solution, etc. — configured list) include a word diff (`packages/shared/src/diff/word-diff.ts`, Myers diff on word tokens, Ethiopic-safe tokenization) — computed on read and cached by revision ID; the cache entry is cleared when the revision is redacted (A-6, confirmed); media as IDs resolved to thumbnails if still present.
  - `POST /projects/:id/versions/:vid/redact` `{ field, reasonCode, note? }` (owner or project admin; **`requireRecentAuth`** — P1.1 10-minute window, Google or password per P2.5, staff use their password — A-7 changed, D-012): sets the field's `before`/`after` to `null` in that revision, appends to `redactions`, audit `project.revision.redacted`; permanent (no undo path); current project unchanged.
  - Moderator access (P1.8 route) shows redacted fields as redacted; content captured earlier in a P1.11 case snapshot remains visible in that case only.
  - Viewing isn't audited (your decision).
- **Excluded:** UI (S07); restore.
- **Edge cases:** redacting a field that's already redacted → 422; a former member → 404; project deleted → 404 (history purged with the project per P1.6).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `project-version.service.ts` (list, detail, redact) | New | 130 |
| `versions.routes.ts` + Zod | New | 60 |
| `word-diff.ts` (shared) | New | 90 |
| Repository queries + migration column usage | Modified | 50 |
| Moderator route adjustment | Modified | 20 |
| Strings/reason codes | Modified | 30 |
| **Total** | | **~380** |

**6. Steps:** diff unit tests (Latin + Ethiopic) → diff → service tests → service → routes → redaction tests → moderator view.

**7. Testing plan:** `[PRJ-13]` edits create revisions with timestamps (P1.6) visible in the list; an outsider → 404; former member → 404; coalescing within 10 minutes (P1.6 behaviour verified through the list); section filter and pagination; word diff correctness; deleted editor → "Former member"; redaction by owner/admin works, by editor → 403, audited with reason, keeps metadata, current project unchanged; moderator sees redacted placeholder; open-case snapshot still shows the original content.

**8. Acceptance criteria:** the team sees an accurate, filterable history with readable differences, and owners/admins can redact.

**9. Dependencies:** P1.6 (revisions), P1.7 (roles), P1.8/P1.11 (moderator access, snapshots), P1.2 (audit). **Unresolved:** A-6, A-7.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.6-S05 — Web highlights and media

**1. Identity**
- **Feature:** the profile shows a Highlights strip (snap-scrolling on mobile, grid on desktop) with lazy small images, role and archived labels; the owner adds items from a picker with tabs and a "N of 5 used" counter, reorders by drag or buttons with screen-reader announcements and a version check, removes items, and manages media (upload, caption, delete, scan status).
- **Value:** PRF-04 in the UI; plan T5.

**2. Traceability:** SRS PRF-04, ACC-A-01; plan T5; files `HighlightsStrip`, `HighlightPicker`.

**3. Scope**
- **Included:** `HighlightsStrip` (cards per type: project with role + "Archived"; post excerpt; publication title/venue/year; media thumbnail/file icon with caption, PDF "Sign in to view" for visitors; hidden when empty for others; owner prompt "Add highlights"); `HighlightPicker` (dialog with tabs Projects/Posts/Publications/Media listing eligible items via existing APIs; "5 of 5 used" and disabled add at limit; 409 handled); `ReorderableList` (dnd-kit with keyboard sensor + up/down buttons; live region "Moved to position 2 of 5"; save on drop with version; 409 → toast "Highlights changed on another device" + reload); `MediaManager` (upload with progress, caption field with P2.4 pre-send notice, status chips from scan, delete with confirm, "5 of 5 media"); `ScamWarning` on flagged captions; lazy images (`loading="lazy"`, small `srcset`); strings; `useFlag('highlights')`.
- **Excluded:** sharing UI (S06).
- **Edge cases:** reorder offline → disabled; strip with one item on desktop → left-aligned.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `HighlightsStrip.tsx` + card variants | New | 140 |
| `HighlightPicker.tsx` | New | 110 |
| Reorder component + announcements | New | 80 |
| `MediaManager.tsx` | New | 100 |
| Hooks, strings, profile wiring | Modified | 50 |
| **Total** | | **~480** |

**6. Steps:** component tests → strip → picker → reorder → media manager → E2E.

**7. Testing plan:** E2E — owner pins a project, a post, a publication and a PDF; outsider sees only visible ones without gaps; visitor sees PDF caption with "Sign in to view"; 6th add disabled ("5 of 5 used"); keyboard reorder announces positions; concurrent reorder from a second context → conflict reload; axe passes; mobile snap scroll (visual check).

**8. Acceptance criteria:** users manage and view highlights accessibly and as decided.

**9. Dependencies:** S01, S02, P2.4 web components. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.6-S06 — Web sharing

**1. Identity**
- **Feature:** share buttons on posts and shareable projects open a dialog to add a comment; feed and post views render shared content cards with live states ("Content unavailable", "Sign in to view") and warnings; originals show share counts; project owners/admins can mute share notifications for their project.
- **Value:** NET-08 in the UI; plan T5.

**2. Traceability:** SRS NET-08; plan T5; files `ShareDialog`, `SharedContentCard`.

**3. Scope**
- **Included:** `ShareButton` (posts and projects; hidden for team-only/private projects and when `sharing` flag is off; disabled for unverified with `VerifyEmailPrompt`); `ShareDialog` (preview of the original, comment composer with P1.8 mentions and P2.4 pre-send notice, 3,000-char counter, rate-limit message); `SharedContentCard` (original post or project card; unavailable and sign-in states; risk warning from the original; clicking opens the original); `PostCard` integration (share header "Hana shared"); share count display on posts and project pages; project settings toggle "Mute share notifications for this project" (owner/admin); strings.
- **Excluded:** highlights (S05).
- **Edge cases:** sharing a share opens the dialog with the original; deleted original after opening the dialog → 404 handled.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `ShareButton.tsx` + `ShareDialog.tsx` | New | 130 |
| `SharedContentCard.tsx` | New | 110 |
| `PostCard`/project page integration + counts | Modified | 70 |
| Mute toggle | New | 30 |
| Hooks, strings | Modified | 40 |
| **Total** | | **~380** |

**6. Steps:** component tests → button/dialog → card → integrations → mute toggle → E2E.

**7. Testing plan:** E2E — share a visible post with a comment → appears in a follower's feed; original made private → follower sees "Content unavailable"; visitor sees "Sign in to view" for members-only target; team-only project has no share button; owner gets one grouped notification and can mute; axe passes.

**8. Acceptance criteria:** sharing works end to end with live states and notifications control.

**9. Dependencies:** S03, P1.8 web, P2.4 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.6-S07 — Web project history

**1. Identity**
- **Feature:** team members open a project's History page: a paginated list of edits (time, editor, section) with a section filter, and a detail view showing before/after side by side with word-level highlights for long text; owners and admins can redact a field with a reason.
- **Value:** PRJ-13 in the UI; plan T5 (`ProjectHistoryPage`).

**2. Traceability:** SRS PRJ-13, ACC-A-01; plan T5.

**3. Scope**
- **Included:** `ProjectHistoryPage` (`/projects/:id/history`, team only — 404 page otherwise; `FlagRoute('project_versions')`); list with section filter chips, "Load more" pagination, timestamps via `useFormat` (calendar preference), "Former member"; `RevisionDetail` (side-by-side on desktop, stacked on mobile; word diff with insert/delete marks that don't rely on colour alone — underline/strikethrough + screen-reader text "added"/"removed"; field-level for short fields; media thumbnails); "Content removed by owner" placeholder; `RedactFieldDialog` (owner/admin; field picker, reason code, optional note, permanence warning and confirmation step, then the P1.1/P2.5 reauth dialog when needed); entry point "History" in the project team menu; strings.
- **Excluded:** restore.
- **Edge cases:** very long diffs collapsed with "Show all"; Ethiopic text wraps correctly.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `ProjectHistoryPage.tsx` (list, filter, pagination) | New | 120 |
| `RevisionDetail.tsx` + `WordDiffView.tsx` | New | 130 |
| `RedactFieldDialog.tsx` | New | 60 |
| Hooks, menu entry, strings | Modified | 50 |
| **Total** | | **~360** |

**6. Steps:** component tests → list → detail and diff view → redaction dialog → E2E.

**7. Testing plan:** E2E — editor edits the description twice (checkpoint saves) → history shows two entries with word differences; viewer-role member sees history; outsider gets 404; owner redacts a field → placeholder shown, audit row (API check); editor can't redact; axe passes (diff semantics readable).

**8. Acceptance criteria:** the team can browse and read history; owners/admins can redact.

**9. Dependencies:** S04, P1.6 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S02 ──▶ S05
S03 ──▶ S06
S04 ──▶ S07
```

**Order:** S01, S03, S04 in parallel → S02, S06, S07 → S05.
**Critical path:** S01 → S02 → S05.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| PRF-04 | S01, S02, S05 | limit, eligibility, visibility, E2E |
| NET-08 | S03, S06 | feed, 404/403, unavailable, E2E |
| PRJ-13 | S04, S07 | list, outsider 404, coalescing, redaction |
| TRS-01 | S02, S03 | media and share reports |
| TRS-07 | S02, S03 | caption and comment detection |
| PRIV-02 | S01–S03 | export/erase |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01, S02 |
| T3 | S03 |
| T4 | S04 (capture already in P1.6) |
| T5 | S05, S06, S07 |
| T6 | S01–S04 |

| Plan test | Slice |
|---|---|
| 6th highlight → 409; reorder; another user's post → 422; private project hidden | S01 |
| Share visible post → feed; invisible project → 404; hidden later → unavailable | S03 |
| Edits create versions; outsider → 404; coalescing | S04 (P1.6) |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Highlight policy + viewer projection | S01 | P2.8 (organization highlights, if added) |
| `profile_media` + scan target generalization | S02 | Later profile uploads |
| Shared-card resolver (render-time visibility) | S03 | P3.8 ranking, P2.8 organization posts |
| `share.created` type, per-project mute | S03 | — |
| `word-diff.ts` | S04 | P3.x Lab document versions (AI-07) |
| Revision redaction | S04 | P1.11 evidence rules |

**Boundaries / backlog:**
- **Backlog:** authors turning off sharing of their public posts (your decision).
- **P1.6 note:** the plan's `project_versions` table is **not** created — P2.6 uses `project_revisions` (decision log entry for the founder).
- **P3.8:** ranking should treat shares as references to originals.

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~440 | Yes |
| S02 | ~430 | Yes |
| S03 | ~480 | Yes |
| S04 | ~380 | Yes |
| S05 | ~480 | Yes |
| S06 | ~380 | Yes |
| S07 | ~360 | Yes |
| **Total** | **~2,950** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: reuse P1.6 revisions; paginated filterable history; word-level diffs; team-only; viewing not audited; "Former member"; P1.6 purge unchanged.
- D-b: all current team members see history; owner/admin permanent audited redaction; moderators per P1.11 evidence rules.
- D-c: profile media (images + PDFs, scanned, captions detected, members-only PDF download, optional cheap preview, reportable, exported).
- D-d: highlight targets (own posts/publications/media, team projects unless hidden), auto-removal, role and archived labels, no gaps, export.
- D-e: limit 5 everywhere (your correction).
- D-f: strip with picker, accessible reorder with announcements, version-checked save with reload, lazy small images, snap scroll.
- D-g: sharing originals only, render-time visibility, team-only/private projects not shareable (403), comment rules, 30/24 h, counts, reportable, backlog for author opt-out.
- D-h: share notifications to author or owner + admins, grouped, per-project mute, P2.2 settings.

**Assumptions (please confirm or correct):**
- **A-1 (corrected 2026-10-19):** while a project is soft-deleted its highlights are hidden but kept; restoring within 30 days brings them back in their old position; they're removed only at permanent purge (same rule as moderator-hidden targets).
- **A-2 (confirmed):** hiding yourself on a project removes your highlight of it; you re-add it manually after unhiding (deliberate privacy choice).
- **A-3 (confirmed):** PDF previews are rendered in the background worker only, sandboxed with a 5-second timeout, page 1 only, saved as a re-encoded WebP; failure → file icon.
- **A-4 (confirmed, clarified):** only published `public_summary` or `members` projects (including archived ones) are shareable; `invited` and `private` projects and drafts are never shareable.
- **A-5 (confirmed):** members can share their own posts; any current team member (any role) can share a shareable project, including members hidden on it, and the share doesn't reveal their team role; sharing your own content never notifies you.
- **A-6 (confirmed):** word diffs are computed on read and cached by revision ID; the cache is cleared when the revision is redacted.
- **A-7 (changed, D-012):** redaction requires recent re-authentication (P1.1 10-minute window; Google or password per P2.5; staff use their password) plus a confirmation dialog.

**Decision log entry (confirmed 2026-10-19):** "Version history reuses P1.6 project_revisions (no project_versions table, no snapshots). P2.6 adds the read API, history UI and redaction only."

**Founder actions:** none outstanding for this document beyond the open assumptions.

**Risks:**
- **R-1:** render-time visibility checks for shares add query cost in feeds; mitigated by batch resolution and caching.
- **R-2:** PDF preview rendering may be slow or unsupported on the worker; the icon fallback covers it.

**Gaps:** authors disabling shares (backlog); restore (not required by the SRS).

**Unresolved questions:** none. A-1 to A-7 resolved on 2026-10-19; decisions D-010 to D-012 recorded in `IMPLEMENTATION_PLAN.md` §13.4.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every plan task T1–T6 mapped | Yes (§7) |
| Every plan test mapped | Yes (§7) |
| PRF-04, NET-08, PRJ-13 covered | Yes |
| Earlier commitments (P1.6, P1.7, P1.8, P1.11, P1.12, P2.1, P2.2, P2.4) covered | Yes (§1) |
| Your decisions D-a to D-h reflected | Yes |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; restore, chains, author opt-out excluded |
