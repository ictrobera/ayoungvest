# Phase P2.4 — Message attachments, read status, scam warnings: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §6 "P2.4 — Message attachments, read status, scam warnings" (tasks T1–T7).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.3/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP2.4-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P2.4 scope summary

**Objective (from the plan, refined by your decisions):** messages in active conversations carry malware-scanned file attachments (≤ 10 MB each, ≤ 5 per message, 500 MB live quota per user) and show reciprocal read status; posts, comments, project text and messages that mention payments, guaranteed funding or money requests show a scam-safety warning (never blocked); automated signals help moderators without acting on accounts, except a temporary upload pause after repeated blocked files.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| NET-11 (rest) | "Support text, links and file attachments up to 10 MB in messages, and show read status." | S01–S04, S08 |
| TRS-07 | "Show warnings next to messages and posts that mention payments, 'guaranteed funding' or requests for money, and link to scam-safety guidance." | S05, S06, S09 |
| PRJ-15 (support) | No price/valuation/share-offer content — detector flags project text and opens low-priority cases | S06 |
| SEC-04 | Upload type/size checks; malware defence | S01, S02 |
| TRS-01/03 (support) | Moderation signals and automated cases via the P1.11 flow | S06, S07 |
| PRIV-01, PRIV-02 | Attachments and signals in erasure and export | S07 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.3 | `upload()` middleware with content sniffing; `ImageProcessor` | S01 |
| P1.6 | Document validator (no macros, zip-bomb guard), download-only serving | S01, S03 |
| P1.11 | Scam signals open cases through `ReportService` as a system reporter; audited content access | S06, S07 |
| P1.12 | Export/erase adapters (coverage test); export job and 7-day file retention; holds | S07 |
| P1.13 | `support.scamGuidanceUrl` setting; runtime limits view | S03, S09 |
| P2.1 | `message_attachments` (parent `messaging`) and `scam_warnings` flags | S01–S09 |
| P2.3 | Attachments follow the 30-day hidden-then-purge rule; erased with the sender's bodies; snapshot shows name/type only, opening audited; read pointer stored; no attachments in requests; links plain in requests | S01, S03, S04, S07 |

**Your decisions for this phase (2026-10-18):**

- **File types and processing:** JPEG/PNG/WebP images, PDF, DOCX, XLSX, PPTX, TXT, CSV; type checked from content, not extension. Images re-encoded to WebP (≤ 2048 px) with EXIF/GPS stripped and shown inline as thumbnails; **animated images rejected or reduced to the first frame** (A-1). Documents through the P1.6 validator (no macros, zip-bomb guard). Every download served with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`; CSV/TXT as `text/plain` downloads. ≤ 10 MB each, ≤ 5 per message. No ZIP, executables or HEIC. A file that fails validation gives the sender a clear error and is never delivered partially.
- **Requests:** attachments only in active conversations; **the server rejects attachment uploads for pending/ignored requests with 403**, and the attach button is disabled ("You can share files once they accept"). Links in request messages stay plain text (P2.3). Once accepted, normal rules apply.
- **Quota:** a new per-user quota for message attachments — 500 MB of live files (config, shown in admin runtime limits); over quota → 413 `QUOTA_EXCEEDED`; files pending a scan count; deleted, erased or purged files free space. Settings shows "120 MB of 500 MB used" with a link to manage/delete attachments, and warns at 80%. Backlog (R3): review a platform-wide quota with real usage data.
- **Malware scanning:** ClamAV on a paid Render instance (~2 GB RAM; cost noted in the infra/readiness doc), signatures updated daily. Every attachment (images after re-encoding) is scanned before delivery and shows "Checking file…" until clean. Infected → deleted, the sender sees "This file was blocked", a moderation signal is logged. Scanner down → files stay pending and an alert fires; **pending timeout 30 min** → "Couldn't be checked", not delivered, sender may retry. Scan result and signature version stored on the attachment. **The 3rd blocked upload in 24 h pauses that account's file uploads** (attachments, avatars, project media, evidence) and opens a medium-priority "Automated signal" case; a moderator can lift or extend it (audited, with reason), otherwise it expires after 7 days (config, logged). Only file uploads are paused — text messaging and everything else work. The user sees "File sharing is paused while we review your account" with an appeal link. A case closed as a false positive removes those blocked-upload signals. Backlog for P1.6: scan evidence uploads the same way.
- **Read status:** the sender sees "Seen" on their latest message the recipient has read, live via `conversation:read`. A **reciprocal** privacy setting "Send read receipts" (default on): turning it off also stops you seeing others' receipts. Requests never show "Seen" until accepted. Blocking hides read status both ways. Only the last-read message ID per member is stored (no read log). (Group conversations: "Seen by N" for members under the same rule — none exist in R2.)
- **Warnings UX:** readers see `ScamWarning` next to flagged messages, posts, comments and project fields, linking to the guidance, and can **dismiss a warning per item**. The author gets a **generic** pre-send notice ("This message may show a safety notice to readers") that never names the matched phrase or rule, and can still send; the author also sees the warning on their published item. If the author edits the text after the notice so it no longer matches, a low-weight moderation signal is logged (no action). Warnings never reveal detector rules.
- **Automated cases:** project fields flagged for valuation/share-offer/investment terms open one **low-priority** case per project (de-duplicated, re-opened only if the text changes). **One sender's messages flagged in ≥ 3 different conversations within 24 h** (config) open a **medium-priority** "Automated signal" case — one open case per sender, new hits added to it; the case stores message IDs and the matched rule, not copies of private messages; moderators see content only through the P1.11 audited access flow; no automatic account action. Flagged posts/comments don't open cases.
- **Phrase lists:** in code (`packages/shared/src/safety`), with a corpus of ≥ 50 positive and ≥ 50 negative examples per language using **only invented or anonymized examples**. Amharic text is normalized before matching (fold homophone letters ሀ/ሐ/ኀ, ሰ/ሠ, አ/ዐ, ጸ/ፀ) and **Amharic typed in Latin letters** is covered. The Amharic list is reviewed by a native-speaker moderator before it's enabled; **if no reviewer is available, ship English with the Amharic list off — don't block the release.** CI fails below precision 0.9 / recall 0.8 (config values). Readers can tap "Not helpful" on a warning, counted anonymously per rule. Backlog: Afaan Oromoo list.
- **Moderation signals:** a `moderation_signals` table (user, kind `blocked_upload | warning_evaded | scam_repeat`, weight, related IDs, no message copies) shown to moderators and admins only in the P1.11 user panel "Signals (last 90 days)"; viewing is audited; purged after 90 days (config) unless linked to an open case (purged when it closes); erased on account deletion except those tied to an open case; included in the user's export as kind + date only.
- **Re-scan:** each list release has a version stored with every flag. A one-time migration job scans existing content; on version change a background job re-scans the last 90 days in batches (messages only while their conversation exists), off-peak, with batch size and a pause switch as config. **Re-scans only update warnings** — they never open cases, add signals or count toward the 3-conversations rule. Each run is logged (list version, items checked, flags added/removed) for the precision/recall review.
- **Privacy:** on account deletion the user's uploaded attachments are deleted from storage (held ones kept until release, P2.3), shown to the other party as "Attachment deleted". Export (P1.12 background job, ZIP, signed link valid 7 days, notification/email when ready, 1 per 24 h) includes the user's own uploaded files plus metadata (filename, size, date, conversation id); received attachments listed as metadata only (still downloadable one by one in the conversation); held files listed as "held" without the file.

**Out of scope:** group conversations; scanning P1.6 evidence uploads (backlog); platform-wide quota (R3 backlog); Afaan Oromoo phrases (backlog); admin-editable phrase lists.

**Phase dependants:** P2.6 (shares of flagged posts carry the warning — A-9), P2.8 (organization texts may use the detector), P2.11 (Amharic UI; Amharic list enabled), P3.1 (mobile attachments), P3.x (detector reused for AI Mentor safety notes, optional).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Upload pipeline → malware scanning and upload pause → send/download/lifecycle → read status (full stack) → detector → detector applied and automated cases → signals and privacy → web attachments and storage → web warnings. TDD with fixture files (EXE-as-PDF, DOCM, animated GIF/WebP, 11 MB, EICAR test file for ClamAV), corpus tests in CI, two-context E2E. `[SEC-01]` on every route.

**LOC methodology:** unchanged — production TS/TSX, `schema.prisma`, translation JSON, phrase lists and infra config count; tests, corpus fixtures, generated SQL and docs excluded. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP2.4-S01 | Attachment data model and upload pipeline | P2.3, P1.3, P1.6 | ~440 | Migration (attachments, quota, risk_flags columns, signals, upload pauses); upload route (active only), validation, image re-encode, quota, private storage, pending status. |
| PP2.4-S02 | Malware scanning and upload pause | S01, M0.2 | ~430 | ClamAV adapter + Render service, scan job, 30-min timeout, retry, infected handling, 3-in-24h pause across all uploads, lift/extend/expire, infra doc. |
| PP2.4-S03 | Attachment sending, download and lifecycle | S01, S02 | ~400 | `attachmentIds` on send, signed 10-min download with safe headers, thumbnails, delete-for-everyone/30-day purge, usage API and manage list, admin limits view. |
| PP2.4-S04 | Read status (full stack) | P2.3 | ~320 | `conversation:read`, reciprocal setting, request/block rules, `ReadReceipt` UI and setting toggle. |
| PP2.4-S05 | Scam-signal detector | — | ~420 | Shared `scamSignals.detect`, normalization (Amharic folding, Latin transliteration), en/am lists, versioning, corpus CI with config thresholds. |
| PP2.4-S06 | Detector applied, automated cases and re-scan | S05, S07 (signals) | ~470 | Write-time detection across services, `risk_flags`, project and repeat-message cases, evasion signal, migration scan, versioned background re-scan with run logs. |
| PP2.4-S07 | Moderation signals and privacy adapters | S01, P1.11, P1.12 | ~440 | Signals service + retention, audited moderator panel, false-positive cleanup, attachment erase/export (ZIP), signals export, quota release. |
| PP2.4-S08 | Web attachments and storage settings | S03, S02 | ~420 | `AttachmentPicker`, `AttachmentChip` states, thumbnails, download, upload-paused banner, storage usage and manage page. |
| PP2.4-S09 | Web scam warnings and guidance | S06 | ~360 | `ScamWarning` (dismiss, "Not helpful"), pre-send notices in all composers, guidance page, "Not helpful" endpoint. |

---

## 4. Shared definitions

**Data model (`p2_4_attachments_risk`):**
- `attachments`: `id`, `message_id?`, `uploader_id`, `conversation_id`, `storage_key`, `thumb_key?`, `filename` (sanitized), `mime`, `size_bytes`, `scan_status` `{ pending, clean, infected, unscanned_timeout, error }`, `scan_signature_version?`, `scanned_at?`, `created_at`, `deleted_for_everyone_at?`, `erased_at?`.
- `user_storage_usage`: `user_id` PK, `attachment_bytes` (live + pending), `updated_at` (A-2).
- `risk_flags` Json `[]` on `posts`, `comments`, `project_updates`, `projects` (`messages` has it from P2.3). Entry: `{ rule: string, category: 'payment' | 'money_request' | 'funding_fee' | 'guaranteed' | 'mobile_money' | 'bank_transfer' | 'crypto' | 'valuation' | 'share_offer', field?: string, listVersion: string }`.
- `moderation_signals`: `id`, `user_id`, `kind`, `weight`, `related` Json (ids only), `case_id?`, `created_at`.
- `upload_pauses`: `user_id` PK, `case_id`, `starts_at`, `expires_at`, `lifted_at?`, `lifted_by?`, `reason?`.
- `scam_warning_feedback`: (`rule`, `day`) PK, `not_helpful_count` (anonymous counts).
- `scam_rescan_runs`: `id`, `list_version`, `started_at`, `finished_at?`, `checked`, `flags_added`, `flags_removed`, `paused` bool.
- `user_preferences.settings.messaging.readReceipts` (default true); `settings.dismissedWarnings` not stored server-side (A-3).

**Error codes:** `413 FILE_TOO_LARGE`, `413 QUOTA_EXCEEDED`, `415 UNSUPPORTED_TYPE`, `422 TOO_MANY_ATTACHMENTS`, `422 ATTACHMENT_NOT_READY`, `403 ATTACHMENTS_NOT_ALLOWED_IN_REQUEST`, `403 UPLOADS_PAUSED`, `404` (non-member download).

**Socket events added:** `conversation:read { conversationId, userId, messageId }`, `attachment:status { attachmentId, status }`, `message:updated` (attachment erased/deleted).

---

## 5. Detailed slice specifications

### PP2.4-S01 — Attachment data model and upload pipeline

**1. Identity**
- **Feature:** members upload files into active conversations; content is type-checked, images re-encoded without metadata, documents validated, quota enforced (including pending files), and the file stored privately as "pending scan".
- **Value:** NET-11 upload; SEC-04; plan T1, T2 (upload part).

**2. Traceability:** SRS NET-11, SEC-04, PRIV-01; plan T1 (migration), T2 (upload with authorization); P1.3/P1.6 reuse.

**3. Scope**
- **Included:**
  - Migration (§4 schema) incl. `risk_flags` columns and signal/pause tables; P1.12 classification entries.
  - `POST /conversations/:id/attachments` (multipart, one file per call; `requireFlag('message_attachments')`, verified + CSRF, member, conversation `active` else 403 `ATTACHMENTS_NOT_ALLOWED_IN_REQUEST`, `UPLOADS_PAUSED` check, `upload` rate limit): `upload({ maxBytes: 10 MB, allowed: [...] })` (P1.3, sniffed type) → images: `SharpImageProcessor.processAttachment` (first frame only for animated input, A-1; rotate; ≤ 2048 px; WebP; no metadata; thumbnail 320 px) → documents: P1.6 `DocumentValidator` (PDF, OOXML without macros, zip-bomb guard); TXT/CSV: UTF-8 check, stored as `text/plain`; filename sanitized (no path, control chars stripped, ≤ 120 chars); quota check + reserve in `user_storage_usage` within the transaction (> 500 MB → 413 `QUOTA_EXCEEDED`); store in the private bucket; row `scan_status = pending`; enqueue scan (S02); returns `{ id, filename, mime, size, status }`.
  - Validation failure → error with a clear code; nothing stored (no partial delivery).
  - `DELETE /attachments/:id` before sending (uploader only, unsent) → removes file and frees quota.
  - Unsent attachments older than 24 h purged by a job (frees quota, A-4).
  - Config: `ATTACHMENT_QUOTA_BYTES` (500 MB), max per message (5), max size; added to P1.13 runtime limits view.
- **Excluded:** scanning (S02), sending/downloading (S03).
- **Edge cases:** HEIC/ZIP/EXE → 415; 10 MB + 1 byte → 413; quota reached by pending files → 413; concurrent uploads near the quota → serialized by row lock.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration + classification | Modified/new | 90 |
| `application/attachment.service.ts` (upload, quota, delete unsent) | New | 130 |
| `processAttachment` (images, thumbnails, first frame) | Modified | 60 |
| `http/attachments.routes.ts` (upload, delete) | New | 60 |
| Quota repository | New | 40 |
| Unsent purge job, config, limits view entry | New/modified | 60 |
| **Total** | | **~440** |

**6. Steps:** fixture files → validation tests → image processing → quota tests → service → routes → purge job.

**7. Testing plan:** `[NET-11]` 11 MB → 413; EXE → 415; DOCM → 415; HEIC → 415; animated GIF → first frame (A-1); EXIF/GPS stripped; request conversation → 403; paused user → 403; quota exceeded → 413 (pending counted); unsent deleted frees quota; `[SEC-01]`.

**8. Acceptance criteria:** only valid, processed files enter storage as pending, within quota, for active conversations.

**9. Dependencies:** P2.3, P1.3, P1.6, P1.14 (zip-bomb guard), P2.1. **Unresolved:** A-1, A-2, A-4.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.4-S02 — Malware scanning and upload pause

**1. Identity**
- **Feature:** every attachment is scanned by ClamAV before delivery; clean files become available, infected files are deleted with a sender notice and a signal, files unscanned after 30 minutes are marked "Couldn't be checked" and can be retried; three blocked uploads in 24 hours pause that account's file uploads pending review, with lift, extend and 7-day expiry.
- **Value:** SEC-04 malware defence; your scanning and pause decisions.

**2. Traceability:** SRS SEC-04, TRS-01 (support); your decisions; P1.11 case flow.

**3. Scope**
- **Included:**
  - `MalwareScanner` port + `ClamdScanner` adapter (clamd TCP `INSTREAM`, timeout, signature version from `VERSION` command).
  - Infra: `infra/clamav/` Render private service (official ClamAV image, ~2 GB RAM, `freshclam` daily), `render.yaml` entry, `CLAMD_HOST/PORT`; `docs/infra/clamav.md` with monthly cost estimate (founder approval) and alert setup.
  - `jobs/attachment-scan.ts`: reads object → scan → `clean` (store signature version, `scanned_at`; emit `attachment:status`) | `infected` (delete object, free quota, notify sender in-app "This file was blocked", signal `blocked_upload`, check pause rule) | scanner error → retry with backoff; alert if the scanner is unreachable for > 5 min (Sentry).
  - `jobs/attachment-scan-timeout.ts` (every 5 min): pending > 30 min → `unscanned_timeout`, not delivered, sender sees "Couldn't be checked"; `POST /attachments/:id/rescan` (uploader) re-queues once per file per hour (A-5).
  - **Pause rule:** 3rd `blocked_upload` signal in 24 h (config) → `upload_pauses` row (7 days, config) + medium-priority case via `ReportService` (system reporter, "Automated signal", target `profile`) linked to the signals; `UploadPauseQuery.isPaused(userId)` used by S01 and by P1.3/P1.6 upload routes (avatars, project media, evidence) → 403 `UPLOADS_PAUSED`.
  - Moderator actions (P1.11 user panel): `POST /admin/moderation/users/:id/upload-pause/lift` and `/extend` `{ days, reason }` (moderator/admin, audited); expiry job logs `upload_pause.expired` to the audit log; closing the case as a false positive (`no_violation`) deletes the linked `blocked_upload` signals and lifts the pause.
- **Excluded:** UI (S07 panel, S08 user banner).
- **Edge cases:** EICAR test file → infected; scanner returns error for an encrypted PDF → `error` → treated like timeout (not delivered, retry allowed) (A-6); a pause while files are pending → pending files still scanned and delivered if clean.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `MalwareScanner` port + clamd adapter | New | 90 |
| Scan job + timeout job + rescan route | New | 120 |
| Pause rule, `UploadPauseQuery`, guards in P1.3/P1.6 upload routes | New/modified | 90 |
| Moderator lift/extend routes, expiry job, false-positive handler | New | 90 |
| Render service config, env | New | 40 |
| **Total** | | **~430** |

**6. Steps:** adapter tests (EICAR via a test clamd container in CI) → scan job → timeout → pause rule tests → guards → moderator routes → infra doc.

**7. Testing plan:** EICAR → infected, deleted, sender notified, signal created; clean → `clean` with signature version; scanner down → stays pending, alert; 31 min → `unscanned_timeout`; rescan works and is rate limited; 3rd blocked upload in 24 h → pause + case; paused user can't upload avatar/project media/evidence/attachments but can send text; lift/extend audited with reason; expiry after 7 days logged; false-positive close removes signals and lifts the pause.

**8. Acceptance criteria:** no attachment is delivered unless scanned clean; the pause rule behaves as decided.

**9. Dependencies:** S01, M0.2 (jobs), P1.11 (cases, user panel), PM0.4/P1.14 (infra). **Unresolved:** A-5, A-6.

**10. DoD:** global DoD + criteria; infra cost recorded in `docs/infra/clamav.md`; actual LOC recorded.

---

### PP2.4-S03 — Attachment sending, download and lifecycle

**1. Identity**
- **Feature:** messages are sent with up to 5 clean attachments; members download through a 10-minute signed URL with safe headers and see image thumbnails; attachments follow the message's delete-for-everyone, purge and erasure rules; users see their storage usage and can delete their sent attachments.
- **Value:** NET-11; plan T2 (download part).

**2. Traceability:** SRS NET-11, SEC-04; plan T2; P2.3 lifecycle rules.

**3. Scope**
- **Included:**
  - `POST /conversations/:id/messages` (P2.3) accepts `attachmentIds[]` (≤ 5 → else 422 `TOO_MANY_ATTACHMENTS`): each owned by the sender, same conversation, unsent, `scan_status = clean` (pending/other → 422 `ATTACHMENT_NOT_READY`); body may be empty when attachments are present (A-7); attaches in the same transaction; `message:new` includes attachment summaries.
  - `GET /attachments/:id/url` (member of the conversation, not deleted/erased, clean): signed URL valid 10 minutes with response overrides `Content-Disposition: attachment; filename*=UTF-8''…` and `Content-Type` (images: `image/webp`; CSV/TXT: `text/plain; charset=utf-8`); bucket objects stored with `X-Content-Type-Options: nosniff` metadata where supported (R2) — and the edge/API proxy adds it otherwise (A-8). Non-member → 404.
  - `GET /attachments/:id/thumb` → signed thumbnail URL (images only, inline allowed for thumbnails).
  - Lifecycle hooks: message delete-for-everyone → attachments hidden (`deleted_for_everyone_at`), purged with the body after 30 days (P2.3 job extended); conversation hard-delete → objects deleted; quota freed on purge.
  - Moderation: P2.3 snapshot shows attachment name/type only; `GET /admin/moderation/cases/:id/attachments/:attachmentId/url` writes audit `moderation.attachment_opened` (hook defined in P2.3).
  - `GET /me/storage` → `{ usedBytes, quotaBytes, warn: used ≥ 80% }`; `GET /me/attachments?cursor=` (own sent/pending attachments with conversation, date, size); `DELETE /me/attachments/:id` → delete-for-everyone semantics for sent ones (any age — A-10) and frees quota.
- **Excluded:** UI (S08); erasure/export (S07).
- **Edge cases:** signed URL requested by a member who later gets blocked → 404 on next request (existing URLs expire within 10 min); blocked counterpart can't download.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Message send extension | Modified | 70 |
| Download + thumbnail URL service/routes | New | 90 |
| Lifecycle hooks (delete, purge, hard delete) | Modified | 70 |
| Moderator attachment open | New | 40 |
| Storage usage + manage routes | New | 90 |
| Header handling (storage adapter) | Modified | 40 |
| **Total** | | **~400** |

**6. Steps:** send tests → send extension → download tests → URLs → lifecycle → moderator open → storage routes.

**7. Testing plan:** 6th attachment → 422; pending attachment → 422; a third party can't get the signed URL (404); headers include `Content-Disposition: attachment` and `nosniff`; delete-for-everyone hides attachments and purge removes objects after 30 days; moderator open audited; storage usage and 80% warning; deleting frees quota.

**8. Acceptance criteria:** attachments are sendable only when clean, downloadable only by members with safe headers, and follow message lifecycle rules.

**9. Dependencies:** S01, S02, P2.3. **Unresolved:** A-7, A-8, A-10.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.4-S04 — Read status (full stack)

**1. Identity**
- **Feature:** when a member reads a conversation, the sender sees "Seen" on their latest read message in real time, subject to a reciprocal "Send read receipts" setting, no receipts on requests, and none across blocks.
- **Value:** NET-11 read status; plan T3.

**2. Traceability:** SRS NET-11; plan T3 (read endpoint + realtime `conversation:read`); plan test "read status updates live".

**3. Scope**
- **Included:**
  - P2.3 `POST /conversations/:id/read` extended: monotonic pointer (never moves back); emits `conversation:read` to the other member only if both have `readReceipts = true`, the conversation is `active`, and no block exists.
  - Messages API returns `seenByOther: messageId | null` computed with the same rules.
  - `PUT /me/messaging-settings` (P2.3) gains `readReceipts`.
  - Web: `ReadReceipt.tsx` ("Seen" under the latest read own message); thread subscribes to `conversation:read`; setting toggle in Privacy settings with explanation ("If you turn this off, you won't see when others read your messages either").
  - No read log — only `last_read_message_id` (P2.3 column).
- **Excluded:** group "Seen by N" (no groups in R2).
- **Edge cases:** toggling off hides existing "Seen" immediately for both directions; request accepted → receipts start from then.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Read service rules + event | Modified | 80 |
| Messages API `seenByOther` | Modified | 40 |
| Setting field | Modified | 20 |
| `ReadReceipt.tsx` + thread wiring | New/modified | 110 |
| Setting toggle UI + strings | Modified | 70 |
| **Total** | | **~320** |

**6. Steps:** rule tests → service → API → web component → setting → E2E.

**7. Testing plan:** read updates live in the other context (E2E); setting off on either side → no receipts both ways; requests never show "Seen"; block hides receipts; pointer never moves back.

**8. Acceptance criteria:** read status follows the reciprocal, request and block rules in real time.

**9. Dependencies:** P2.3 (S04, S06, S08). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.4-S05 — Scam-signal detector

**1. Identity**
- **Feature:** a pure, shared detector returns risk flags for text in English and Amharic (including Amharic typed in Latin letters), after normalization, using versioned curated lists; a corpus test in CI enforces precision and recall thresholds.
- **Value:** TRS-07 core; plan T4.

**2. Traceability:** SRS TRS-07, PRJ-15; plan T4 (detector + fixture corpus ≥ 50/≥ 50 per language); plan tests ("Send 5,000 ETB to guarantee your funding" → flagged; "We received grant funding" → not).

**3. Scope**
- **Included:**
  - `packages/shared/src/safety/scam-signals.ts`: `detect(text, { locales? }) → RiskFlag[]` (rule id, category, `listVersion`), deterministic, no I/O; field-aware variant `detectFields(record)` for projects.
  - `normalize.ts`: NFC; lowercase; strip zero-width; collapse whitespace and repeated punctuation; digit and currency normalization (`ETB`, `birr`, `ብር`, `$`); Amharic homophone folding (ሀ/ሐ/ኀ → ሀ series, ሰ/ሠ, አ/ዐ, ጸ/ፀ, applied to all vowel orders); Latin-Amharic transliteration variants handled by list patterns (e.g. `birr`, `bir`, `kifya`, `telebirr`, `ye ገንዘብ` variants — list-driven).
  - `phrases.en.ts`, `phrases.am.ts`, `phrases.am-latn.ts`: rule objects `{ id, category, patterns (regex/phrases), negativeContext? }` (e.g. "grant funding" not flagged); `LIST_VERSION` constant; per-language enable switch from config (`SCAM_LISTS_ENABLED=en,am`) — Amharic lists off until reviewed.
  - Corpus `packages/shared/test/fixtures/scam-corpus/{en,am,am-latn}.json` (invented/anonymized only; test data, 0 LOC) and `scam-signals.corpus.test.ts` computing precision/recall per language against `SCAM_PRECISION_MIN` (0.9) and `SCAM_RECALL_MIN` (0.8) config values; CI job.
  - Review checklist doc `docs/safety/scam-lists.md` (how to add rules, reviewer sign-off for Amharic, no real user data).
- **Excluded:** applying it (S06).
- **Edge cases:** very long text → linear-time patterns only (no catastrophic regex; a lint test runs each pattern against a 50 KB adversarial string within a time limit).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `scam-signals.ts` | New | 90 |
| `normalize.ts` (folding, transliteration helpers) | New | 90 |
| `phrases.en.ts` | New | 100 |
| `phrases.am.ts`, `phrases.am-latn.ts` | New | 110 |
| Config + CI job | New/modified | 30 |
| **Total** | | **~420** |

**6. Steps:** corpus first (invented examples) → normalization tests → detector → lists → thresholds in CI → regex safety test.

**7. Testing plan:** plan examples; corpus precision ≥ 0.9 and recall ≥ 0.8 per enabled language; homophone variants match; Latin-typed Amharic matches; regex performance test; disabled language yields no flags.

**8. Acceptance criteria:** the detector meets the thresholds on the corpus, is pure and shared, and lists are versioned.

**9. Dependencies:** none (pure). **Unresolved:** native-speaker reviewer availability (founder action).

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.4-S06 — Detector applied, automated cases and re-scan

**1. Identity**
- **Feature:** posts, comments, project fields, project updates and messages are scanned on create and edit and store risk flags; flagged project fields open a de-duplicated low-priority case; one sender flagged in ≥ 3 conversations in 24 hours opens or updates a medium-priority case; a pre-send evasion is logged as a signal; existing content is scanned once, and list changes trigger a versioned, logged background re-scan that only updates warnings.
- **Value:** TRS-07, PRJ-15 support; plan T5.

**2. Traceability:** SRS TRS-07, PRJ-15, TRS-01; plan T5 (apply in services, re-scan once); P1.11 boundary (system reporter).

**3. Scope**
- **Included:**
  - Service hooks (content, projects, messaging): `risk_flags = detect(...)` on create/edit, inside the write transaction; emit `RiskFlagged` events with ids and rule ids.
  - `ProjectRiskCaseHandler`: categories `valuation | share_offer | guaranteed` in project fields → open a low-priority case (`ReportService.openSystemCase`, label "Automated signal", target `project`) if none open for the project; re-open only when the flagged field text changes (hash of flagged fields stored on the case metadata).
  - `MessageRepeatCaseHandler`: count distinct conversations with flagged messages by the sender in 24 h (Redis set with TTL); ≥ `SCAM_REPEAT_THRESHOLD` (3) → one open medium-priority case per sender (target `profile`), new hits appended as message IDs + rule ids; signal `scam_repeat`.
  - **Evasion signal:** write requests accept `presendNoticeShown: boolean` (web sets it when the pre-send notice was displayed); if true and the final text has no flags → signal `warning_evaded` (low weight, related id of the item).
  - **One-time migration scan** job (`scam.initial-scan`): all posts, comments, project updates, projects and messages of existing conversations, batched; updates flags only.
  - **Re-scan on version change** (`scam.rescan`): at startup compare stored `LIST_VERSION` with `scam_rescan_runs` latest; schedule at off-peak (`SCAM_RESCAN_HOUR`, default 02:00 Addis Ababa), last 90 days, `SCAM_RESCAN_BATCH`, pause switch `SCAM_RESCAN_PAUSED`; writes a `scam_rescan_runs` row with counts; never emits `RiskFlagged` (no cases, signals or repeat counts).
- **Excluded:** UI (S09).
- **Edge cases:** editing a post to remove flagged text clears flags; messages in hard-deleted conversations skipped; a case already closed for a project → new text change opens a new case.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Service hooks (4 modules) + events | Modified | 90 |
| Project risk case handler | New | 70 |
| Message repeat case handler + Redis counter | New | 90 |
| Evasion signal handling | New | 40 |
| Initial scan job | New | 70 |
| Re-scan job + run log + config | New | 110 |
| **Total** | | **~470** |

**6. Steps:** hook tests → hooks → case handler tests → handlers → evasion → initial scan → re-scan with fake clock.

**7. Testing plan:** `[TRS-07]` flagged post and message store flags; edit clears them; project valuation text → one low-priority case, no duplicate on re-save, new case on changed text; sender flagged in 3 conversations in 24 h → one medium case, 4th hit appended, no auto action; case contains ids and rules, not message copies; evasion → signal; initial scan updates flags only; re-scan changes flags without cases/signals/repeat counts and logs counts; pause switch stops the job.

**8. Acceptance criteria:** flags, cases, signals and re-scans behave as decided.

**9. Dependencies:** S05, S07 (signals service), P1.11 (`ReportService`), P1.6, P1.8, P2.3. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.4-S07 — Moderation signals and privacy adapters

**1. Identity**
- **Feature:** a signals service with retention tied to cases, an audited moderator/admin panel in the P1.11 user detail, and privacy adapters: attachment erasure on account deletion (respecting holds), attachments and signals in the export ZIP, and quota release.
- **Value:** your signals and privacy decisions; plan T7.

**2. Traceability:** SRS PRIV-01, PRIV-02, TRS-01; plan T7 (privacy adapters for attachments); P1.12 export job.

**3. Scope**
- **Included:**
  - `SignalService.record(userId, kind, weight, related, caseId?)`; `listForUser(userId, days=90)`; retention job: delete signals older than `SIGNAL_RETENTION_DAYS` (90) unless `case_id` points to an open case; on case close → delete linked signals older than 90 days; false-positive close handled with S02.
  - `GET /admin/moderation/users/:id/signals` (moderator/admin) → list; writes audit `moderation.signals_viewed`.
  - P1.11 user panel UI: "Signals (last 90 days)" section (kind, date, weight, link to case) and upload-pause status with lift/extend buttons (calls S02 routes, reason required).
  - **Erasure adapter** (account deletion): own attachments → delete objects unless held (register for release), mark `erased_at`, other party sees "Attachment deleted"; quota row deleted; signals erased except those linked to open cases; `scam_warning_feedback` untouched (anonymous).
  - **Export adapter** (P1.12 background job, ZIP, signed link 7 days, notification/email when ready, 1 per 24 h — P1.12 limits reused, A-11): `attachments/` folder with own uploaded files (clean only) + `attachments.json` metadata (filename, size, date, conversation id, status `held` for held files without the file); received attachments as metadata only; `signals.json` with kind + date only.
- **Excluded:** detection (S06).
- **Edge cases:** export size up to ~500 MB → streamed ZIP to storage; a file infected/timeout never exported (listed with status).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Signal service + retention job | New | 100 |
| Signals route + audit | New | 40 |
| User panel section UI (signals + pause controls) | New/modified | 110 |
| Erasure adapter | New | 80 |
| Export adapter (streamed ZIP entries) | New | 110 |
| **Total** | | **~440** |

**6. Steps:** signal tests → service → retention → route + UI → erasure tests → adapter → export tests → adapter.

**7. Testing plan:** signals purged after 90 days unless tied to an open case; purged on case close; view audited; only moderators/admins see the panel; deletion erases own attachments (held kept until release), other party sees "Attachment deleted", signals erased except open-case ones; export contains own files + metadata, received metadata only, held listed without file, signals kind + date; DMMF coverage test passes.

**8. Acceptance criteria:** signals and attachment privacy follow the decided rules.

**9. Dependencies:** S01, S02, P1.11, P1.12. **Unresolved:** A-11.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.4-S08 — Web attachments and storage settings

**1. Identity**
- **Feature:** the composer gets an attachment picker (disabled in requests) with per-file progress and states (uploading, checking, ready, blocked, couldn't be checked + retry, validation errors); messages show image thumbnails and file chips with download; users see storage usage with an 80% warning and a page to manage their attachments; a banner explains paused file sharing.
- **Value:** NET-11 in the UI; plan T6 (attachments part).

**2. Traceability:** SRS NET-11; plan T6; files `AttachmentPicker`, `AttachmentChip`.

**3. Scope**
- **Included:** `AttachmentPicker` (≤ 5, accept list, client-side pre-checks for size/type with the server as authority, disabled with "You can share files once they accept" in requests and with the paused message when `UPLOADS_PAUSED`); `AttachmentChip` (states from `attachment:status` events; retry for `unscanned_timeout`; remove before send); send button waits until all are clean (or lets the user remove pending ones); `MessageBubble` (P2.3) renders thumbnails (click → download via signed URL) and file chips (icon by type, name, size, download); "Attachment deleted" state; Settings → Storage: usage bar ("120 MB of 500 MB used"), 80% warning, link to `MyAttachmentsPage` (list with conversation, date, size, delete with confirmation); `UploadsPausedBanner` with appeal link (P1.11).
- **Excluded:** warnings UI (S09).
- **Edge cases:** offline → picker disabled; large file on slow network → progress and cancel.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `AttachmentPicker.tsx` | New | 100 |
| `AttachmentChip.tsx` + status hook | New | 90 |
| `MessageBubble` attachment rendering | Modified | 60 |
| Storage settings + `MyAttachmentsPage` | New | 110 |
| `UploadsPausedBanner`, hooks, strings | New | 60 |
| **Total** | | **~420** |

**6. Steps:** component tests → picker → chip → bubble → storage pages → banner → E2E.

**7. Testing plan:** E2E — two contexts: send PDF + image → recipient sees thumbnail and chip, downloads; request conversation → picker disabled and API 403 (direct call); EICAR upload → "This file was blocked"; storage page shows usage and deleting frees space; paused banner shows with appeal link; axe passes.

**8. Acceptance criteria:** users can attach, see status, download and manage files as decided.

**9. Dependencies:** S02, S03, P2.3 web. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.4-S09 — Web scam warnings and guidance

**1. Identity**
- **Feature:** a `ScamWarning` appears next to flagged messages, posts, comments, project fields and project updates with a link to the guidance; readers can dismiss it per item and tap "Not helpful"; composers show a generic pre-send notice from the shared detector; a scam-safety guidance page is published.
- **Value:** TRS-07 in the UI; plan T6 (warnings part); guidance page.

**2. Traceability:** SRS TRS-07; plan T6; files `ScamWarning.tsx`, `content/help/scam-safety.md`; plan test "the warning is rendered in the post and the message".

**3. Scope**
- **Included:** `ScamWarning` (generic text "Be careful: this mentions payments or money. AyoungVest never asks you to pay for funding." + "Learn how to stay safe" link to `support.scamGuidanceUrl` or the built-in page; dismiss stored per item in browser storage — fails safely; "Not helpful" → `POST /safety/warnings/feedback { targetType, targetId }`; the server maps the item to its rule ids and increments anonymous daily counts, so rules are never revealed (A-12)); rendered in `MessageBubble`, `PostCard`, `CommentItem`, project page fields, project updates; author sees it on their own items; `usePresendNotice(text)` (shared detector, debounced) → generic notice in message, post, comment, project and update composers; sets `presendNoticeShown` on submit; `ScamSafetyPage` (`/help/scam-safety`, public) from `content/help/scam-safety.md` (founder content, placeholder until provided — DoD blocker); `scam_warnings` flag gates rendering and pre-send notices; strings (en; am via P2.11).
- **Excluded:** moderator UI (S07).
- **Edge cases:** dismissed warning reappears if the item's flags change (keyed by item + list version); notice never names the matched phrase.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `ScamWarning.tsx` + dismiss storage | New | 80 |
| Renderer integrations (5 places) | Modified | 70 |
| `usePresendNotice` + composer integrations (5 places) | New/modified | 100 |
| Feedback endpoint (API) | New | 40 |
| `ScamSafetyPage` + markdown loader + route | New | 40 |
| Strings | Modified | 30 |
| **Total** | | **~360** |

**6. Steps:** component tests → warning → integrations → pre-send hook → composers → feedback endpoint → guidance page → E2E.

**7. Testing plan:** warning rendered in post and message (plan); dismiss persists per item; "Not helpful" increments counts without user id; pre-send notice generic and never names the rule; `presendNoticeShown` sent; flag off → no warnings or notices; guidance page reachable without sign-in; axe passes.

**8. Acceptance criteria:** warnings and notices appear exactly as decided and reveal no rules.

**9. Dependencies:** S05, S06, P1.13 (guidance URL setting), P2.1. **Unresolved:** A-12; guidance content from the founder.

**10. DoD:** global DoD + criteria; guidance content published; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S02 ──▶ S03 ──▶ S08
  └────────▶ S07 ◀── S02
S04 (independent, after P2.3)
S05 ──▶ S06 (needs S07 signals) ──▶ S09
```

**Order:** S01, S04, S05 in parallel → S02 → S03 and S07 in parallel → S06 and S08 in parallel → S09.
**Critical path:** S01 → S02 → S07 → S06 → S09.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| NET-11 (attachments) | S01, S02, S03, S08 | 413, 415, 422, signed URL 404, E2E |
| NET-11 (read status) | S04 | live update, reciprocal rule |
| TRS-07 | S05, S06, S09 | plan examples, corpus thresholds, rendering |
| PRJ-15 (support) | S06 | project case |
| SEC-04 | S01, S02, S03 | validation, ClamAV, headers |
| PRIV-01/02 | S07 | erasure, export |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01, S02, S03 |
| T3 | S04 |
| T4 | S05 |
| T5 | S06 |
| T6 | S08, S09 (+ S04 UI) |
| T7 | S07 |

| Plan test | Slice |
|---|---|
| 11 MB → 413; EXE → 415 | S01 |
| Third party can't get signed URL; 6th attachment → 422 | S03 |
| Read status updates live | S04 |
| Plan scam examples; corpus precision | S05 |
| Warning rendered in post and message | S09 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `scamSignals.detect`, `LIST_VERSION`, normalization | S05 | API services, web composers; P2.8 org texts; later content types |
| `risk_flags` shape | S01/S05 | Renderers; P2.6 shares |
| `MalwareScanner` port + ClamAV service | S02 | P1.6 evidence uploads (backlog), P2.8/P3.x uploads |
| `UploadPauseQuery` | S02 | All upload routes (P1.3, P1.6, P2.4, later) |
| `SignalService` + moderation panel | S07 | Later automated signals (P3.x) |
| `ReportService.openSystemCase` usage ("Automated signal") | S02, S06 | Later automated cases |
| Attachment quota (`user_storage_usage`) | S01 | R3 platform-wide quota review |
| `ScamWarning`, `usePresendNotice` | S09 | Later composers/renderers |

**Boundaries / backlog:**
- **P1.6 backlog:** scan evidence uploads with ClamAV.
- **R3 backlog:** platform-wide storage quota review; Afaan Oromoo phrase list (P3.9).
- **P2.6:** shared posts show the original's warning.
- **P2.11:** enable the Amharic list once reviewed (independent of the UI language).

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~440 | Yes |
| S02 | ~430 | Yes |
| S03 | ~400 | Yes |
| S04 | ~320 | Yes |
| S05 | ~420 | Yes |
| S06 | ~470 | Yes |
| S07 | ~440 | Yes |
| S08 | ~420 | Yes |
| S09 | ~360 | Yes |
| **Total** | **~3,700** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-18):**
- D-a: file types and processing incl. safe headers, animated handling, quota counting, no partial delivery.
- D-b: no attachments in requests, enforced server-side (403).
- D-c: ClamAV (paid Render instance, cost documented), 30-min timeout, retry, stored scan results, 3-in-24h upload pause across all uploads with lift/extend/7-day expiry, false-positive cleanup.
- D-d: reciprocal read receipts (default on), no receipts on requests or across blocks, last-read pointer only.
- D-e: 500 MB attachment quota incl. pending, settings usage + manage page, 80% warning, R3 platform-quota backlog.
- D-f: readers' warnings (dismissible), generic pre-send notice, evasion signal, rules never revealed.
- D-g: project low-priority cases; sender repeat (≥ 3 conversations/24 h, config) medium case with ids only; no automatic action.
- D-h: code lists with invented corpus, Amharic folding + Latin-typed Amharic, reviewer gate (English-only fallback), config thresholds, "Not helpful" counts, Afaan Oromoo backlog.
- D-i: `moderation_signals` with audited panel, case-linked retention, erasure and export rules.
- D-j: versioned off-peak re-scan that only updates warnings, with run logs and pause switch.
- D-k: attachment erasure and ZIP export (own files, metadata for received, held listed), 7-day link, 1 per 24 h.

**Assumptions (please confirm or correct):**
- **A-1:** animated GIF/WebP/APNG uploads are **reduced to their first frame** (not rejected), since that's friendlier and you allowed either.
- **A-2:** quota usage is kept in a counter table updated transactionally (and reconciled nightly against the attachments table).
- **A-3:** warning dismissals are stored in browser storage per item (no server record), failing safely; dismissals don't sync across devices.
- **A-4:** attachments uploaded but never sent are purged after 24 hours, freeing quota.
- **A-5:** "Couldn't be checked" files can be retried by the sender at most once per hour per file.
- **A-6:** files ClamAV can't scan (e.g. encrypted PDFs, scanner error) are treated like a timeout — not delivered, retry allowed — and don't count as "blocked" for the pause rule.
- **A-7:** a message may consist only of attachments (empty text allowed when at least one attachment is present).
- **A-8:** `X-Content-Type-Options: nosniff` is set via signed-URL response headers where the storage provider supports it; otherwise downloads go through a small API streaming proxy that sets the headers.
- **A-9:** P2.6 shares of a flagged post display the original's warning.
- **A-10:** deleting an attachment from the "My attachments" page removes it for both parties at any age (it's the uploader's file), unlike message text which follows the 15-minute rule; tell me if attachments should also follow the 15-minute limit.
- **A-11:** the export uses P1.12's existing background export job, 7-day link and rate limit; if P1.12's limit differs from 1 per 24 h, it's aligned to 1 per 24 h.
- **A-12:** "Not helpful" feedback sends the item reference; the server looks up the item's rule ids and increments anonymous daily counts, so the client never learns rule ids.

**Founder actions:** approve ClamAV hosting cost; provide the scam-safety guidance content; find a native-speaker reviewer for the Amharic list (otherwise English only at launch).

**Risks:**
- **R-1:** false positives annoy users; mitigated by dismiss, "Not helpful" counts and thresholds.
- **R-2:** ClamAV outages delay attachments (by design, never delivered unscanned).
- **R-3:** scammers adapt phrasing; mitigated by versioned lists and re-scans.
- **R-4:** the upload pause could hit legitimate users with an infected device; moderators can lift it and false positives remove signals.

**Gaps:** P1.6 evidence scanning (backlog); Afaan Oromoo list (backlog); platform-wide quota (R3 backlog).

**Unresolved questions:** none block S01–S09; A-1 to A-12 open for your confirmation.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every plan task T1–T7 mapped | Yes (§7) |
| Every plan test mapped | Yes (§7) |
| NET-11, TRS-07 covered | Yes |
| Earlier commitments (P1.3, P1.6, P1.11, P1.12, P1.13, P2.1, P2.3) covered | Yes (§1) |
| Your decisions D-a to D-k reflected | Yes |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; groups, admin-editable lists, platform quota excluded |
