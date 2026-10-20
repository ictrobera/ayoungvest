# Phase P2.5 — Google sign-in: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §6 "P2.5 — Google sign-in" (tasks T1–T6), §13.3 Q-18 (account linking).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/` – `P1.14/`, `P2.1/` – `P2.4/` (planned, **not built**; their slice specs are the baseline).
**Slice ID format:** `PP2.5-Sxx`.
**Status:** planning only. No code has been written.

---

## 1. Phase P2.5 scope summary

**Objective (from the plan, refined by your decisions):** users can optionally sign up or sign in with Google (OIDC code flow with PKCE). Existing accounts link only after a password confirmation; unverified look-alike accounts are claimed safely; new users accept the legal documents before their session becomes active; Google-only users re-authenticate with a Google re-prompt; users can set a password, unlink Google and see their active sessions; deleted banned accounts can't come back through Google or email sign-up.

**Requirements covered:**

| ID | SRS text | Covered by |
|---|---|---|
| ACC-06 | "The system shall offer optional sign-in with Google." | S01–S06 |
| SI-01 / SI-02 | In-house auth; "optional Google sign-in" | S01, S02 |
| TRS-08 | Legal acceptance before use | S03 |
| ACC-04 | Lockout rules (password-confirm link step) | S02 |
| TRS-02/TRS-05 (support) | Suspended/banned users blocked; ban list | S02, S05 |
| PRIV-01, PRIV-02 | Minimal Google data; export/erasure | S01, S05 |

**Commitments from earlier phases (all covered):**

| From | Commitment | Slice |
|---|---|---|
| P1.1 | `password_hash` nullable; `normalizeEmail`, `validatePassword`, `LOCKOUT`, `AttemptCounter`; reauth "P2.5 adds another method"; consents and age confirmation at sign-up | S02–S04 |
| P1.11 | Restricted-account page (reason, appeal link) | S02 |
| P1.12 | `pending_deletion` cancel flow; export/erase adapters (coverage test) | S02, S05 |
| P2.1 | Google sign-up honours `google_sign_in` **and** `signups`; sign-in of linked users honours only `google_sign_in` | S02, S06 |
| P2.2 | Peppered-hash pattern (suppression list) | S05 |
| P1.14 | Authz matrix entries; CSP (Google endpoints are redirects only) | S01, S06 |

**Your decisions for this phase (2026-10-19):**

- **Linking an existing account (Q-18):** a Google sign-in whose verified email matches an existing verified account with no Google link shows "An account with this email exists — enter your AyoungVest password to link Google". The password step uses the P1.1 lockout rules; if the account has 2FA (later), it's required too. After success: link and sign in; email a "Google was linked" notice with a "This wasn't me" link that unlinks and revokes sessions; audit `google_linked`. Forgot password → reset flow first. **Links are stored by Google's stable `sub`, never by email**; emails are compared after normalization (lowercase, trimmed).
- **Unverified look-alike account (pre-account hijacking):** the verified Google identity wins. The unverified account is claimed: user ID kept; **profile fields, avatar and onboarding answers cleared** and the user goes through onboarding again; email marked verified; old password removed; all sessions and pending verification/reset tokens revoked; audit `unverified_account_claimed_via_google`; notice email "Your AyoungVest account was set up with Google sign-in"; legal step if not yet accepted.
- **Reauth for Google-only users:** redirect to Google with `prompt=login` and `max_age=0`; the returned `sub` must match the linked Google ID (a different Google account fails with an error, no reauth); tokens without `auth_time` are rejected; state, nonce and PKCE validated as in sign-in; a fresh `auth_time` gives the P1.1 10-minute recent-auth window. If the re-prompt fails or is cancelled, the sensitive action is cancelled (no fallback). "Set a password" is offered in Settings. Reauth success and failure are audited.
- **Google data:** scopes `openid email profile`; store only `sub` and email in `oauth_accounts`; prefill the display name (validated like typed names, editable in onboarding); no photo import; **no access or refresh tokens stored** — the ID token is used at sign-in and discarded; Google's locale is ignored (language default from the browser, P1.3). The Privacy Notice states exactly what's used (ID, email, name).
- **Staff:** staff may link Google, but a password must stay set; granting a staff role to a Google-only user is blocked until they set one. **For admin and moderator actions, reauth must use the password**; Google reauth is accepted only for the staff member's own non-staff actions. Unlinking the password on staff accounts is blocked (there's no password removal for staff). Removing a staff role doesn't remove the password. **Backlog / P2.12 gate item: require TOTP 2FA for all staff before the R2 pilot launch.**
- **Set password (Google-only users):** requires a recent Google reauth, then a password with exactly the P1.1 sign-up rules; notice email "A password was added to your account" with a "This wasn't me" link that removes the new password, revokes all sessions and prompts a Google re-sign-in; optional "Sign out other devices" checkbox; rate limit 5 password changes per 24 h; audit `password_set`.
- **New Google users:** both kill switches checked **on the server in the callback**: `signups` or `google_sign_in` off → friendly "Sign-ups are paused" page (linked users still sign in while `google_sign_in` is on). A new user gets a session with `pending_legal`; every route except legal acceptance, sign-out and the legal documents returns 403 `LEGAL_ACCEPTANCE_REQUIRED`. The legal step has the same age confirmation and consent items as P1.1 sign-up, then onboarding (P1.3). Pending accounts are invisible (not searchable, no profile, no notifications). Accounts not accepted within 7 days are purged by a daily job (audit records only a count); the purge removes the Google link so the person can sign up again.
- **Account states:** same as password sign-in — suspended/banned → 403 with the P1.11 reason and appeal link; `pending_deletion` → the P1.12 cancel-deletion flow; deleted → link gone, treated as new sign-up. State-blocked Google sign-ins are audited.
- **Ban list:** when a banned account is deleted, its Google `sub` and email are kept only as peppered HMAC hashes in `banned_identities` (server-side pepper like P2.2). For the ban check only, emails are normalized aggressively: lowercase, strip `+tag`, remove dots for `gmail.com`/`googlemail.com` (stored account emails unchanged). Checked on email sign-up (P1.1), Google sign-up, Google linking and email change (when that feature exists). A match gets the neutral "account unavailable" 403 with an appeal link. Retention follows the P1.11 moderation-record retention (3 years, pending counsel). Admins can remove an entry after a successful appeal (audited). If the pepper is rotated, entries are handled per A-4. Matches are audited as a count + reason code, no raw email. Privacy Notice, data inventory and counsel review updated.
- **Email drift:** sign-in matches only by `sub`. `oauth_accounts.email` is updated on each sign-in **for display only** (validated, never used for sign-in matching, resets or notifications); no audit event for these updates. The AyoungVest account email never changes automatically. Settings shows "Google: name@gmail.com".
- **Privacy and redirects:** export — linked provider, Google email, linked date, and the sessions list (method, device, dates). Erasure deletes `oauth_accounts` rows (the hashed ban-list entry, if any, remains). `redirectTo` is decoded and normalized, then must be a same-origin relative path from an allow-list (reject `//`, encoded `//`, backslashes and schemes) — otherwise `/home`. The state cookie (10 minutes) is bound to the PKCE verifier and nonce and is **single-use**. Audit events: `google_linked`, `google_unlinked`, `google_sign_in_failed` (reason code only, logging rate-limited per IP). Successful sign-ins appear in the sessions list, not the audit log.
- **Sessions list (new):** Settings → Security lists active sessions newest first: sign-in method (password/Google), approximate device (parsed user agent), created and last-active time, "this device". Each can be signed out individually (audited `session_revoked`, no reauth needed); signing out the current device asks for confirmation; "Sign out everywhere else" stays one button and follows P1.1 rules. Expired sessions are purged on the existing schedule.
- **Unlink:** Settings shows linked sign-in methods; Unlink is allowed only if a password remains set (audit `google_unlinked`).

**Out of scope:** other providers; Capacitor/mobile handling (P3.1, §13.3 Q-3); staff 2FA (backlog, P2.12 gate item); an email-change feature (not built yet — the ban check hook is ready for it).

**Phase dependants:** P3.1 (mobile Google sign-in), P2.12 (staff 2FA gate item, enabling `google_sign_in` for the pilot), any future email-change feature (ban check).

---

## 2. Decomposition principles and methodology

**Principles:** one cohesive capability per slice at 300–500 production LOC. Provider adapter and flow security → callback decision service → pending-legal gate and lifecycle emails → reauth/set-password/unlink → ban list, privacy and sessions → web. TDD with a fake OIDC provider (configurable `sub`, `email_verified`, `auth_time`, failures) in unit/integration tests and the E2E environment; `[SEC-01]` on every route; security-focused tests for state/nonce/PKCE reuse and redirect validation.

**LOC methodology:** unchanged — production TS/TSX, `schema.prisma`, translation JSON and email templates count; tests, fake provider, fixtures, generated SQL and docs excluded. Estimates only.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Est. LOC | Main deliverable |
|---|---|---|---|---|
| PP2.5-S01 | OIDC provider adapter, flow state and data model | P1.1, P2.1 | ~400 | Migration; `OAuthProvider` port, Google adapter (`openid-client`), fake; single-use state cookie bound to PKCE/nonce; `redirectTo` validation; start route. |
| PP2.5-S02 | Callback decision service | S01, S05 (ban check) | ~480 | Linked sign-in, password-confirm linking, unverified claim, new pending user; kill switches; account states; audit and failure logging. |
| PP2.5-S03 | Pending-legal gate, notices and abandoned purge | S02, P1.1 | ~380 | `pending_legal` middleware, legal-accept endpoint (age + consents), invisibility, link/claim notice emails with "This wasn't me", 7-day purge job. |
| PP2.5-S04 | Google reauth, set password and unlink | S01, S02 | ~440 | Reauth via Google re-prompt with `sub`/`auth_time` checks; staff password rules; set-password with notice and undo link; unlink; methods API. |
| PP2.5-S05 | Ban list, privacy adapter and sessions list API | S01, P1.11, P1.12 | ~430 | `banned_identities` with peppered hashes and aggressive normalization; checks on all sign-up paths; appeal removal; export/erase; sessions list + single revoke. |
| PP2.5-S06 | Web Google sign-in and account security UI | S02–S05 | ~480 | `GoogleButton`, link-confirm page, `LegalAcceptPage`, sign-ups paused page, sign-in methods settings, sessions list, Google reauth option. |

---

## 4. Shared definitions

**Data model (`p2_5_oauth`):**
- `oauth_accounts`: `id`, `user_id` (FK cascade), `provider` (`google`), `subject`, `email` (display only), `created_at`, `last_used_at`; UNIQUE (`provider`, `subject`); UNIQUE (`user_id`, `provider`).
- `sessions`: `pending_legal` bool, `auth_method` `{ password, google }`, `user_agent_summary` (parsed, e.g. "Chrome on Android"), `last_active_at` (updated at most every 5 minutes).
- `oauth_link_intents`: `id` (random), `user_id`, `provider`, `subject`, `email`, `expires_at` (10 min), `consumed_at?` — holds a pending link while the user confirms their password (no tokens stored).
- `banned_identities`: `id`, `kind` `{ email, google_sub }`, `hash`, `pepper_version`, `source_case_id?`, `created_at`, `removed_at?`, `removed_by?`.
- `users.legal_pending_since?` (for the 7-day purge).

**Flow state cookie (`__Host-av_oidc`):** signed and encrypted payload `{ stateId, codeVerifier, nonce, redirectTo, purpose: 'signin' | 'reauth' | 'link', userId? }`, 10-minute expiry, `HttpOnly; Secure; SameSite=Lax`; `stateId` stored in Redis and consumed atomically on callback (single-use).

**Error codes / outcomes:** `400 OAUTH_STATE_INVALID`, `400 OAUTH_FAILED`, `403 LEGAL_ACCEPTANCE_REQUIRED`, `403 ACCOUNT_RESTRICTED` (P1.11 page), `403 ACCOUNT_UNAVAILABLE` (ban list), `409 LINK_CONFIRMATION_REQUIRED` (redirect to the link-confirm page), `403 REAUTH_WRONG_ACCOUNT`, `409 PASSWORD_REQUIRED` (unlink without password, staff role grant), `403 STAFF_REAUTH_PASSWORD_REQUIRED`, `429 RATE_LIMITED`; "Sign-ups are paused" page for kill switches.

**Audit actions:** `google_linked`, `google_unlinked`, `google_sign_in_failed` (reason code), `google_sign_in_state_blocked`, `unverified_account_claimed_via_google`, `reauth_succeeded` / `reauth_failed` (method), `password_set`, `password_removed_via_undo`, `session_revoked`, `banned_identity_match` (count + reason), `banned_identity_removed`, `pending_accounts_purged` (count).

---

## 5. Detailed slice specifications

### PP2.5-S01 — OIDC provider adapter, flow state and data model

**1. Identity**
- **Feature:** the migration; an `OAuthProvider` port with a Google adapter (`openid-client`, discovery, code flow with PKCE, ID-token validation) and a fake for tests; a single-use, signed flow-state cookie bound to the PKCE verifier and nonce; strict `redirectTo` validation; `GET /auth/google/start`.
- **Value:** ACC-06 foundation with flow security; plan T1, T2.

**2. Traceability:** SRS ACC-06, SI-01, PRIV-01; plan T1 (migration), T2 (OIDC adapter behind a port; fake in tests), design bullets (PKCE, state/nonce cookie).

**3. Scope**
- **Included:**
  - §4 schema + migration; P1.12 data classification (oauth email, user-agent summary).
  - `OAuthProvider` port: `authorizationUrl({ state, nonce, codeChallenge, prompt?, maxAge? })`, `exchange({ code, codeVerifier, nonce }) → { sub, email, emailVerified, name?, authTime? }` — returns claims only; tokens are discarded inside the adapter.
  - `GoogleOidcClient` (issuer discovery cached; `client_id/secret` from config; scopes `openid email profile`; validates `iss`, `aud`, `exp`, `nonce`; `azp` check).
  - `FakeOidcProvider` (test env only, enabled by `OIDC_FAKE=true` which is rejected at startup when `APP_ENV=production`).
  - `flow-state.ts`: create/consume the cookie + Redis `stateId` (`GETDEL`), purpose and optional `userId` (reauth/link).
  - `redirect-target.ts`: decode (repeatedly until stable, max 3), normalize, reject backslashes, `//`, encoded `//`, schemes, non-allow-listed prefixes → fallback `/home`; unit-tested with a payload list.
  - `GET /auth/google/start?redirectTo=&purpose=signin` → 302 to Google (flag `google_sign_in`; anonymous).
  - Config: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `REDIRECT_ALLOWLIST`; `docs/runbooks/google-oauth.md` (founder sets up the Google Cloud OAuth client and consent screen, staging + production redirect URIs).
- **Excluded:** callback decisions (S02).
- **Edge cases:** replayed callback with the same state → 400; cookie missing (third-party browsers) → 400 with "Please try again"; Google discovery outage → 503 page with retry.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Schema + migration + classification | Modified/new | 70 |
| `OAuthProvider` port + `google-oidc.client.ts` | New | 110 |
| `flow-state.ts` | New | 80 |
| `redirect-target.ts` | New | 50 |
| `http/oauth.routes.ts` (start) + config | New | 60 |
| Fake provider wiring guard | New | 30 |
| **Total** | | **~400** |

**6. Steps:** redirect tests → redirect target → flow-state tests (single use, binding) → flow state → adapter with fake → start route → runbook.

**7. Testing plan:** state mismatch → 400; reused state → 400; nonce mismatch → 400; PKCE verifier mismatch → exchange fails; open-redirect payloads (`//evil`, `/%2F%2Fevil`, `\\evil`, `https:`) → `/home`; fake provider refused in production config; tokens never persisted (repository spy).

**8. Acceptance criteria:** the authorization flow is secure, single-use and redirects only to allowed internal paths.

**9. Dependencies:** P1.1 (sessions, cookies), M0.2 (Redis), P2.1 (flag). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.5-S02 — Callback decision service

**1. Identity**
- **Feature:** `GET /auth/google/callback` decides what to do: sign in a linked user; ask an existing verified account to confirm its password before linking; claim an unverified look-alike account; create a new pending user; or refuse (kill switches, account states, ban list) — with audit and rate-limited failure logging.
- **Value:** ACC-06 core; Q-18; plan T3 (linking rules).

**2. Traceability:** SRS ACC-06, ACC-04, TRS-02, TRS-05; plan T3, tests (new user, linked, unverified Google email → not linked, state mismatch, suspended → 403).

**3. Scope**
- **Included:** `application/oauth.service.ts`:
  1. Consume flow state (S01); exchange code; require `email_verified = true` for any email-based decision (unverified Google email matching an account → 409 `EMAIL_TAKEN` with a sign-in hint, plan test).
  2. **Ban check** (S05) on `sub` and email → 403 `ACCOUNT_UNAVAILABLE` + appeal link.
  3. `oauth_accounts` by (`google`, `sub`) → user → **state checks** (suspended/banned → P1.11 restricted page; `pending_deletion` → P1.12 cancel flow; legal pending → gate) → create session (`auth_method = google`), update display email and `last_used_at`; requires `google_sign_in` on.
  4. No link; normalized email matches a **verified** user → create `oauth_link_intents` row → redirect to `/auth/link-google?intent=` (S06 page); `POST /auth/google/link/confirm` `{ intent, password }` → P1.1 `signInEligibility` + `AttemptCounter` lockout; success → insert `oauth_accounts`, consume intent, session, audit `google_linked`, enqueue the link notice (S03).
  5. Matches an **unverified** user → claim in one transaction: clear profile fields, avatar (storage delete after commit), onboarding answers; `email_verified_at = now`; `password_hash = null`; revoke sessions and tokens; insert `oauth_accounts`; audit `unverified_account_claimed_via_google`; enqueue claim notice (S03); then continue as new user (legal step if needed).
  6. No match → **kill switches** `signups` and `google_sign_in` (server-side) → else create user (`email_verified_at = now`, display name prefilled through `validateDisplayName`, no locale from Google, `legal_pending_since = now`) + `oauth_accounts` + session with `pending_legal = true`.
  - Failures → `google_sign_in_failed` with reason code (rate-limited per IP: at most N audit rows per IP per hour, A-1); state-blocked → `google_sign_in_state_blocked`.
  - Staff role guard hook: P1.2 role grant rejects Google-only users (`409 PASSWORD_REQUIRED`) — implemented here as a check in `RoleService`.
- **Excluded:** legal gate (S03), reauth (S04), ban list storage (S05).
- **Edge cases:** user deleted between intent and confirm → intent invalid; two Google accounts trying to link to one user → UNIQUE (`user_id`, `provider`) → 409; link intent expired → restart.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `oauth.service.ts` (decision tree) | New | 190 |
| Link intent repository + confirm route | New | 90 |
| Claim transaction helper | New | 70 |
| Callback route, error pages mapping | New | 60 |
| Role-grant guard, failure logging limiter | Modified/new | 70 |
| **Total** | | **~480** |

**6. Steps:** decision-table tests with the fake provider → service → link intent + confirm → claim → kill switches/state checks → route.

**7. Testing plan:** new user → pending legal; linked user → session; verified email match → link-confirm required, wrong password counts toward lockout, correct → linked + audit; unverified Google email matching → 409 `EMAIL_TAKEN`; unverified local account → claimed (profile cleared, password removed, sessions/tokens revoked, audit); `signups` off → paused page for new users, linked users still sign in; `google_sign_in` off → no Google sign-in; suspended → 403 restricted; pending_deletion → cancel flow; banned identity → 403 unavailable; failure logging rate-limited; Google-only user can't be granted a staff role.

**8. Acceptance criteria:** every callback path behaves as decided and is audited where required.

**9. Dependencies:** S01, S05 (ban query; stub until built), P1.1, P1.2, P1.11, P1.12, P2.1. **Unresolved:** A-1.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.5-S03 — Pending-legal gate, notices and abandoned purge

**1. Identity**
- **Feature:** new Google users must accept the legal documents (with age confirmation and consents) before anything else works; pending accounts are invisible; link and claim notice emails include a "This wasn't me" action; accounts not accepted within 7 days are purged daily.
- **Value:** TRS-08; plan design bullet (pending-legal session); your notice and purge decisions.

**2. Traceability:** SRS TRS-08, ACC-06, PRIV-01; plan T3 (pending-legal gate).

**3. Scope**
- **Included:**
  - `requireLegalAccepted` middleware (global after auth): if `session.pending_legal` → only `GET /auth/session`, `POST /auth/legal-accept`, `POST /auth/signout`, `GET /legal/*` allowed; others → 403 `LEGAL_ACCEPTANCE_REQUIRED`.
  - `POST /auth/legal-accept` `{ termsVersion, privacyVersion, conductVersion, ageConfirmed, consents }`: same validation and consent recording as P1.1 sign-up (current versions only, age confirmation required); clears `pending_legal` on all the user's sessions and `legal_pending_since`; response routes to onboarding (P1.3).
  - **Invisibility:** profile, search, people suggestions, notifications and mentions exclude users with `legal_pending_since` set (shared `ActiveUserQuery` filter used by P1.3/P1.5/P1.9/P1.4 — A-2).
  - **Notice emails** (M0.2 templates, transactional, never flag-gated): `google-linked` (with "This wasn't me" signed link → `POST /auth/google/unlink-undo { token }` → unlink, revoke all sessions, audit `google_unlinked` with reason `undo`), `google-claimed` ("Your AyoungVest account was set up with Google sign-in"; link to help).
  - `jobs/purge-pending-google-accounts.ts` (daily): users with `legal_pending_since` older than 7 days → delete user (cascades `oauth_accounts`, sessions); audit `pending_accounts_purged` with count only.
- **Excluded:** web page (S06).
- **Edge cases:** legal versions updated while pending → the step shows the new versions; a claimed unverified account that had accepted terms before → no pending state (still re-onboards).

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `requireLegalAccepted` middleware | New | 50 |
| Legal-accept route/service (reusing P1.1 consent recorder) | New | 90 |
| `ActiveUserQuery` filter + adoption in queries | Modified | 80 |
| Notice templates + undo-unlink route | New | 100 |
| Purge job | New | 60 |
| **Total** | | **~380** |

**6. Steps:** gate tests → middleware → accept tests → service → invisibility filter → notices + undo → purge job.

**7. Testing plan:** pending session → 403 on every other route; legal accept with age + consents → active and onboarding; pending user not searchable, no profile, no notifications; "This wasn't me" unlinks and revokes sessions; purge after 7 days removes user and Google link, audit count only; the person can sign up again after purge.

**8. Acceptance criteria:** no pending user can use or be seen on the platform; notices and purge behave as decided.

**9. Dependencies:** S02, P1.1 (consents), P1.3/P1.4/P1.5/P1.9 (query filters), M0.2 (mailer). **Unresolved:** A-2.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.5-S04 — Google reauth, set password and unlink

**1. Identity**
- **Feature:** Google-only (and dual-method) users re-authenticate through a Google re-prompt that must return the linked `sub` with a fresh `auth_time`; staff use passwords for admin and moderator actions; Google-only users set a password after reauth (with a notice and undo link); users unlink Google only while a password remains.
- **Value:** P1.1 reauth gap closed; plan T5 (set-password flow).

**2. Traceability:** SRS ACC-06, SEC-01; plan T5; P1.1 `requireRecentAuth` extension.

**3. Scope**
- **Included:**
  - `GET /auth/google/reauth?redirectTo=` (auth): flow state `purpose = reauth`, `userId`; Google with `prompt=login`, `max_age=0`.
  - Callback branch for `reauth`: `sub` must equal the user's linked subject (else `403 REAUTH_WRONG_ACCOUNT`, audit `reauth_failed`); `auth_time` required and within 2 minutes of now; success → set `session.reauth_at = now`, `session.reauth_method = google`, audit `reauth_succeeded`; cancel/failure → redirect back with `reauth=cancelled` (the pending action is not performed).
  - `requireRecentAuth({ staffAction?: true })` (P1.1, extended): staff actions (admin/moderator routes) require `reauth_method = password` → else `403 STAFF_REAUTH_PASSWORD_REQUIRED`; members accept either method.
  - `GET /me/sign-in-methods` → `{ hasPassword, google: { linked, email, linkedAt } | null }`.
  - `POST /me/password/set` (Google-only users; recent auth; P1.1 `validatePassword`; rate limit 5/24 h across set and change; `signOutOthers?`) → store hash, audit `password_set`, notice email with "This wasn't me" signed link → `POST /auth/password/set-undo { token }` → remove the password, revoke all sessions, audit `password_removed_via_undo`; next sign-in via Google.
  - `GET /auth/google/link/start` (signed-in users with a password, recent auth) → link from Settings (purpose `link`, `sub` must not be linked elsewhere → else 409).
  - `DELETE /me/sign-in-methods/google` (recent auth): allowed only if `hasPassword` → else 409 `PASSWORD_REQUIRED`; audit `google_unlinked`. Staff can always unlink Google (they keep the password); password removal is never offered to staff.
- **Excluded:** UI (S06).
- **Edge cases:** dual-method user chooses password reauth → normal P1.1 path; a Google account whose `sub` changed (never happens per Google) → treated as different account.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Reauth start + callback branch | New | 110 |
| `requireRecentAuth` staff extension | Modified | 40 |
| Sign-in methods route | New | 40 |
| Set-password + undo + notice | New | 120 |
| Link-from-settings + unlink | New | 90 |
| Rate-limit policy | Modified | 40 |
| **Total** | | **~440** |

**6. Steps:** reauth tests (fake provider: wrong sub, missing/old auth_time, cancel) → reauth → staff rule → set-password tests → set/undo → link/unlink tests → routes.

**7. Testing plan:** wrong Google account → 403 and audited; missing `auth_time` → rejected; stale `auth_time` → rejected; cancel → action not performed; Google reauth unlocks member sensitive actions for 10 minutes; staff action after Google reauth → 403 `STAFF_REAUTH_PASSWORD_REQUIRED`; set password applies P1.1 rules, sends notice, undo removes it and revokes sessions; 6th change in 24 h → 429; unlink without password → 409; unlink with password → audited.

**8. Acceptance criteria:** reauth, set-password and unlink follow the decided rules, including staff restrictions.

**9. Dependencies:** S01, S02, P1.1 (reauth, password rules), P1.2 (staff routes). **Unresolved:** none.

**10. DoD:** global DoD + criteria; actual LOC recorded.

---

### PP2.5-S05 — Ban list, privacy adapter and sessions list API

**1. Identity**
- **Feature:** deleted banned accounts leave only peppered hashes of their Google `sub` and aggressively normalized email, checked on every sign-up and link path; admins remove entries after successful appeals; Google link data is exported and erased; a sessions list shows method, device and times, with single-session sign-out.
- **Value:** your ban-list, privacy and sessions decisions; plan T6 (privacy adapter).

**2. Traceability:** SRS PRIV-01, PRIV-02, TRS-05; plan T6; P1.11/P1.12 boundaries.

**3. Scope**
- **Included:**
  - `banned_identities` service: `banNormalize(email)` (lowercase, trim, strip `+tag`, remove dots for `gmail.com`/`googlemail.com`, map `googlemail.com` → `gmail.com`); `hash(value, pepperVersion)` = HMAC-SHA256 with `BAN_PEPPER_<version>`; `isBanned({ email?, googleSub? })` checks all active pepper versions (A-4).
  - Writer: P1.12 erasure of an account with status `banned` → insert `email` and (if linked) `google_sub` hashes with `source_case_id`, before the user row is deleted.
  - Checks: P1.1 `POST /auth/signup` (neutral 403 `ACCOUNT_UNAVAILABLE` + appeal link), Google sign-up and linking (S02), and an exported `BanQuery` for a future email-change flow; matches audited `banned_identity_match` (count + reason, no raw email).
  - `DELETE /admin/banned-identities/:id` (admin + reauth with password, reason, linked appeal id) → `removed_at`, audit `banned_identity_removed`; list for admins shows hash prefix, kind, created date, case link only.
  - Retention: purge entries older than the P1.11 moderation-record retention (config, 3 years pending counsel) in the existing retention job.
  - **Privacy adapter** (identity module): export `sign_in_methods.json` (provider, Google email, linked date) and `sessions.json` (method, device summary, created, last active); erase `oauth_accounts`, link intents and sessions (ban-list entries remain when applicable).
  - **Sessions list API:** `GET /me/sessions` (newest first; `current` marker), `DELETE /me/sessions/:id` (audit `session_revoked`; current session allowed — UI confirms), existing P1.1 "sign out everywhere else" unchanged; `user_agent_summary` parsed at session creation (e.g. `ua-parser-js`); `last_active_at` updated at most every 5 minutes by the session middleware.
  - Docs: data inventory rows and Privacy Notice items (Google data used, sessions list data, ban-list hashes); counsel item.
- **Excluded:** UI (S06).
- **Edge cases:** pepper version retired only after all its entries expire; a banned user who never linked Google → email hash only.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| Ban normalize/hash/query + writer in P1.12 erasure | New/modified | 120 |
| Sign-up checks + audit | Modified | 40 |
| Admin removal/list routes | New | 60 |
| Privacy adapter | New | 70 |
| Sessions list API + UA summary + last-active | New/modified | 110 |
| Retention entry, config | Modified | 30 |
| **Total** | | **~430** |

**6. Steps:** normalization tests → hashing/query → writer → checks → admin routes → privacy adapter → sessions API.

**7. Testing plan:** `john.doe+x@googlemail.com` and `johndoe@gmail.com` match; banned account deleted → hashes stored; email sign-up and Google sign-up with a match → 403 neutral with appeal link; audit has no raw email; admin removal audited and re-allows sign-up; multiple pepper versions checked; export includes methods and sessions; erasure deletes links and sessions; sessions list ordering, single revoke audited, current-session revoke works; DMMF coverage passes.

**8. Acceptance criteria:** ban list, privacy and sessions behave as decided.

**9. Dependencies:** S01, P1.1, P1.11, P1.12. **Unresolved:** A-4.

**10. DoD:** global DoD + criteria; Privacy Notice/inventory items handed to the founder; actual LOC recorded.

---

### PP2.5-S06 — Web Google sign-in and account security UI

**1. Identity**
- **Feature:** "Continue with Google" on sign-in and sign-up pages; a link-confirmation page asking for the password; a legal acceptance page for new Google users; a "Sign-ups are paused" page; Settings → Sign-in methods (Google linked/unlink/link, set password) and Settings → Security sessions list; the reauth dialog offers "Continue with Google" for eligible users.
- **Value:** ACC-06 in the UI; plan T4 (web button), T5 (UI).

**2. Traceability:** SRS ACC-06, TRS-08; plan T4, T5; files `GoogleButton.tsx`, `LegalAcceptPage.tsx`.

**3. Scope**
- **Included:** `GoogleButton` (Google brand guidelines; `useFlag('google_sign_in')`; navigates to `/api/v1/auth/google/start?redirectTo=`); `LinkGooglePage` (`/auth/link-google?intent=`: explanation, password field, lockout messages, "Forgot password?" → reset flow); `LegalAcceptPage` (`/auth/legal-accept`: current documents, age confirmation, consents — same components as P1.1 sign-up; then onboarding); `SignupsPausedPage`; error mapping for `ACCOUNT_RESTRICTED` (P1.11 page), `ACCOUNT_UNAVAILABLE` (neutral + appeal link), `OAUTH_*` ("Please try again"); app shell redirects to legal-accept when the session is pending; `SignInMethodsSection` (Password: set/change; Google: email, linked date, Link / Unlink with confirmation and the "password required" explanation; staff note "Staff accounts must keep a password"); `SetPasswordForm` (P1.1 password strength UI, "Sign out other devices" checkbox, reauth first); `SessionsSection` (newest first, method icon, device, created/last active, "This device", Sign out per row with confirm for current, "Sign out everywhere else"); `ReauthDialog` (P1.1) gains "Continue with Google" for linked users (not for staff actions) and handles `reauth=cancelled` by aborting the action with a message; strings.
- **Excluded:** mobile (P3.1).
- **Edge cases:** cookies blocked → "Please enable cookies"; returning from Google with an unsafe `redirectTo` lands on `/home`.

**4–5. Files and LOC (estimate)**

| File | Change type | Est. LOC |
|---|---|---|
| `GoogleButton.tsx` + placements | New/modified | 50 |
| `LinkGooglePage.tsx` | New | 70 |
| `LegalAcceptPage.tsx` + shell redirect | New/modified | 90 |
| `SignupsPausedPage.tsx`, error mapping | New/modified | 40 |
| `SignInMethodsSection` + `SetPasswordForm` | New | 110 |
| `SessionsSection` | New | 80 |
| `ReauthDialog` Google option, strings | Modified | 40 |
| **Total** | | **~480** |

**6. Steps:** component tests → button → pages → settings sections → reauth option → E2E with the fake provider.

**7. Testing plan:** E2E (fake provider): new Google user → legal step → onboarding → active; existing verified email → link page → password → linked (notice email in Mailpit); unverified look-alike → claimed and re-onboarded; `signups` off → paused page; Google-only user deletes account via Google reauth; cancelled reauth aborts deletion; set password then sign in with password; unlink blocked without password; sessions list shows both methods and single sign-out works; axe passes. Staging DoD: real Google credentials work.

**8. Acceptance criteria:** users can sign up, sign in, link, re-authenticate and manage methods and sessions as decided.

**9. Dependencies:** S02–S05, P1.1 (auth pages, reauth dialog), P1.3 (onboarding), P2.1 (`useFlag`). **Unresolved:** none.

**10. DoD:** global DoD + criteria; Google sign-in verified on staging with real credentials; actual LOC recorded.

---

## 6. Dependency graph and parallel order

```
S01 ──▶ S05 (ban query) ──┐
  └──▶ S02 ◀───────────────┘ ──▶ S03 ──┐
         └──▶ S04 ─────────────────────┼──▶ S06
                     S05 ──────────────┘
```

**Order:** S01 → S05 and S02 (S02 can stub the ban query) → S03 and S04 in parallel → S06.
**Critical path:** S01 → S02 → S04 → S06.

---

## 7. Requirement-to-slice traceability matrix

| Requirement | Slice(s) | Tests |
|---|---|---|
| ACC-06 | S01–S06 | fake-provider integration + E2E; staging with real Google |
| TRS-08 | S03, S06 | pending-legal gate |
| ACC-04 | S02 | lockout on link confirm |
| TRS-02/05 (support) | S02, S05 | restricted states, ban list |
| PRIV-01/02 | S01, S05 | no tokens stored; export/erase |
| SEC-01 | S01–S05 | authz matrix, open-redirect tests |

| Plan task | Slice(s) |
|---|---|
| T1 | S01 |
| T2 | S01 |
| T3 | S02, S03 |
| T4 | S01 (start), S02 (callback), S06 (button) |
| T5 | S04, S06 |
| T6 | S05 |

| Plan test | Slice |
|---|---|
| New user → legal step → active | S02, S03 |
| Existing verified email → linked (now after password confirm) | S02 |
| Unverified Google email matching → 409 `EMAIL_TAKEN` | S02 |
| State mismatch → 400 | S01 |
| Suspended → 403 | S02 |
| E2E with fake provider | S06 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| `OAuthProvider` port, fake provider | S01 | P3.1 (mobile flow), future providers |
| Flow-state cookie + `redirect-target` validator | S01 | Any future redirect-based flow |
| `requireRecentAuth` with method and staff rule | S04 | All sensitive and staff routes |
| `requireLegalAccepted`, `ActiveUserQuery` | S03 | All user-facing queries |
| `BanQuery` (peppered, aggressive email normalization) | S05 | P1.1 sign-up, future email change |
| Sessions list API | S05 | P3.1 mobile settings |

**Boundaries / backlog:**
- **P2.12 (R2 gate):** add "TOTP 2FA required for all staff" as a pilot launch gate item (your decision); enable `google_sign_in` for the pilot after staging verification.
- **P3.1:** Capacitor Google sign-in (Q-3) reuses the service with a native flow.
- **Future email change:** must call `BanQuery` and keep the Google link (matching by `sub`).
- **Plan decision log:** Q-18 resolved as "link only after password confirmation" (founder to record).

---

## 9. LOC summary

| Slice | Est. LOC | In 300–500? |
|---|---|---|
| S01 | ~400 | Yes |
| S02 | ~480 | Yes |
| S03 | ~380 | Yes |
| S04 | ~440 | Yes |
| S05 | ~430 | Yes |
| S06 | ~480 | Yes |
| **Total** | **~2,610** | |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-19):**
- D-a: link existing accounts only after password confirmation; link by `sub`; normalized email comparison; lockout; notice with undo; audit; unlink only with a password.
- D-b: unverified look-alike accounts claimed by Google with profile data cleared, re-onboarding, password/sessions/tokens revoked, audit and notice.
- D-c: Google re-prompt reauth with `sub` match, `auth_time` required, full flow validation, no fallback, audit.
- D-d: scopes `openid email profile`; store `sub` + email only; name prefill validated; no tokens; no Google locale; Privacy Notice.
- D-e: staff keep a password; admin/moderator reauth by password only; staff 2FA backlog gate item.
- D-f: set password after reauth with P1.1 rules, notice with undo, optional sign-out others, 5/24 h limit.
- D-g: server-side kill switches in the callback; pending-legal gate with age + consents; invisible pending accounts; 7-day daily purge with count-only audit.
- D-h: account states as for password sign-in; ban list with hashed `sub` and email; state-blocked sign-ins audited.
- D-i: display-only Google email, validated, no audit for updates.
- D-j: export/erase rules, redirect normalization, single-use bound state cookie, rate-limited failure logging.
- D-k: new sessions list with per-session sign-out.
- D-l: ban list peppered hashes with aggressive normalization, checks on all sign-up paths and email change, appeal removal, audit counts.

**Assumptions (please confirm or correct):**
- **A-1:** `google_sign_in_failed` audit rows are limited to 20 per IP per hour; further failures are counted in a metric only.
- **A-2:** a shared `ActiveUserQuery` filter (excluding pending-legal, deleted and restricted users) is added to profile, search, network and notification queries rather than patching each query separately.
- **A-3:** link intents expire after 10 minutes and are single-use; an expired intent sends the user back to "Continue with Google".
- **A-4:** a peppered hash can't be re-computed under a new pepper without the original value, so "re-hash on pepper rotation" is implemented as **pepper versioning**: each entry keeps its `pepper_version`, checks run against all active versions, and an old pepper is retired only after all its entries have expired. Please confirm this replaces the literal re-hash.
- **A-5:** the plan's test "existing verified email → linked" is updated to "→ link-confirm page → linked after the correct password" to match your Q-18 decision.

**Founder / counsel actions:** create the Google Cloud OAuth client and consent screen (staging + production redirect URIs); record Q-18 in the plan's decision log; Privacy Notice updates (Google data, sessions list, ban-list hashes); counsel review of the ban list and its retention; add staff 2FA to the P2.12 gate.

**Risks:**
- **R-1:** Google's consent-screen verification can take time for production; start early.
- **R-2:** aggressive email normalization could block an unrelated person sharing a normalized Gmail form (practically impossible for Gmail since dots/tags map to one inbox); appeals cover edge cases.
- **R-3:** users locked out if they lose access to their Google account and have no password; mitigated by the "Set a password" prompt and support via the appeal/contact flow.

**Gaps:** mobile Google sign-in (P3.1); staff 2FA (backlog/P2.12); email change (not yet a feature).

**Unresolved questions:** none block S01–S06; A-1 to A-5 open for your confirmation.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every plan task T1–T6 mapped | Yes (§7) |
| Every plan test mapped | Yes (§7; one adjusted per A-5) |
| ACC-06 and Q-18 covered | Yes |
| Earlier commitments (P1.1, P1.11, P1.12, P2.1, P2.2, P1.14) covered | Yes (§1) |
| Your decisions D-a to D-l reflected | Yes |
| Every slice 300–500 LOC | Yes (§9) |
| Valid dependency order | Yes (§6) |
| No scope leakage | Yes; other providers, mobile, 2FA, email change excluded |
