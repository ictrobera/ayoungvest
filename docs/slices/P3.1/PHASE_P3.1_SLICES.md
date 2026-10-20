# Phase P3.1 — Android and iOS apps (Capacitor): push, deep links, camera, offline: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §7 "P3.1 — Android and iOS apps (Capacitor)" (tasks T1–T9), §13.3 Q-3, Q-4.
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.12/` (planned, **not built**).
**Slice ID format:** `PP3.1-Sxx`.
**Format:** code slices S01–S07; S08 is a mixed readiness slice (store compliance and release) with owner, pass/fail and evidence.
**Status:** planning only. No code has been written.

---

## 1. Phase P3.1 scope summary

**Objective (from the plan, refined by your decisions):** Android and iOS apps built with Capacitor from the web codebase reach feature parity, with push notifications (privacy-minimal, grouped, quiet hours), verified deep links (security links excluded), camera and gallery uploads with on-device metadata stripping, cached content and a safe outbox when offline, and store approval through staged, crash-monitored releases.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| MOB-01 | "Apps built with Capacitor from the web codebase reach feature parity with the web for all R1 to R3 features." | S01, S08 |
| MOB-02 | "Push notifications (FCM and APNs), deep links to profiles, projects and opportunities, camera and gallery uploads, device safe areas." | S01, S03–S05 |
| MOB-03 | "Cached feed, profile and saved opportunities offline; queue posts and messages to send when the connection returns." | S06, S07 |
| MOB-04 | "Store policies incl. in-app account deletion, UGC moderation and AI disclosures." | S08 |
| MOB-05 | "Android install size stays under 30 MB." | S01, S08 |
| Q-3 / Q-4 | Native session cookies; proxy and sockets | S02 |
| R3 gate | App store approval | S08 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| M0.3 | Manifest assets, service worker, `useOnlineStatus`, `OfflineNotice` reused | S01, S06 |
| P1.1 / P2.5 | Cookie sessions, CSRF origin check, sessions list, Google sign-in (PKCE) via browser + deep link | S02 |
| P1.3 / P2.4 / P2.6 | Upload pipelines (EXIF strip, ClamAV) remain server authority | S05 |
| P1.12 | In-app account deletion reachable | S08 |
| P2.2 | `PushSender` port (no-op) replaced; push column appears when `push_notifications` is on | S03, S04 |
| P2.3 | `clientId` idempotency for messages; socket token flow | S02, S07 |
| P2.7 | Quiet hours apply to push | S03 |
| P1.14 / P2.12 | Lighthouse, Sentry, data inventory, staged gates | S01, S08 |

**Your decisions for this phase (2026-10-19):**

- **Push:** ask permission only after a meaningful action, with an in-app explainer first; never at launch. If denied, don't ask again for 30 days, and then only from Settings. Payloads carry a generic title and the actor's display name/type only ("New message from Hana") — no bodies, post text or other personal data, since payloads pass through Google and Apple; the app fetches details after opening. Setting **"Show names on lock screen"** (default on); when off, pushes say only "New message" or "New activity". **Grouped per conversation or thread** (5 messages → 1 notification). P2.7 quiet hours apply. Per-device list in Settings with "Remove device"; tokens pruned when invalid or unused for 60 days. Push respects P2.2 per-row toggles. FCM and APNs listed as processors in the Privacy Notice and data inventory.
- **Offline cache and outbox:** cache the feed's first 2 pages, own profile, saved opportunities and the last 50 messages of open conversations; max age 7 days; wiped on sign-out, account switch or account deletion. On each sync, remove cached items the user can no longer see (blocks, left conversations, visibility changes, deleted content). Banner "Offline, showing saved content from [time]". Outbox: up to 20 items kept 7 days; each item has an idempotency key so replays never duplicate; replay in order; server-rejected items (validation, rate limit, blocked, moderation) show "Couldn't send" with Edit/Delete — never silently dropped; attachments queue only for messages in active conversations (P2.4 rules on replay).
- **Sessions (Q-3):** cookies via `CapacitorHttp` in the native cookie store, `server.hostname = app.<domain>`, `https` scheme; CSRF origin check accepts the native origin; socket tokens (P2.3); sessions shown as "Android app"/"iOS app". Keychain/Keystore secure storage applies only if the bearer-token fallback is ever used (documented decision). The Google sign-in callback uses **verified App Links / Universal Links only**, never a custom URL scheme. Signing out clears the native cookie store and the offline cache together.
- **Release:** app IDs `com.ayoungvest.app` (**founder confirmation required before the first upload — can't be changed later**); min OS Android 8.0 (API 26), iOS 15; channels internal → closed testing (pilot) → production staged rollout 10% → 50% → 100%; web assets bundled (no remote code loading); signing keys in CI secrets with Play App Signing; Play "Data safety" and App Store privacy labels from the data inventory incl. FCM/APNs; in-app account deletion linked in both store listings; **download size budget ≤ 20 MB** (MOB-05 hard limit < 30 MB install); testing on at least one low-end Android phone (2–3 GB RAM, Android 8–10); `/app/version-check` with a minimum supported version that **only an admin can raise (audited), with a 7-day notice banner before forcing an update, except for security fixes**.
- **Deep links:** profiles, projects, opportunities, organizations, resources, mentorship requests, conversations, notifications and the Google sign-in callback; unknown paths open home; inaccessible content shows the normal "not available" page; email links use the same URLs. **Excluded (always open in the browser):** email verification, password reset, "This wasn't me" links, 2FA reset confirmation, data export downloads and admin routes.
- **Camera and gallery:** ask permission only when the user taps a capture/upload control, with a one-line reason; use the system photo picker where available (no full library access); resize large photos on device (≤ 2048 px) and **strip EXIF/GPS on the device** as well as on the server; no other camera or microphone permissions in this phase; upload progress with cancel, resuming when the connection returns (outbox rules); denied permission explains how to enable it.
- **Parity and quality:** parity checklist generated from the route list and completed manually per release (Android + iOS) with screenshots; Maestro smoke flows on an Android emulator in CI for release branches, **also in Amharic and on a small-screen, low-RAM profile**; iOS smoke on a macOS runner **only for release candidates** (cost); Sentry crash reporting in native builds; **crash-free sessions ≥ 99% on closed testing** before each staged rollout step.

**Out of scope:** SMS/USSD; microphone use (AI voice is a later phase, P3.x); tablet-specific layouts; background sync beyond the outbox; biometric app lock.

**Phase dependants:** P3.10+ (AI disclosures in apps), P3.x AI voice (microphone permission then), R3 gate (store approval).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Shell and build → native auth/networking and version control → push API → push UX → deep links and camera → offline cache → outbox → store release. Web code never imports Capacitor directly (wrappers in `shared/native`). TDD: unit tests for outbox ordering/idempotency and cache pruning; integration tests for push registration authz and post `client_id` dedupe; Maestro smoke flows.

**LOC methodology:** production TS/TSX, native config files (`capacitor.config.ts`, Gradle/Xcode config edits, manifests), workflows and `.well-known` files count; generated native project boilerplate (`npx cap add`), icons/splash assets, tests and Maestro YAML excluded. Estimates only.

---

## 3. Slice overview

| Slice ID | Type | Feature | Dependencies | Estimate | Main deliverable |
|---|---|---|---|---|---|
| PP3.1-S01 | Code | Capacitor shell, build and size budgets | R2 | ~400 LOC | Platforms, icons/splash, bundled assets, min OS, safe areas/status bar, `shared/native/platform.ts`, Sentry native, `mobile.yml` with size checks. |
| PP3.1-S02 | Code | Native sessions, Google sign-in and version control | S01, P2.5, P2.3 | ~450 LOC | CapacitorHttp cookies, native origin CSRF, socket tokens, Google sign-in via verified links, sign-out wipe, version-check with audited minimum and notice banner. |
| PP3.1-S03 | Code | Push delivery (API) | P2.2, P2.7 | ~450 LOC | `push_devices`, registration routes, FCM adapter, minimal payloads, lock-screen names setting, grouping, quiet hours, pruning. |
| PP3.1-S04 | Code | Push UX on device | S01, S03 | ~350 LOC | Permission explainer after meaningful action, 30-day back-off, device list, tap routing, push column in settings. |
| PP3.1-S05 | Code | Deep links and camera/gallery | S01, S02 | ~430 LOC | `.well-known` files with exclusions, link router, email link alignment, camera/picker wrapper, on-device EXIF strip and resize, resumable uploads. |
| PP3.1-S06 | Code | Offline cache | S01 | ~400 LOC | Query persistence for decided items, 7-day max age, visibility pruning on sync, banner with time, wipe rules. |
| PP3.1-S07 | Code | Offline outbox | S06, P2.3 | ~450 LOC | Queued posts/messages with idempotency keys, posts `client_id` migration, ordered replay, failure states, limits, attachment rules. |
| PP3.1-S08 | Mixed | Store compliance, parity and release | S01–S07 | ~100 LOC + ~8–12 pd | Data safety/privacy labels, listings with deletion link, parity checklist, Maestro (en/am, low-end), low-end device test, staged rollout with crash-free gate, approvals. |

---

## 4. Code slices

### PP3.1-S01 — Capacitor shell, build and size budgets

**1. Identity**
- **Feature:** Capacitor 7 Android and iOS projects inside `apps/web`, built from the same Vite build with bundled assets; icons and splash; min OS versions; safe areas and status bar; platform wrapper; Sentry crash reporting for native builds; CI builds an AAB/APK and fails on size budgets.
- **Value:** MOB-01, MOB-02 (safe areas), MOB-05; plan T1, T6, T8.

**2. Traceability:** SRS MOB-01, MOB-02, MOB-05; plan T1, T6, T8.

**3. Scope**
- **Included:** `capacitor.config.ts` (`appId` from env pending founder confirmation, `webDir: dist`, `server.hostname: app.<domain>`, `androidScheme: 'https'`, no `server.url` — bundled only); `npx cap add android ios` (boilerplate not counted); `minSdkVersion 26`, iOS deployment target 15; icons/splash from M0.4 assets (`@capacitor/assets`); `shared/native/platform.ts` (`isNative`, `platform`, `appVersion`); `@capacitor/status-bar` + CSS `env(safe-area-inset-*)` in layouts; `@sentry/capacitor` init for native (release + dist tags, PII scrubbing as in M0.2); `.github/workflows/mobile.yml` (build web → `cap sync` → Gradle release AAB/APK; size check: APK < 30 MB hard fail, download size estimate ≤ 20 MB warning-as-fail — A-1; iOS build only on release candidates); `docs/mobile/release.md` skeleton; minimal plugin list documented.
- **Excluded:** push, links, camera, offline (later slices).
- **Edge cases:** notch/cutout devices; Android back button → router back (wrapper).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `capacitor.config.ts`, native config edits (Gradle, Info.plist, manifest) | New/modified | 120 |
| `shared/native/platform.ts`, back-button handling | New | 60 |
| Safe areas + status bar | Modified | 60 |
| Sentry native init | New | 40 |
| `mobile.yml` with size checks | New | 120 |
| **Total** | | **~400** |

**6. Steps:** config → platforms → assets → safe areas → Sentry → CI size checks.

**7. Testing plan:** CI builds; size check fails on a planted large asset; app launches on emulator with safe areas correct; Sentry test crash received (staging DSN); no remote URL in config (unit check).

**8. Acceptance criteria:** apps build reproducibly from the web code within size budgets.

**9. Dependencies:** R2, PM0.4-S21 (accounts, app IDs). **Unresolved:** A-1.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.1-S02 — Native sessions, Google sign-in and version control

**1. Identity**
- **Feature:** the app uses cookie sessions through `CapacitorHttp` with the native cookie store and a same-site origin; CSRF accepts the native origin; sockets use the P2.3 token flow; Google sign-in runs in the system browser and returns through verified App/Universal Links; signing out wipes cookies and the offline cache; a version check enforces an admin-controlled minimum version with a 7-day notice.
- **Value:** Q-3/Q-4; plan T2; your release decision.

**2. Traceability:** SRS MOB-01, SEC-01; plan T2; Q-3, Q-4; P2.5 D-005.

**3. Scope**
- **Included:** `CapacitorHttp` enabled (patches fetch); API CSRF/origin allow-list adds `https://app.<domain>` native origin (config); `sessions.client_kind` `{ web, android, ios }` set from a signed header added by the native wrapper (A-2) → shown in the P2.5 sessions list; socket connection uses the P2.3 token endpoint (no change) with the native origin allowed; Google sign-in: `@capacitor/browser` opens `/auth/google/start?client=native&redirectTo=…`; the callback lands on a verified link `https://app.<domain>/auth/google/native-callback` handled by the app (`appUrlOpen`) which completes the session exchange via a one-time code (PKCE state from P2.5 bound to the native flow; never a custom scheme); sign-out: API sign-out + `CapacitorCookies.clearAllCookies()` + offline cache wipe (S06 hook); version control: `GET /app/version-check?platform=&version=` → `{ status: ok | notice | required, minVersion, noticeUntil?, reason }`; `PUT /admin/app/min-version { platform, version, securityFix: boolean, reason }` (admin + reauth, audited) → non-security raises set `noticeUntil = now + 7 days` before enforcement; security fixes enforce immediately; app shows a non-blocking banner during notice and a blocking "Please update" screen when required (store link).
- **Excluded:** push (S03/S04).
- **Edge cases:** cookies blocked by WebView → documented fallback decision (bearer tokens with Keychain/Keystore) not built unless needed (A-3); offline at launch → version check skipped, retried later.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| CapacitorHttp + origin config + client kind | Modified/new | 80 |
| Native Google sign-in flow (browser + callback + exchange) | New | 140 |
| Sign-out wipe | New | 40 |
| Version-check API + admin route + audit | New | 100 |
| Update banner/screen + wrapper | New | 90 |
| **Total** | | **~450** |

**6. Steps:** origin tests → HTTP config → sessions kind → Google native flow tests (fake provider) → sign-out → version check.

**7. Testing plan:** API accepts native origin, rejects others; sessions list shows "Android app"; Google sign-in completes via verified link (fake provider in test env); custom scheme rejected; sign-out clears cookies and cache; version check states; admin raise audited with 7-day notice; security fix immediate; blocking screen when required.

**8. Acceptance criteria:** native auth is secure and same-site; outdated apps are handled as decided.

**9. Dependencies:** S01, S06 (wipe hook), P2.5, P2.3, P1.1. **Unresolved:** A-2, A-3.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.1-S03 — Push delivery (API)

**1. Identity**
- **Feature:** devices register push tokens; the FCM adapter (Android and iOS via APNs key in Firebase) replaces the no-op `PushSender`; payloads are minimal and respect "Show names on lock screen"; pushes are grouped per conversation or thread; quiet hours and P2.2 per-row push toggles apply; invalid and stale tokens are pruned.
- **Value:** MOB-02 push; plan T3 (API part).

**2. Traceability:** SRS MOB-02, NOT-02 (push channel); plan T3; P2.2 `PushSender`; P2.7 quiet hours.

**3. Scope**
- **Included:** migration `p3_1_mobile` (`push_devices`: `id`, `user_id`, `platform`, `token` UNIQUE, `created_at`, `last_seen_at`; `posts.client_id` (S07)); `POST /me/push-devices { platform, token }` (auth; upsert; one token belongs to one user — re-registration moves it), `DELETE /me/push-devices/:id`, `GET /me/push-devices` (platform, created, last seen); `user_preferences.settings.push.showNamesOnLockScreen` (default true); `FcmPushSender` (`firebase-admin`): builds payload `{ title, body, data: { href, notificationId, group } }` where body is "New message from <name>"/"<name> commented" or generic "New message"/"New activity" when names are off; never includes bodies or other personal data; Android `tag`/collapse key and iOS `thread-id` = group (conversation id or target id) so updates replace grouped notifications; quiet hours: P2.7 config — non-urgent pushes during quiet hours deferred to 07:00, urgent per P2.7 rules; respects P2.2 resolved `push` per row and the `push_notifications` flag; pruning: FCM `registration-token-not-registered` → delete; job deletes tokens with `last_seen_at` older than 60 days; app pings `last_seen_at` on launch; data inventory + Privacy Notice items (FCM/APNs processors).
- **Excluded:** on-device UX (S04).
- **Edge cases:** user with several devices → send to all; account deletion → tokens deleted (privacy adapter).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Migration + classification | New | 30 |
| Device routes + service | New | 90 |
| `FcmPushSender` (payload builder, grouping, errors) | New | 140 |
| Quiet-hours deferral + preference checks | Modified | 80 |
| Pruning job + privacy adapter | New | 60 |
| Setting field + config | Modified | 50 |
| **Total** | | **~450** |

**6. Steps:** payload tests → sender (mocked firebase-admin) → device routes → deferral → pruning → privacy.

**7. Testing plan:** device registration authz (another user can't delete my device); payload never contains message text (snapshot test); names-off variant; grouping keys stable per conversation; quiet hours defer non-urgent; push off per row → none; invalid token deleted; 60-day pruning; account deletion removes tokens.

**8. Acceptance criteria:** pushes are delivered minimal, grouped and policy-compliant.

**9. Dependencies:** P2.2, P2.7, P2.1 (`push_notifications`), PM0.4-S21 (Firebase). **Unresolved:** none.

**10. DoD:** global DoD + criteria; push delivered on both platforms (S08 verification); actual LOC recorded.

---

### PP3.1-S04 — Push UX on device

**1. Identity**
- **Feature:** after a meaningful action the app explains push and then asks for permission; a denial isn't re-asked for 30 days (then only from Settings); tapping a notification opens the right screen; Settings shows registered devices, the "Show names on lock screen" toggle and the push column in notification settings once push is on.
- **Value:** MOB-02 push UX; plan T3 (UX part).

**2. Traceability:** SRS MOB-02, NOT-02; plan T3.

**3. Scope**
- **Included:** `shared/native/push.ts` (`@capacitor/push-notifications` wrapper: permission state, register, token refresh → S03 API, listeners); `PushExplainerSheet` shown once after the first meaningful action (P2.12 meaningful-action list on the client: message sent, opportunity saved, post created, connection requested, mentorship request) — "Allow" triggers the OS prompt; denial stored with date → no prompt for 30 days; afterwards only a Settings button; foreground notifications shown as in-app toasts; tap → `data.href` routed (S05 router); Settings: devices list with "Remove device", lock-screen names toggle; P2.2 settings push column visible when native and `push_notifications` on; strings.
- **Excluded:** API (S03).
- **Edge cases:** permission revoked in OS settings → app detects on resume and updates state; web (non-native) never shows push UI.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `shared/native/push.ts` | New | 100 |
| `PushExplainerSheet` + trigger logic + back-off | New | 90 |
| Notification tap/foreground handling | New | 50 |
| Settings: devices, toggle, push column | Modified/new | 80 |
| Strings | Modified | 30 |
| **Total** | | **~350** |

**6. Steps:** wrapper tests (mock plugin) → explainer → back-off → tap routing → settings.

**7. Testing plan:** explainer not shown at launch; shown after first meaningful action; denial → no prompt for 30 days (fake clock); tap opens the conversation; toggle changes payload variant (with S03); device removal works; Maestro push-registration mock flow.

**8. Acceptance criteria:** permission requests are respectful and pushes open the right place.

**9. Dependencies:** S01, S03, S05 (router). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.1-S05 — Deep links and camera/gallery

**1. Identity**
- **Feature:** verified App Links and Universal Links open the app for public and user pages (with security and one-time links excluded so they always open in the browser); the app routes incoming links; capture and upload controls use the camera or system picker with permission at use, on-device resize and EXIF/GPS stripping, and progress with cancel/resume.
- **Value:** MOB-02 deep links and camera; plan T4, T5.

**2. Traceability:** SRS MOB-02, PRIV-01; plan T4, T5.

**3. Scope**
- **Included:** `public/.well-known/assetlinks.json` (package + SHA-256 signing cert fingerprints from Play App Signing) and `apple-app-site-association` (`applinks.details[].components` including `/u/*`, `/projects/*`, `/opportunities/*`, `/organizations/*`, `/resources/*`, `/mentorship/*`, `/messages/*`, `/notifications`, `/auth/google/native-callback`, and **exclusions** `NOT /auth/verify*`, `NOT /auth/reset*`, `NOT /auth/undo*` ("This wasn't me" links), `NOT /mfa/reset*`, `NOT /exports/*`, `NOT /admin*`); Android intent filters mirror the same include/exclude rules; Vercel serves both files with correct content types; `shared/native/deep-links.ts` (`appUrlOpen` → router; unknown → home); email templates already use canonical URLs (verified); `shared/native/camera.ts` (`@capacitor/camera` with `source: Prompt`, system picker via `pickImages` where supported, permission requested on tap with a one-line rationale, denied → instructions); on-device processing: canvas resize to ≤ 2048 px and re-encode (drops EXIF/GPS), for documents no change (server handles); uploads use XHR with progress and cancel; on connection loss uploads pause and resume via the outbox (S07 contract); `AvatarUploader`, `MediaManager`, composers, attachment picker use the wrapper when native.
- **Excluded:** microphone; video capture.
- **Edge cases:** link to a resource the user can't see → normal "not available" page; link opened while another account is signed in → normal access rules; security links excluded keep working in the browser without the app.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `.well-known` files + intent filters + Vercel headers | New/modified | 90 |
| `deep-links.ts` + router integration | New | 60 |
| `camera.ts` (capture/picker/permissions) | New | 100 |
| On-device resize + EXIF strip | New | 70 |
| Upload progress/cancel/resume integration | Modified | 80 |
| Component integrations + strings | Modified | 30 |
| **Total** | | **~430** |

**6. Steps:** AASA/assetlinks validation tests → link router → camera wrapper → processing tests (EXIF fixture) → upload resume → integrations.

**7. Testing plan:** AASA/assetlinks validators pass; excluded paths not claimed (unit test on the generated files); app opens a project link (Maestro); verification/reset links open in the browser; photo from camera uploaded with no EXIF/GPS (inspect on device output and server); permission asked only on tap; upload cancel and resume after reconnect.

**8. Acceptance criteria:** links open the app safely and uploads are private and resilient.

**9. Dependencies:** S01, S02, S07 (resume contract), P1.3, P2.4, P2.6. **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.1-S06 — Offline cache

**1. Identity**
- **Feature:** selected data (feed first 2 pages, own profile, saved opportunities, last 50 messages of open conversations) persists on the device for up to 7 days and is shown offline with a timestamped banner; every sync removes items the user can no longer see; the cache is wiped on sign-out, account switch or deletion.
- **Value:** MOB-03 cache; plan T7 (cache part).

**2. Traceability:** SRS MOB-03, PRIV-01, SRS 2.3; plan T7; M0.3 G-5.

**3. Scope**
- **Included:** `shared/offline/persist.ts` — TanStack Query `persistQueryClient` with an IndexedDB persister (`idb-keyval`), `maxAge` 7 days, `dehydrateOptions.shouldDehydrateQuery` allow-list (`['feed', page ≤ 2]`, `['me','profile']`, `['opportunities','saved']`, `['messages', conversationId]` limited to last 50 and only conversations opened in the last 7 days), cache key namespaced by user id; **pruning on sync**: after reconnect/refresh, cached entries not present in fresh responses are removed; handlers for realtime/P2.3 events (`conversation:updated` left/hidden), P1.5 block events (client-side via session refresh) and 404/410 on detail refetch remove items; `OfflineBanner` "Offline, showing saved content from [time]" (extends M0.3 `OfflineNotice`); wipe API `clearOfflineData()` called on sign-out, account switch and account deletion (S02 hook); **context rules (A-4):** native apps and the installed PWA cache all decided items; in a **regular browser tab** only the feed, saved opportunities and own profile are cached unless the user ticked **"This is my personal device"** at sign-in (stored per session; then messages are cached too); wipe rules identical everywhere; `isInstalledPwa()`/`isNative()` detection in `shared/native/platform.ts`; P1.1 sign-in form gains the checkbox (default off).
- **Excluded:** outbox (S07).
- **Edge cases:** storage quota exceeded → drop oldest entries; corrupted store → clear and continue.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `persist.ts` (allow-list, limits, namespacing) | New | 130 |
| Pruning on sync + event handlers | New | 120 |
| `OfflineBanner` | Modified/new | 50 |
| Wipe hooks | New | 50 |
| Network wrapper (`shared/native/network.ts`) | New | 50 |
| **Total** | | **~400** |

**6. Steps:** persistence tests (fake IndexedDB) → allow-list → pruning tests → banner → wipe.

**7. Testing plan:** offline after browsing → feed, profile, saved, open conversations shown with banner time; non-listed data not persisted; entry older than 7 days discarded; after a block, the blocked user's posts/messages are removed at next sync; left conversation removed; sign-out wipes everything; account switch shows no previous user data; in a regular browser tab without "This is my personal device", messages aren't cached (feed, profile, saved only); with it ticked, messages are cached.

**8. Acceptance criteria:** offline reading works within the decided limits without exposing data the user can no longer see.

**9. Dependencies:** S01, M0.3, P2.3. **Unresolved:** A-4.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP3.1-S07 — Offline outbox

**1. Identity**
- **Feature:** posts and messages written offline are queued with idempotency keys and replayed in order when the connection returns; posts gain `client_id` dedupe; attachments queue only for active conversations; server rejections show "Couldn't send" with Edit/Delete; limits of 20 items and 7 days.
- **Value:** MOB-03 queue; plan T7 (outbox, post `client_id`).

**2. Traceability:** SRS MOB-03; plan T7; tests "outbox replay ordering and idempotency", "posts `client_id` dedupe".

**3. Scope**
- **Included:** migration: `posts.client_id` + UNIQUE (`author_id`, `client_id`); `POST /posts` accepts `clientId` and returns the existing post on duplicate (P2.3 pattern); `shared/offline/outbox.ts` (IndexedDB store: `{ id (idempotency key = clientId), kind: 'post' | 'message', payload, attachments[], createdAt, status: queued | sending | failed, error? }`; max 20 → new items refused with a message; items older than 7 days → `failed` "Expired"; replay strictly in creation order per kind/conversation; on network error retry with backoff; on 4xx (validation, 429, blocked, moderation, attachments not allowed in request) → `failed` with reason; attachments uploaded first on replay (P2.4 flow; only for active conversations, else the item fails with the P2.4 message); UI: queued items shown inline with "Sending when online", failed with "Couldn't send" + Edit/Delete, and listed in an "Outbox" view until sent so the user can delete them before leaving a shared computer; **items are bound to the user and session that created them and never send after sign-out or an account switch** (wiped with the offline cache, S06); **in a regular browser tab** queued posts work for everyone, while queued messages (and their attachments) are stored only if "This is my personal device" was ticked (A-4).
- **Excluded:** comments, likes, other actions offline (A-5).
- **Edge cases:** app killed mid-replay → item stays `sending` and retries with the same key (server dedupes); rate limit on replay → items stay queued after a 429 with retry-after, then fail after 7 days.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Migration + post service `clientId` | Modified | 50 |
| `outbox.ts` (store, replay, retries, limits) | New | 170 |
| Attachment replay integration | New | 70 |
| Composer + thread UI states | Modified | 110 |
| Wipe integration + strings | Modified | 50 |
| **Total** | | **~450** |

**6. Steps:** dedupe integration test → migration/service → outbox unit tests (ordering, idempotency, failures) → attachment replay → UI states.

**7. Testing plan:** unit — replay order preserved; same key replayed twice → one post/message; 21st item refused; 8-day-old item expires; 4xx → failed with reason, not dropped; queued items never send after sign-out or account switch; browser tab without the personal-device box → message queuing refused with "You're offline", posts still queue; integration — posts `client_id` dedupe; Maestro — offline → cached feed → post queued → online → posted once.

**8. Acceptance criteria:** queued posts and messages are delivered exactly once or clearly marked as failed.

**9. Dependencies:** S06, P2.3, P2.4, P1.8. **Unresolved:** A-5.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

## 5. Readiness slice

### PP3.1-S08 — Store compliance, parity and release (mixed)

- **Deliverables:**
  - Play "Data safety" form and App Store privacy nutrition labels prepared from the data inventory (P1.14/P2.12), including FCM/APNs and Sentry; `docs/mobile/store-listings.md` with descriptions, screenshots (en, am), age rating, support URL, privacy policy URL and the **in-app account deletion link** (P1.12) in both listings; UGC moderation statement (report/block since R1); AI disclosure note (applies once P3.10 ships).
  - `docs/mobile/parity-checklist.md` generated from the route list (script, ~60 LOC) and completed per release for Android and iOS with screenshots.
  - Maestro smoke flows (tooling): sign in, feed, deep link, avatar photo (emulator mock), offline post queued → sent once, push registration mock; runs on Android emulator in CI for release branches, **also in Amharic and a small-screen, low-RAM profile**; iOS smoke on macOS runner **for release candidates only**.
  - Manual test on at least one low-end Android phone (2–3 GB RAM, Android 8–10).
  - Release pipeline: internal → closed testing (pilot) → production staged rollout 10% → 50% → 100%, each step requiring **crash-free sessions ≥ 99%** on the previous channel (Sentry); Play App Signing; App Store Connect TestFlight; `docs/mobile/release.md` checklist incl. minimum-version policy (S02).
  - Push delivery verified on both platforms (DoD).
- **Code (~100 LOC):** parity checklist generator, Maestro workflow wiring, release-step crash-rate check script.
- **Owner:** Founder (accounts, listings, app IDs), Technical lead (builds, compliance forms), Designer (store assets), Developer (fixes).
- **Effort (estimate):** ~8–12 pd plus store review time.
- **Pass/fail:** **pass** = both apps approved in the stores (R3 gate item), APK < 30 MB and download ≤ 20 MB, push delivered on both platforms, parity checklist complete, Maestro green (en, am, low-end), crash-free ≥ 99% before each rollout step. **Fail** = any item missing → no production rollout.
- **Evidence:** `docs/mobile/release.md`, `docs/mobile/parity-checklist.md`, `docs/launch/r3/mobile.md`.
- **Dependencies:** S01–S07; PM0.4-S21 (store accounts, Firebase, app ID confirmation).

---

## 6. Dependency graph and order

```
S01 ──▶ S02 ──┐
  ├──▶ S06 ──▶ S07 ──┐
  ├──▶ S05 ◀── S02   ├──▶ S08
S03 ──▶ S04 ─────────┘
```

**Order:** S01 and S03 in parallel → S02, S06, S04 → S05, S07 → S08.
**Critical path:** S01 → S06 → S07 → S08.

---

## 7. Traceability matrix

| Requirement | Slice(s) | Tests / evidence |
|---|---|---|
| MOB-01 | S01, S08 | builds, parity checklist, Maestro |
| MOB-02 | S01, S03, S04, S05 | push on both platforms, deep links, camera, safe areas |
| MOB-03 | S06, S07 | offline cache, outbox once-only |
| MOB-04 | S08 | data safety, deletion link, UGC, AI disclosures |
| MOB-05 | S01, S08 | size checks |
| Q-3 / Q-4 | S02 | cookies, native origin, sockets |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S02 |
| T3 | S03, S04 |
| T4 | S05 |
| T5 | S05 |
| T6 | S01 |
| T7 | S06, S07 |
| T8 | S01 |
| T9 | S08 |

| Plan test | Slice |
|---|---|
| Outbox replay ordering and idempotency | S07 |
| Posts `client_id` dedupe; push registration authz | S07, S03 |
| Maestro smoke flow | S08 |
| Manual parity checklist | S08 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `shared/native/*` wrappers | S01–S06 | All later native features |
| Version-check + admin minimum version | S02 | All future releases |
| `FcmPushSender`, payload rules, grouping | S03 | Later notification types |
| Offline persistence allow-list and pruning | S06 | Later offline-capable views |
| Outbox with idempotency keys | S07 | Later offline actions |
| Deep-link include/exclude rules | S05 | New public routes must be added deliberately |

**Boundaries:**
- **P3.10+:** AI disclosures and consent screens must render in the apps; store listings updated.
- **Later AI voice phase:** microphone permission requested only then, at use.
- **New security/one-time links** must be added to the deep-link exclusion list.

---

## 9. Budget summary

| Slice | Type | Estimate |
|---|---|---|
| S01 | Code | ~400 LOC |
| S02 | Code | ~450 LOC |
| S03 | Code | ~450 LOC |
| S04 | Code | ~350 LOC |
| S05 | Code | ~430 LOC |
| S06 | Code | ~400 LOC |
| S07 | Code | ~450 LOC |
| S08 | Mixed | ~100 LOC + ~8–12 pd |
| **Totals** | | **~3,030 production LOC; ~8–12 pd** + store review |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: push permission after a meaningful action, minimal payloads (display name only), lock-screen names toggle, 30-day re-ask back-off, grouping, quiet hours, device management, FCM/APNs as processors.
- D-b: offline cache scope and 7-day limit, visibility pruning, timestamped banner, wipe rules; outbox limits, idempotency keys, ordered replay, visible failures, attachment rules.
- D-c: cookie sessions via CapacitorHttp; secure storage only for a future bearer fallback; verified links for the Google callback; sign-out wipes cookies and cache.
- D-d: release channels, min OS, bundled assets, store forms incl. FCM/APNs, deletion link in listings, ≤ 20 MB download, low-end device test, admin-controlled minimum version with 7-day notice (security exception), app IDs need founder confirmation.
- D-e: deep links for public and user pages; security and one-time links excluded.
- D-f: camera/picker permission at use, on-device resize and EXIF/GPS strip, no other camera/mic permissions, resumable uploads.
- D-g: parity checklist, Maestro (en, am, low-end) on Android CI, iOS on release candidates only, Sentry native, crash-free ≥ 99% per rollout step.

**Decision log rows added to `IMPLEMENTATION_PLAN.md` §13.4:** D-045 to D-048 (Q-3 marked resolved). **M0.4:** PM0.4-S21 (store accounts, Firebase project, app ID confirmation).

**Assumptions (please confirm or correct):**
- **A-1 (confirmed):** CI measures the estimated download size from the AAB (`bundletool get-size`); over 20 MB fails the release build, like the 30 MB APK limit.
- **A-2 (confirmed):** the platform header is display-only for the sessions list and never used for security decisions.
- **A-3 (confirmed):** the bearer-token fallback is documented, not built; trigger recorded in the decision log (D-047): cookies failing in store review or WebView testing.
- **A-4 (corrected):** native apps and the installed PWA use the full cache and outbox; in a regular browser tab only the feed, saved opportunities and own profile are cached, and only posts are queued, unless the user ticked "This is my personal device" at sign-in (then messages are cached and queued too); queued items never send after sign-out or account switch and stay visible in the outbox until sent; wipe rules identical everywhere.
- **A-5 (confirmed):** only new posts and messages are queued offline; other actions show "You're offline".

**Founder actions:** confirm app IDs before the first upload; Apple Developer and Google Play accounts; Firebase project with the APNs key (PM0.4-S21); store listing texts and screenshots; low-end test device.

**Risks:**
- **R-1:** store review rejections (UGC, AI, deletion); mitigated by compliance prep and staged channels.
- **R-2:** cookie handling differences in iOS WebView; fallback documented (A-3).
- **R-3:** macOS runner cost; iOS smoke limited to release candidates.
- **R-4:** low-end devices and large caches; strict cache limits and size budgets.

**Gaps:** SMS/USSD (not planned); microphone features (later AI voice phase).

**Unresolved questions:** none. A-1 to A-5 resolved on 2026-10-19.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Plan tasks T1–T9 mapped | Yes (§7) |
| Plan tests mapped | Yes (§7) |
| MOB-01 – MOB-05, Q-3, Q-4 covered | Yes |
| Earlier commitments (M0.3, P1.1, P1.3, P1.12, P2.2–P2.7, P2.12) covered | Yes (§1) |
| Your decisions D-a to D-g reflected | Yes |
| Decision log and M0.4 updated | Yes (D-045 – D-048; PM0.4-S21) |
| Code slices 300–500 LOC; mixed slice has owner, pass/fail, evidence | Yes |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; SMS, microphone, tablets excluded |
