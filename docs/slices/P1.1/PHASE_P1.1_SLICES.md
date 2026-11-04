# Phase P1.1 — Identity: sign-up, verification, sessions, password reset, legal acceptance: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.1 — Identity" (tasks T1–T11), with §1.4, §1.5, §1.6, §2.1, §2.2, §2.4, §2.6, §2.7, §12 and §13.
**Authoritative SRS:** written against `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1); **since D-215 the clean SRS v0.3** (`docs/AyoungVest — Software Requirements Specification v0.3.docx`). The ACC, PRF, TRS, LEG and SEC IDs used here are unchanged; SEC-01 and SEC-03 now name API policy checks, Argon2id and server-side sessions, as this plan already assumed.
**Prerequisite decompositions:** `docs/slices/M0.1/`, `docs/slices/M0.2/`, `docs/slices/M0.3/`. These phases are planned but **not built**; their slice specs are treated as the delivered baseline.
**Slice ID format:** `PP1.1-Sxx`.
**Status:** planning complete; implementation started 2026-10-27 (D-228). M0.1–M0.3 are built (M0.3-S10/S11 and M0.4's design slices are committed locally, PRs from 2026-11-01).

### Updates since this plan was written (2026-10-27, D-228)

- **Assumptions A-1 to A-15 (§10): approved as written.**
- **Dependencies:**
  - `react-markdown` approved, **raw HTML disabled** (no `rehype-raw`; links and headings only, as plan §2.4 requires);
  - password hashing: `argon2` or `@node-rs/argon2`, whichever installs cleanly on Windows, CI and Render and passes the 7-day rule (chosen in S02, recorded in the decision log);
  - every transitive package listed in the PR. `react-hook-form` 7.90.0 and `@hookform/resolvers` 5.9.2 are already installed.
- **Public text (D-192):** before building each web slice (S10–S13), a **numbered copy list** goes to the founder for approval; S04's emails (verification, "someone tried to sign up", reset) get their own list. The **data-hosting consent sentence stays a placeholder** until counsel answers (M0.4-S03).
- **Approved labels (M0.4-S48, `docs/product/action-labels.md`):**
  - S10: Sign in, Sign out;
  - S05/S11: Resend verification email;
  - S11: **Create account** (not "Sign up" on the button);
  - S12: Send reset link, Set new password;
  - S13: Save changes.
  - Error texts reuse `errors.json`. Sentence case, US English, voice guide (`docs/product/voice-and-tone.md`).
- **Turning things on (D-217):**
  - S10 enables the **Sign in** nav item;
  - S11 enables **Sign up** and the landing page's **"Start building"** (nav item `startBuilding`, which replaces the status line).
  - Each stays disabled in production until P1.1 is live there (see the prerequisites below).
  - Verification already opens `/onboarding`; P1.3 adds the final "Post a project / Skip for now" step.
- **CI (D-228):** the full-stack browser test job (API, worker, PostgreSQL, Redis, Mailpit) runs **only on PRs that change `apps/api/**`, `packages/shared/**` or the web auth pages, and on `main`**.
- **Production prerequisites (they don't block building):**
  - real legal documents v1 (M0.4-S01; v0 drafts carry a "draft" banner, A-8);
  - consent wording (M0.4-S03 counsel);
  - the email domain with SPF, DKIM and DMARC, plus Resend (M0.4-S04, S06);
  - web hosting (M0.4-S04);
  - **the TRUST_PROXY fix before any real users (D-196)**, since sign-in rate limits and `ip_hash` depend on the client IP;
  - the paid database plan (D-220).
- **Legal pages (D-229):** v0 drafts render only in dev and test builds; **in production a legal page shows "Page not found" until a real version (v1+) exists** (keeps D-199). **Public sign-up depends on the v1 legal texts (M0.4-S01)**: S11's consent links and S04's recorded document versions need them, so Sign up and "Start building" stay disabled in production until v1 is published. S01's v0 seed rows exist in every environment (sign-up in dev and test records v0); the web hides v0 in production.
- **Branch base:** S01 onward builds on top of `slice/pm0.4-s52` (the local stack), one branch per slice; PRs follow the earlier ones, from 2026-11-01.

---

## 1. Phase P1.1 scope summary

**Objective (from the plan, adjusted by your decisions):** a visitor can sign up (accepting the current Terms, Privacy Notice and Code of Conduct, plus a data-hosting consent), receives a 24 h verification link, and following it verifies the email, signs them in and opens profile setup. Members sign in and out with a secure DB-backed session, protected by a per-account lockout. Anyone can reset a forgotten password through a single-use 1 h link, and signed-in members can change their password after re-authenticating.

**Current codebase:** there is none. Every path below is a **proposed new file**, or a file created by an earlier slice (marked *existing (PM0.x-Sxx)* or *existing (Sxx)* for this phase).

**What P1.1 inherits:**

- **M0.2:** `Config`, container, lifecycle (S01); logger with redaction (S02); error envelope, `ErrorCode`, domain errors, `validate()`, `Actor`/`anonymousActor`, `ErrorReporter` (S03); helmet, CORS, `TRUST_PROXY` (S04); Prisma, `TransactionRunner`, `newId()`, `Clock`, integration harness (S05); job runtime (S06); module convention `register(container, router)` (S07); outbox `EventPublisher` and `DomainEventMap` (S08); `Mailer`, email templates and the `email.send` job (S10); `rateLimit(policyName)`, policy table, `RateLimiter` (S11).
- **M0.3:** tokens and shadcn primitives (S01); Playwright + axe and size-limit (S02); i18n (S03); layouts and nav (S05); router, guards, `useSession()` stub with the dev/test override, "Coming soon" pages, `next` sanitization, prod-bundle marker scan (S06); `apiFetch`, `ApiError`, query client, same-origin `/api/*` (S07); state components (S08).

**Requirements in scope** (Edited SRS IDs only):

| SRS ID | Text (Edited SRS) | P1.1 part |
|---|---|---|
| ACC-01 | "When a visitor submits sign-up with name, email and a password of at least 10 characters, the system shall create an unverified account and send a verification email." | Sign-up API and page |
| ACC-02 | "When a user follows the verification link within 24 hours, the system shall mark the email as verified and open profile setup." | Verify API (with sign-in, your decision) and page → `/onboarding` |
| ACC-03 | "While an account is unverified, the system shall block posting, connecting, messaging and publishing projects." | Foundation: unverified accounts cannot get a session (your decision) and `requireVerified` exists for later endpoints |
| ACC-04 | "When a user signs in with valid credentials, the system shall start a secure session; after 5 failed attempts in 15 minutes it shall delay further attempts for 15 minutes." | Session management, sign-in with lockout |
| ACC-05 | "When a user requests a password reset, the system shall email a single-use link valid for 1 hour, without revealing whether the email exists." | Forgot and reset |
| TRS-08 | "The system shall require users to accept the Terms, Privacy Notice and Code of Conduct at sign-up, and record the accepted version and date." | Legal acceptance at sign-up; `consents` |
| LEG-04 | "Publish Terms of Service, Privacy Notice, Code of Conduct and an IP notice before R1; record each user's acceptance (TRS-08)." | Legal document registry and pages (placeholder v0 content until M0.4 T1) |
| LEG-01 | "… consent … a lawful basis for hosting data outside Ethiopia (to confirm with counsel before R1 launch)." | Separate data-hosting consent at sign-up (your decision; wording pending counsel, D-1) |
| SEC-03 | "Passwords … salted hashing; sessions expire after 30 days of inactivity; sensitive settings require re-authentication." | Argon2id, sliding 30-day sessions, re-authentication |
| SEC-05 (part) | Rate limits on sign-in and sign-up | Attach `signUp`, `signIn`, `passwordForgot`, `resendVerification` |
| COM-03 (part) | "Emails are sent from an authenticated domain … unsubscribe link for non-essential messages." | Verification, reset and sign-up-notice emails are essential (no unsubscribe link); domain setup is M0.4 T2 |
| UI-05 (part) | "Forms validate inline, keep entered data on error …" | The first forms (auth and settings) |
| ADM-02 (data part) | Activation metrics | Daily activity tracking (plan T9) |

**Your scope decisions for this phase (2026-10-17):**

- **Sign-up never reveals whether an email exists.** After validation it always returns "Check your email". If the email belongs to a verified account, its owner receives a "someone tried to sign up with your email" message with sign-in and reset links. This resolves plan §13.3 Q-5.
- **Users must verify before they get a session.** Sign-up creates no session; sign-in is refused until the email is verified.
- **A separate, required data-hosting consent checkbox** at sign-up, stored as `consents.kind = 'data_hosting'` with the Privacy Notice version. The wording is a placeholder until counsel answers D-1.
- **The verification link signs the user in** and opens `/onboarding` (ACC-02).
- **Re-sign-up for an unverified account resends verification only.** Older links are invalidated; the original name and password are kept.
- **Legal documents are Markdown in the web app** (`apps/web/src/content/legal/…`), referenced by seeded `legal_documents` rows.
- **Suspended or banned sign-in returns the code (and `suspendedUntil`) only.** The reason and appeal link come in P1.11.
- **Unverified sign-in with the correct password returns 403 `EMAIL_NOT_VERIFIED`** with a resend option. Resend works by email, always returns 202 and is rate-limited.
- **The M0.3 dev session override is removed.** E2E tests sign in for real; the prod-bundle marker check stays.
- **Password rule is length only** (10–128). No breach-list check.
- **Settings:** `/settings` becomes a small hub; change password lives at `/settings/account`.
- **If Redis is down, sign-in skips the lockout check** and reports an error (same stance as M0.2's rate limits).

**Consequences of these decisions** (stated so nothing is silently dropped):

- `POST /auth/sign-up` returns **202** `{ data: { status: 'check_email' } }` (not 201 with a session), and never 409 `EMAIL_TAKEN`.
- `POST /auth/verification/resend` becomes a **public** endpoint taking `{ email }` (not "session"), always 202. It joins the CSRF allow-list, and the `resendVerification` rate-limit policy is keyed per email and per IP instead of per user. `ALREADY_VERIFIED` is not used (it would reveal account state).
- The plan's **`VerifyEmailBanner` is not built**: no unverified session can exist, so there is nothing to show it on. ACC-03's foundation is still delivered (`Actor.emailVerified`, `requireVerified`), because Google sign-in (P2.5) and email change can later produce signed-in users whose email state matters.
- The plan's sign-up step "create the session" (T4) moves to the verification step.

**Phase dependants (not decomposed here):** P1.2 (roles, audit, admin), P1.3 (onboarding at `/onboarding`, profiles, preferences), P1.4–P1.13 (all use `req.actor`, `requireAuth`, `requireVerified`, CSRF), P1.11 (suspension reason, session revocation), P1.12 (consents, account deletion, session revocation), P2.5 (Google sign-in, `password_hash` nullable).

**Out of scope for P1.1:**

- Role management and the admin console (P1.2); P1.1 only gives every user the `member` role.
- Onboarding and profile fields beyond `display_name` (P1.3); `/onboarding` stays "Coming soon".
- Preferences (language, calendar, theme) editing (P1.3); the columns exist with defaults.
- Email change (`auth_tokens.purpose = email_change` exists in the enum; the flow is not in any P1.1 task).
- Account deletion (P1.12; `account_delete` purpose exists).
- Suspension reason and appeals (P1.11).
- Google sign-in (P2.5).
- Final legal texts (M0.4 T1) and email domain authentication (M0.4 T2).

---

## 2. Decomposition principles and LOC methodology

**Principles applied:**

1. **One feature per slice.** API flows (sign-up, verify, sign-in, reset, re-authentication) and their web pages are separate features, because each API flow is fully verifiable with integration tests before its page exists, and the plan's integration tests are written per flow.
2. **Shared foundations only where reused.** The identity schema (S01), credential primitives (S02) and session management (S03) are used by every flow.
3. **Group by feature, not by layer.** Each flow keeps its domain rule, service method, repository methods, route, schema, email template and tests together.
4. **No artificial padding.** Slices below 300 LOC are justified in §9.
5. **TDD.** Unit tests for domain rules (Vitest, fake clock); integration tests per flow (`apps/api/test/integration/identity.<flow>.test.ts`, real PostgreSQL and Redis, fake mailer); the plan §2.6 authorization block (`[SEC-01] authorization`) in every endpoint test file; E2E with Playwright against the full stack, reading emails from Mailpit.

**LOC counting methodology** (same as earlier phases):

- **Counted:** TypeScript/TSX under `apps/api/src/**`, `apps/web/src/**`, `packages/shared/src/**`; `schema.prisma`; seed scripts under `apps/api/prisma/seed/**` (they run in deployments); translation JSON under `packages/shared/locales/en/**`; CI workflow YAML and `package.json` changes.
- **Excluded:** tests, test helpers and E2E seed scripts under `apps/api/test/**` and `apps/web/e2e/**`; generated migration SQL; legal document Markdown content (`apps/web/src/content/legal/**`); docs; comments and blank lines; lockfiles.
- **All numbers are estimates.** Actual LOC is measured at implementation time with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=test,e2e,migrations,content <changed paths>` (or `git diff --numstat` for modified files) and recorded in each slice.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PP1.1-S01 | Identity schema and published legal documents | M0.2, M0.3 | ~335 | Migration `p1_1_identity` (all identity tables), seeded v0 legal documents, `GET /legal/current`, `/legal/:doc` pages rendering Markdown. |
| PP1.1-S02 | Credential and account-state rules | M0.2 | ~155 | Password policy, token generation/hashing/expiry, lockout rule, account status rules, email normalization, Argon2id hasher with `needsRehash`. |
| PP1.1-S03 | Session management and request guards | S01, S02 | ~410 | `SessionService`, session middleware (`req.actor`, sliding 30 d, revocation), cookie flags, `GET /auth/session`, `POST /auth/sign-out`, `requireAuth`, `requireVerified`, CSRF middleware. |
| PP1.1-S04 | Sign-up with legal and data-hosting consent | S01, S02 | ~405 | `POST /auth/sign-up` (always 202), consents, verification token, outbox → `email.send`; existing-account notice; re-sign-up resend; templates. |
| PP1.1-S05 | Email verification and resend | S03, S04 | ~120 | `POST /auth/verify-email` (verifies and signs in), `POST /auth/verification/resend` by email (always 202). |
| PP1.1-S06 | Sign-in with account lockout | S01, S02, S03 | ~175 | `POST /auth/sign-in` with Redis lockout (5 in 15 min → 15 min), constant work, status checks, unverified 403, rehash. |
| PP1.1-S07 | Password reset | S03, S04, S05 | ~160 | `POST /auth/password/forgot` (always 202), `POST /auth/password/reset` (single-use, 1 h, revokes all sessions), template. |
| PP1.1-S08 | Re-authentication and password change | S03, S06 | ~110 | `POST /auth/reauthenticate`, `requireRecentAuth` (10 min), `POST /auth/password/change` (revokes other sessions). |
| PP1.1-S09 | Daily activity tracking | S03 | ~55 | Middleware recording `user_activity_days` once per user per UTC day (Redis-guarded). |
| PP1.1-S10 | Web session, sign-in and sign-out with full-stack E2E | S03, S05, S06 | ~425 | Real `useSession`, override removed, `SignInPage` (all error states, resend), sign-out in the nav, form-error helper, full-stack E2E job reading Mailpit. |
| PP1.1-S11 | Web sign-up and email verification | S01, S04, S05, S10 | ~365 | `SignUpPage` (rules, four consents with legal links), `CheckEmailPage`, `VerifyEmailPage` → `/onboarding`. |
| PP1.1-S12 | Web password reset | S07, S10 | ~190 | `ForgotPasswordPage`, `ResetPasswordPage`. |
| PP1.1-S13 | Web settings hub and password change | S08, S10 | ~255 | `/settings` hub, `/settings/account` with change password and a reusable `ReauthDialog`. |
| | **Total** | | **~3,160** | |

---

## 4. Detailed slice specifications

### PP1.1-S01 — Identity schema and published legal documents

> **Added from PM0.2-S10 (founder decision 2026-10-24, D-184):** implement the `EmailRecipients` port from the users table (`emailFor`-style lookup returning the current address, whether it is verified, and the account state). **Acceptance criterion:** "EmailRecipients implemented from the users table, with a test." Each P1.1 email template declares whether it needs a verified address (verification and password-reset templates may use the current unverified address).

**1. Identity**
- **Feature:** all identity tables exist in one migration, and the legal documents are published: the current versions of the Terms, Privacy Notice, Code of Conduct and IP notice are seeded in `legal_documents`, the API exposes them at `GET /legal/current`, and anyone can read them at `/legal/:doc` (current version) or `/legal/:doc/:version` (a specific version) in `PublicLayout`. Content is placeholder v0 Markdown until M0.4 T1 delivers the real texts.
- **Value:** LEG-04 (publish the documents); TRS-08 needs versioned documents to accept; every other slice needs the tables.

**2. Traceability**
- **SRS:** LEG-04; foundation for ACC-01–05, TRS-08, SEC-03, ADM-02.
- **Plan tasks:** P1.1 T1 (models, migration, seed), T9 (the `user_activity_days` table only), T10 (legal pages; your decision: Markdown). Files `apps/api/prisma/seed/legal-documents.ts`, `apps/api/src/modules/identity/http/legal.routes.ts`. Plan §9 migration row `p1_1_identity`.
- **Inherited acceptance:** global DoD: "New migrations apply cleanly on an empty database and on a database at the previous phase. `prisma migrate diff` shows no drift." Plan dependency: "placeholder v0 documents are allowed in development".

**3. Scope**
- **Included:**
  - Prisma models (plan data model, portable per §2.2):
    - `User` (`users`): `id`, `email`, `emailNormalized` UNIQUE, `passwordHash?`, `emailVerifiedAt?`, `status UserStatus @default(active)` (`active | suspended | banned | pending_deletion | deleted`), `suspendedUntil?`, `locale @default("en")`, `calendar Calendar @default(gregorian)`, `theme Theme @default(system)`, `lastActiveAt?`, `createdAt`, `updatedAt`.
    - `UserRole` (`user_roles`): `userId`, `role Role` (`member | curator | moderator | admin`), `@@id([userId, role])`.
    - `Session` (`sessions`): `id`, `tokenHash` UNIQUE, `userId` (FK cascade), `csrfToken`, `createdAt`, `lastSeenAt`, `expiresAt`, `reauthAt?`, `ipHash?`, `userAgent?`; index (`userId`).
    - `AuthToken` (`auth_tokens`): `id`, `userId` (FK cascade), `purpose AuthTokenPurpose` (`email_verify | password_reset | account_delete | email_change`), `tokenHash` UNIQUE, `expiresAt`, `usedAt?`, `payload Json?`, `createdAt`; index (`userId`, `purpose`).
    - `LegalDocument` (`legal_documents`): `id`, `type LegalDocumentType` (`terms | privacy | code_of_conduct | ip_notice`), `version`, `locale`, `url`, `publishedAt`, `@@unique([type, version, locale])`.
    - `Consent` (`consents`): `id`, `userId` (FK cascade), `kind` (string: `terms`, `privacy`, `code_of_conduct`, `data_hosting`; later `ai_personalization`), `documentVersion?`, `grantedAt`, `withdrawnAt?`; index (`userId`, `kind`).
    - `Profile` (`profiles`, minimal): `userId` PK/FK cascade, `displayName`, `createdAt`, `updatedAt`.
    - `UserActivityDay` (`user_activity_days`): `userId`, `day` (`DateTime @db.Date` is a native type attribute and is forbidden by plan §2.2, so `day` is stored as a `String` `YYYY-MM-DD` — portable and index-friendly), `@@id([userId, day])`.
  - Migration `p1_1_identity` (generated).
  - `apps/api/prisma/seed/legal-documents.ts`: idempotent upsert of the four documents, version `0`, locale `en`, `url` `/legal/<slug>` (`terms`, `privacy`, `conduct`, `ip`), `publishedAt` now. Wired into `db:seed`. Production deploys run it too (S12 of M0.2 pre-deploy runs migrations; the seed is added to the deploy runbook).
  - Identity module skeleton: `modules/identity/index.ts` with `register(container, router)`, added first in `src/modules/index.ts`.
  - `LegalDocumentRepository` port (`current(locale)` → latest `publishedAt` per type, falling back to `en`) and `PrismaLegalDocumentRepository`.
  - `GET /api/v1/legal/current?locale=en` → `{ data: [{ type, version, url }] }` (public). Schema `legalCurrentQuerySchema` / `legalDocumentSchema` in `packages/shared/src/schemas/legal.ts`.
  - Web: `apps/web/src/features/legal/pages/LegalDocumentPage.tsx` (lazy) for `/legal/:doc` and `/legal/:doc/:version`. It loads `apps/web/src/content/legal/<doc>/<version>.<locale>.md` through `import.meta.glob(..., { query: '?raw' })`, renders it with `react-markdown` (no raw HTML, plan §2.4), shows the version and publication note, and shows a "Draft placeholder — not legally binding" banner for version `0`. Unknown doc or version → NotFound. The current version per doc comes from `GET /legal/current`.
  - Placeholder Markdown files `content/legal/{terms,privacy,conduct,ip}/0.en.md` (content; 0 LOC).
  - Router: the M0.3 `/legal/:doc` "Coming soon" element is replaced; `/legal/:doc/:version` added.
  - Strings: `legal.json` additions (page titles, version label, draft banner).
- **Excluded:**
  - Real legal texts (M0.4 T1).
  - Legal acceptance (S04) and re-acceptance of new versions after sign-up (not in any P1.1 task; see G-3).
  - Translated legal documents (`am`, `om`) (P2.11, P3.9; the `locale` column supports them).
- **Behavior after:**
  - `npm run db:migrate && npm run db:seed` creates all identity tables and four v0 documents.
  - `GET /api/v1/legal/current` → the four entries with version `0`.
  - `/legal/terms` shows the placeholder Terms with the draft banner; `/legal/terms/0` the same; `/legal/terms/9` → NotFound.
- **Edge cases:**
  - Seed re-run is idempotent (upsert on `type, version, locale`).
  - `locale=am` with no `am` rows → `en` rows.
  - Two published versions of one type → only the latest `publishedAt` is current; both remain readable by version URL.
  - A `legal_documents` row whose Markdown file is missing → the page shows `ErrorState`, and a unit test fails (every seeded row must have a file).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/prisma/schema.prisma` | Existing (PM0.2-S05) | Identity models and enums | T1 |
| `apps/api/prisma/migrations/<ts>_p1_1_identity/` | New (generated, 0 LOC) | Migration | T1 |
| `apps/api/prisma/seed/legal-documents.ts`, `prisma/seed/index.ts` | New | v0 seed; seed entry point | T1 |
| `apps/api/src/modules/identity/index.ts` | New | Module registration | M0.2 module convention |
| `apps/api/src/modules/identity/application/ports.ts` | New | `LegalDocumentRepository` (other ports added by later slices) | Plan file table |
| `apps/api/src/modules/identity/infrastructure/prisma-legal-document.repository.ts` | New | Current versions query | T1 |
| `apps/api/src/modules/identity/http/legal.routes.ts` | New | `GET /legal/current` | Plan API table |
| `apps/api/src/modules/index.ts` | Existing (PM0.2-S07) | Register `identity` first | Session middleware order (S03) |
| `packages/shared/src/schemas/legal.ts` | New | Contracts | Plan §2.1 |
| `apps/web/src/features/legal/pages/LegalDocumentPage.tsx` | New | Render Markdown legal pages | T10, your decision |
| `apps/web/src/features/legal/api.ts` | New | `useLegalCurrent()` | Current versions |
| `apps/web/src/content/legal/**/0.en.md` | New (content, 0 LOC) | Placeholder texts | Plan dependency |
| `apps/web/src/app/router.tsx` | Existing (PM0.3-S06) | Legal routes | Wiring |
| `packages/shared/locales/en/legal.json` | Existing (PM0.3-S05) | Page strings | C-7 |
| `apps/api/package.json`, `apps/web/package.json` | Existing | `prisma.seed` config; `react-markdown` | Seed; dependency (A-9) |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `schema.prisma` | Modified | 100 |
| `prisma/seed/legal-documents.ts`, `seed/index.ts` | New | 40 |
| `modules/identity/index.ts` | New | 15 |
| `modules/identity/application/ports.ts` | New | 10 |
| `prisma-legal-document.repository.ts` | New | 30 |
| `modules/identity/http/legal.routes.ts` | New | 20 |
| `modules/index.ts` | Modified | 2 |
| `packages/shared/src/schemas/legal.ts` | New | 15 |
| `features/legal/pages/LegalDocumentPage.tsx` | New | 65 |
| `features/legal/api.ts` | New | 15 |
| `router.tsx` | Modified | 6 |
| `locales/en/legal.json` | Modified | 10 |
| `package.json` (both) | Modified | 7 |
| **Total** | | **~335** |

**6. Implementation steps**
1. Write the models and enums in `schema.prisma`; run `prisma migrate dev --name p1_1_identity`; check `prisma migrate diff` for no drift and apply on a database at the M0.2 state.
2. Write `test/integration/identity.schema.test.ts`: unique `email_normalized`; cascade deletes from `users` to sessions, tokens, consents, roles, profile; `user_activity_days` PK rejects duplicates.
3. Write the seed and its integration test (idempotent; four rows).
4. Write `identity.legal.test.ts` (cases in §7), then the port, repository, route and shared schemas; create the module and register it first.
5. Write `LegalDocumentPage.test.tsx` (renders Markdown, draft banner for v0, NotFound for unknown version, no raw HTML executed), plus `legal-content.test.ts` (every seeded `(type, version, locale)` has a Markdown file). Implement the page and routes.
6. Add E2E `legal.spec.ts`: `/legal/terms` renders on mobile and desktop with axe passing.

**7. Testing plan**
- **Integration:** schema constraints above; seed idempotency; `GET /legal/current` returns the latest version per type; `locale=am` falls back to `en`; a newer version supersedes v0.
- **`[SEC-01] authorization`:** `GET /legal/current` is public (anonymous → 200); no mutating endpoint exists.
- **Unit (web):** Markdown rendering without raw HTML (a `<script>` in a fixture renders as text); draft banner; NotFound.
- **E2E:** legal page renders; axe passes.
- **Regression risk:** a later version added to the seed without its Markdown file; `legal-content.test.ts` catches it.

**8. Acceptance criteria**
- The migration applies cleanly on an empty database and on one at the M0.2 state, with no drift.
- `GET /api/v1/legal/current` returns the four document types with their current version and URL.
- `/legal/terms`, `/legal/privacy`, `/legal/conduct` and `/legal/ip` render their placeholder text with a draft banner; specific versions are reachable by URL.

**9. Dependencies and integration**
- **Prerequisites:** M0.2 (S05 persistence, S07 module convention, S03 validation); M0.3 (S06 router and `/legal/:doc` placeholder, S05 `PublicLayout`, S07 `apiFetch`, S08 states).
- **Contracts provided:** the identity tables and enums; `LegalDocumentRepository.current(locale)`; `GET /legal/current`; legal page URLs and the Markdown file convention (new version = new file + seed row); the identity module registered first.
- **Downstream:** every other slice; P1.6 (IP notice for PRJ-07 links to `/legal/ip`); P1.12 (consents); P1.14 T23 (launch gate requires non-v0 documents).
- **Parallel:** yes, with S02.
- **Unresolved:** real texts from M0.4 T1 (not blocking).

**10. Definition of done:** global DoD (plan §2.7), plus the acceptance criteria above. Actual LOC: _to record_.

---

**Implementation notes (2026-10-28)**
- **Branch:** `slice/pp1.1-s01` (on top of S02); commits `4e55040` (database and API), `4404b01` (web), `b372db3` (lockfile). Not opened as a PR (from 2026-11-01).
- **Database:** migration `0001_p1_1_identity` with the eight identity tables as specified, plus `created_at`/`updated_at` on every non-join table (plan §2.2). Applied cleanly; `db:drift` shows no difference.
- **One shared list of published legal documents** (`packages/shared/src/constants/legal-documents.ts`), read by both the API seed and the web pages, so they can't disagree. *Deviation from the spec:* the web page doesn't call `GET /legal/current` (browser tests run without the API until S10). The endpoint exists for sign-up (S04) to record accepted versions.
- **Seed:** `npm run db:seed` (idempotent; Prisma's seed hook; runbook §10). v0 publication date 2026-10-28.
- **API:** identity module registered first; public `GET /api/v1/legal/current?locale=` (latest per type, English fallback; validation errors are 422).
- **`EmailRecipients` from the users table (D-184):** banned counts as suspended, and pending deletion as deleted.
- **Web:**
  - `/legal/:doc` and `/legal/:doc/:version` (lazy, adaptive layout), with the approved titles, "Version …" and "Published …" (D-230);
  - Markdown via `react-markdown` 10.1.0 without raw HTML;
  - the publication date is a calendar date shown as the same day in every timezone (a UTC-midnight bug caught in screenshots, now tested);
  - the `legal` namespace loads on demand.
- **D-229:**
  - v0 drafts show only in dev and test builds;
  - **production bundles only versions ≥ 1**, and the prod-bundle scan checks for the draft text;
  - production `/legal/*` shows "Page not found" until v1.
- **Footer labels** renamed "Privacy Notice", "IP Notice" (still hidden).
- **Tests:**
  - API: 2 route tests and 8 integration tests (unique email, cascades, activity PK, seed idempotency, current versions, newer version, locale fallback, recipients);
  - web: 6 unit tests (every document has its file, titles, banner, specific/unknown versions, production hides v0, date in any timezone, raw HTML not rendered);
  - browser: 4 legal pages plus "Page not found", with axe on phone and desktop.
  - Older tests that expected `/legal/terms` to be "Page not found" were updated for D-229.
- **Results (local):** lint (0 errors), format, typecheck, architecture and raw-SQL checks, unit (API 263, web 155, shared 27), integration 48, Playwright 71 + 7 skipped, tools 87, prod-bundle scan clean; first load 177.66 kB.
- **Dependencies:**
  - `react-markdown` 10.1.0 (2025-03-07). It adds **78 transitive packages**, all published before 2026-10-21 (7-day rule), with no existing package changed: @types/debug@4.1.13, @types/estree-jsx@1.0.5, @types/hast@3.0.5, @types/mdast@4.0.4, @types/ms@2.1.0, @types/unist@3.0.3, @ungap/structured-clone@1.4.0, bail@2.0.2, ccount@2.0.1, character-entities@2.0.2, character-entities-html4@2.1.0, character-entities-legacy@3.0.0, character-reference-invalid@2.0.1, comma-separated-tokens@2.0.3, decode-named-character-reference@1.3.0, devlop@1.1.0, estree-util-is-identifier-name@3.0.0, extend@3.0.2, hast-util-to-jsx-runtime@2.3.6, hast-util-whitespace@3.0.0, html-url-attributes@3.0.1, inline-style-parser@0.2.7, is-alphabetical@2.0.1, is-alphanumerical@2.0.1, is-decimal@2.0.1, is-hexadecimal@2.0.1, longest-streak@3.1.0, mdast-util-from-markdown@2.1.0, mdast-util-mdx-expression@2.0.1, mdast-util-mdx-jsx@3.2.0, mdast-util-mdxjs-esm@2.0.1, mdast-util-phrasing@4.1.0, mdast-util-to-hast@13.2.1, mdast-util-to-markdown@2.2.0, mdast-util-to-string@4.0.0, micromark@4.0.3, micromark-core-commonmark@2.0.4, micromark-factory-destination@2.0.1, micromark-factory-label@2.0.1, micromark-factory-space@2.1.0, micromark-factory-title@2.0.1, micromark-factory-whitespace@2.0.1, micromark-util-character@2.1.1, micromark-util-chunked@2.0.1, micromark-util-classify-character@2.0.1, micromark-util-combine-extensions@2.0.1, micromark-util-decode-numeric-character-reference@2.0.2, micromark-util-decode-string@2.0.1, micromark-util-edit-map@1.0.0, micromark-util-encode@2.0.1, micromark-util-html-tag-name@2.0.1, micromark-util-normalize-identifier@2.0.1, micromark-util-resolve-all@2.0.1, micromark-util-sanitize-uri@2.0.1, micromark-util-subtokenize@2.1.0, micromark-util-symbol@2.0.1, micromark-util-types@2.0.3, parse-entities@4.0.2, @types/unist@2.0.11, property-information@7.2.0, react-markdown@10.1.0, remark-parse@11.0.0, remark-rehype@11.1.2, space-separated-tokens@2.0.2, stringify-entities@4.0.4, style-to-js@1.1.21, style-to-object@1.0.14, trim-lines@3.0.1, trough@2.2.0, unified@11.0.5, unist-util-is@6.0.1, unist-util-position@5.0.0, unist-util-stringify-position@4.0.0, unist-util-visit@5.1.0, unist-util-visit-parents@6.0.2, vfile@6.0.3, vfile-message@4.0.3, zwitch@2.0.4.
  - The only production audit advisory is the known `body-parser` one (maintenance PR, D-208).

---

### PP1.1-S02 — Credential and account-state rules

**1. Identity**
- **Feature:** the pure rules and the hashing adapter every identity flow uses: the password policy (10–128 characters), single-use token generation (32 random bytes, base64url) with SHA-256 storage and purpose-based expiry (24 h verification, 1 h reset), the lockout rule (5 failures in 15 minutes → locked 15 minutes), account status rules (who may sign in, and why not), email normalization, and an Argon2id password hasher with `needsRehash` and a constant-work dummy verification.
- **Value:** ACC-01/04/05 and SEC-03 rules defined once and tested exhaustively; flows stay thin.

**2. Traceability**
- **SRS:** ACC-01 (password length), ACC-02 (24 h), ACC-04 (5 in 15 min → 15 min), ACC-05 (1 h, single use), SEC-03 (salted hashing).
- **Plan tasks:** P1.1 T2, T3. Files `modules/identity/domain/{user.ts, password-policy.ts, token.ts, lockout.ts}`, `infrastructure/argon2.hasher.ts`, port `PasswordHasher`.
- **Inherited acceptance:**
  - T2: "`passwordPolicy.validate(pw)`: length 10–128. `Token`: generate 32 random bytes as base64url; store SHA-256; `isExpired(now)`. `lockout.evaluate(failuresInWindow)`: ≥ 5 → locked. Unit tests."
  - T3: "`Argon2PasswordHasher` with a `needsRehash` check on sign-in."
  - Plan tests: "password policy; token expiry at 24 h and 1 h boundaries (fake clock); lockout at attempt 5 vs 6."

**3. Scope**
- **Included:**
  - `domain/password-policy.ts`: `validatePassword(pw)` → ok or `ValidationError` (`fieldErrors.password`); length counted in Unicode code points; no other rules (your decision).
  - `domain/token.ts`: `generateToken()` → `{ raw, hash }` (raw is base64url of 32 bytes; hash is hex SHA-256); `hashToken(raw)`; `TOKEN_TTL = { email_verify: 24 h, password_reset: 1 h }`; `isExpired(expiresAt, now)` (expired when `now > expiresAt`); `tokenState(token, now)` → `valid | expired | used`.
  - `domain/lockout.ts`: `LOCKOUT = { maxFailures: 5, windowSec: 900, lockSec: 900 }`; `evaluate(failuresInWindow)` → `locked` when ≥ 5.
  - `domain/user.ts`: `normalizeEmail(email)` (trim, lowercase; no provider-specific dot or plus folding); `signInEligibility(user, now)` → `ok | unverified | suspended(until) | banned | unavailable` where `pending_deletion` and `deleted` are `unavailable` (A-3) and `suspended` with `suspendedUntil ≤ now` is `ok` (A-2); `isVerified(user)`.
  - `application/ports.ts`: `PasswordHasher { hash(pw), verify(hash, pw), needsRehash(hash), verifyDummy(pw) }`.
  - `infrastructure/argon2.hasher.ts`: `argon2` with Argon2id, `memoryCost 19456` (19 MiB), `timeCost 2`, `parallelism 1` (plan SEC-03 values); `needsRehash` compares the encoded parameters; `verifyDummy` verifies against a fixed precomputed hash so a missing user costs the same time.
  - Shared limits: `packages/shared/src/constants/limits.ts` `auth: { passwordMin: 10, passwordMax: 128, nameMax: 100 }` so the web forms use the same values.
- **Excluded:** any persistence, HTTP or Redis (later slices).
- **Behavior after:** the rules are importable and fully unit-tested; hashing a password takes roughly tens of milliseconds and verifying a wrong one takes about as long as a right one.
- **Edge cases:**
  - 9, 10, 128 and 129 characters; emoji (multi-code-unit) passwords counted by code point.
  - Token exactly at expiry (`now === expiresAt`) is still valid; 1 ms later it is expired.
  - Lockout at failure count 4 (not locked) vs 5 (locked); the 6th attempt is the first one refused (plan: "lockout at attempt 5 vs 6").
  - `normalizeEmail(' A@Example.COM ')` → `a@example.com`.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/identity/domain/password-policy.ts` | New | Length rule | T2 |
| `apps/api/src/modules/identity/domain/token.ts` | New | Token generation, hashing, expiry | T2 |
| `apps/api/src/modules/identity/domain/lockout.ts` | New | Lockout rule | T2 |
| `apps/api/src/modules/identity/domain/user.ts` | New | Email normalization, sign-in eligibility | Plan file table |
| `apps/api/src/modules/identity/application/ports.ts` | Existing (S01) | `PasswordHasher` | Plan file table |
| `apps/api/src/modules/identity/infrastructure/argon2.hasher.ts` | New | Argon2id adapter | T3 |
| `packages/shared/src/constants/limits.ts` | Existing (PM0.2-S03) | `auth` limits | Shared with web forms |
| `apps/api/package.json` | Existing | `argon2` | Dependency (plan §1.2) |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `domain/password-policy.ts` | New | 15 |
| `domain/token.ts` | New | 35 |
| `domain/lockout.ts` | New | 15 |
| `domain/user.ts` | New | 40 |
| `application/ports.ts` | Modified | 8 |
| `infrastructure/argon2.hasher.ts` | New | 35 |
| `limits.ts` | Modified | 5 |
| `package.json` | Modified | 2 |
| **Total** | | **~155** |

**6. Implementation steps**
1. Write the unit tests for each domain file (cases in §3 edge cases and §7), with the fake clock from M0.2.
2. Implement the four domain files.
3. Write `argon2.hasher.test.ts` (hash and verify; wrong password false; `needsRehash` true for a hash made with lower `timeCost`; `verifyDummy` returns false and takes at least half the time of a real verify).
4. Implement the hasher; add the shared limits.
5. Run `npm run depcruise` (domain imports nothing from infrastructure).

**7. Testing plan**
- **Unit:** password lengths 9/10/128/129 and emoji; token generation length (43 base64url chars), hash determinism, expiry at 24 h and 1 h boundaries (fake clock); `tokenState` valid/expired/used; lockout 4 vs 5; eligibility for every status, including expired suspension; email normalization.
- **Unit (hasher):** as above, plus parameters encoded in the hash string match SEC-03 values.
- **Regression risk:** argon2 native module builds (Windows dev machines, CI, Render); prebuilt binaries cover Node 24 on the target platforms (risk R-2).

**8. Acceptance criteria**
- All unit tests pass, including the plan's boundary tests (24 h, 1 h, attempt 5 vs 6).
- Hashes use Argon2id with memory 19 MiB, time cost 2, parallelism 1.
- `npm run depcruise` passes.

**9. Dependencies and integration**
- **Prerequisites:** M0.2 (S03 `ValidationError`, S05 `Clock`).
- **Contracts provided:** `validatePassword`, `generateToken`/`hashToken`/`TOKEN_TTL`/`tokenState`, `LOCKOUT`/`evaluate`, `normalizeEmail`, `signInEligibility`, `PasswordHasher`, shared `limits.auth`.
- **Downstream:** S03–S08, S10–S13 (forms use `limits.auth`), P1.12 (deletion token TTL added to `TOKEN_TTL`), P2.5.
- **Parallel:** yes, with S01.
- **Unresolved:** A-2, A-3 (§10).

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: _to record_.

---

**Implementation notes (2026-10-27)**
- **Built on `slice/pp1.1-s02`** (on top of `slice/pm0.4-s52`), commit `1e6371d`; not pushed as a PR (PRs from 2026-11-01).
- **Files:**
  - `domain/password-policy.ts`: 10–128 code points; field error code `PASSWORD_LENGTH`, which the web form translates;
  - `domain/token.ts`: generate (32 bytes, base64url), SHA-256 hash, TTLs, expiry, token state;
  - `domain/lockout.ts`;
  - `domain/user.ts`: `normalizeEmail`, `signInEligibility` (A-2, A-3);
  - `application/ports.ts`: `PasswordHasher`;
  - `infrastructure/argon2.hasher.ts`;
  - shared `limits.auth`.
- **Hashing library (D-228): `@node-rs/argon2` 2.2.2.** It exports `Algorithm` as a TypeScript const enum, which `isolatedModules` can't import as a value, so the code uses its value `2` (Argon2id) with a type-only import. `verifyDummy` hashes a fixed dummy once per process with the same parameters.
- **Dependencies added (for the PR's transitive list):** `@node-rs/argon2` 2.2.2, plus 13 optional per-platform binaries at 2.2.2 (npm installs only the matching one): `android-arm-eabi`, `android-arm64`, `darwin-arm64`, `darwin-x64`, `freebsd-x64`, `linux-arm-gnueabihf`, `linux-arm64-gnu`, `linux-arm64-musl`, `linux-x64-gnu`, `linux-x64-musl`, `win32-arm64-msvc`, `win32-ia32-msvc`, `win32-x64-msvc`. No other package changed.
- **Tests:** 20 unit tests (password lengths 9/10/128/129 and emoji; token format, TTLs, the exact-expiry boundary, used state; lockout at 4/5/6; normalization; every eligibility branch; Argon2id parameters, salt, verify, malformed hash, `needsRehash`, dummy timing within 3×). All workspaces green; lint, format, architecture rules, typecheck.
- **Actual LOC:** about 140 production lines (estimate ~155).

---

### PP1.1-S03 — Session management and request guards

**1. Identity**
- **Feature:** secure, DB-backed sessions for the whole API. A `SessionService` creates sessions (random 32-byte cookie value, SHA-256 stored, CSRF token, hashed IP, user agent), resolves them, slides expiry (30 days of inactivity, written at most daily), and revokes one or all sessions of a user. A session middleware turns the `av_sid` cookie into `req.actor` and `req.session` on every request, revoking and clearing sessions of banned, deleted or pending-deletion users. `GET /auth/session` returns the current user and CSRF token; `POST /auth/sign-out` ends the session. Guards `requireAuth` and `requireVerified` and a CSRF middleware (header compared timing-safely with the session's token, plus an `Origin` check) protect later endpoints.
- **Value:** ACC-04 "secure session"; SEC-03 30-day inactivity; `req.actor` is "the contract every later module uses" (plan); ACC-03 foundation (`requireVerified`).

**2. Traceability**
- **SRS:** ACC-04 (secure session), SEC-03 (30-day inactivity), ACC-03 (foundation), C-1 (server-side enforcement), PRIV-01 (IP stored only as a salted hash).
- **Plan tasks:** P1.1 T6, T7; API rows `GET /auth/session`, `POST /auth/sign-out`; files `session.service.ts`, `prisma-session.repository.ts`, `session.middleware.ts`, `shared/http/middleware/{require-auth.ts, require-verified.ts, csrf.ts}`; cookie spec `av_sid; HttpOnly; Secure; SameSite=Lax; Path=/`, Max-Age 30 d, refreshed when `last_seen_at` is older than 1 day. Plan §2.1 CSRF allow-list.
- **Inherited acceptance:**
  - Plan tests: "CSRF timing-safe compare"; "[SEC-03] session expires after 30 days of inactivity"; "CSRF: mutating without the header → 403 `CSRF_INVALID`".
  - DoD: "Cookies have the correct flags (asserted in an integration test)." "No password, token or cookie appears in the logs (log-capture test)."

**3. Scope**
- **Included:**
  - `application/ports.ts`: `SessionRepository` (`create`, `findByTokenHash`, `touch(id, lastSeenAt, expiresAt)`, `setReauth(id, at)`, `delete(id)`, `deleteAllForUser(userId, exceptId?)`), `UserRepository.findById` (more methods in S04/S06).
  - `application/session.service.ts`: `create(tx?, userId, { ip, userAgent }) → { cookieValue, session }`; `resolve(cookieValue, now) → { session, user } | null` (expired → deleted, returns null); `slideIfStale(session, now)` (writes when `lastSeenAt` is older than 1 day: `lastSeenAt = now`, `expiresAt = now + 30 d`); `revoke(sessionId)`; `revokeAll(userId, { except? })`; `toSessionUser(user, roles, profile)`.
  - `infrastructure/prisma-session.repository.ts`, `infrastructure/prisma-user.repository.ts` (read methods for this slice).
  - `http/session-cookie.ts`: `setSessionCookie(res, value)` and `clearSessionCookie(res)` with `HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`, cookie name from `SESSION_COOKIE_NAME` (default `av_sid`).
  - `http/session.middleware.ts`: reads the cookie; on a valid session sets `req.actor = { userId, roles, emailVerified, status }`, `req.session`; slides expiry and re-sets the cookie when it slid; if the user is `banned`, `deleted` or `pending_deletion`, revokes the session, clears the cookie and continues as anonymous; any other case → `anonymousActor`. Mounted by the identity module before all module routers.
  - `IP_HASH_SALT` config (secret, required in production): `ipHash = HMAC-SHA256(salt, ip)` (A-13).
  - `shared/http/middleware/require-auth.ts` (`UnauthenticatedError` when anonymous), `require-verified.ts` (`EmailNotVerifiedError` when `!actor.emailVerified`).
  - `shared/http/middleware/csrf.ts`: for `POST/PUT/PATCH/DELETE`: if the route is on the allow-list (`/auth/sign-in`, `/auth/sign-up`, `/auth/password/forgot`, `/auth/password/reset`, `/auth/verify-email`, `/auth/verification/resend`), only the `Origin` check applies; otherwise requires a session and `X-CSRF-Token` equal to `session.csrfToken` (`crypto.timingSafeEqual` on equal-length buffers) and an allowed `Origin` (`APP_ORIGIN`, `API_ORIGIN`) when the header is present. Failure → 403 `CSRF_INVALID`. Applied globally after the session middleware.
  - `http/auth.routes.ts` (created here): `GET /auth/session` → `{ data: { user: SessionUser | null, csrfToken: string | null } }` with `Cache-Control: no-store`; `POST /auth/sign-out` (session + CSRF) → 204, deletes the session and clears the cookie (idempotent: without a session → 204).
  - Shared contracts: `packages/shared/src/schemas/auth.ts` with `sessionUserSchema` (`{ id, email, displayName, emailVerified, roles, status, locale, calendar }`) and `sessionResponseSchema`.
  - Error codes `CSRF_INVALID`, `REAUTH_REQUIRED` (used in S08) added to `codes.ts`; messages added to `packages/shared/locales/en/errors.json` (the M0.3 coverage test requires them).
  - Express `Request` augmentation: `actor: Actor`, `session?: SessionRecord`.
  - Test helper (test code, 0 LOC): `test/helpers/auth.ts` — `createVerifiedUser(overrides)` (via repositories), `signInAs(app, user)` returning `{ agent, user, csrf }` using `SessionService.create` directly (until S06 provides real sign-in), `asVisitor(app)` (plan §2.6).
  - Log-capture test harness: `test/helpers/log-capture.ts` (captures pino output for an app instance) and `identity.logs.test.ts`, which later slices extend with their flows.
- **Excluded:**
  - Sign-in, sign-up, verify (S04–S06); `requireRecentAuth` (S08); `requireRole` (P1.2).
  - Activity tracking (S09).
  - Listing or managing other devices' sessions (not in the plan).
- **Behavior after:**
  - With a session created by the test helper, `GET /auth/session` returns the user and a CSRF token; without a cookie → `{ user: null, csrfToken: null }`.
  - `POST /auth/sign-out` without `X-CSRF-Token` → 403 `CSRF_INVALID`; with it → 204 and the cookie cleared.
  - A session idle for 30 days + 1 s is rejected and deleted.
- **Edge cases:**
  - Cookie with a value that matches no session → anonymous, cookie cleared.
  - Two concurrent requests both sliding the same session → one write wins; both succeed.
  - `X-CSRF-Token` of a different length → 403 without calling `timingSafeEqual` (it throws on unequal lengths).
  - `Origin` header absent (non-browser clients) → allowed if the token matches; present and not allowed → 403.
  - Supertest over HTTP does not resend `Secure` cookies automatically; integration tests assert the `Set-Cookie` attributes and send the `Cookie` header explicitly.
  - Session cookie value never logged (M0.2 redaction covers `req.headers.cookie` and `res.headers["set-cookie"]`; the log-capture test asserts it).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/identity/application/ports.ts` | Existing (S01) | `SessionRepository`, `UserRepository` (read) | Plan file table |
| `apps/api/src/modules/identity/application/session.service.ts` | New | Session lifecycle | T6 |
| `apps/api/src/modules/identity/infrastructure/prisma-session.repository.ts` | New | Session persistence | T6 |
| `apps/api/src/modules/identity/infrastructure/prisma-user.repository.ts` | New | User reads (extended later) | T6 |
| `apps/api/src/modules/identity/http/session-cookie.ts` | New | Cookie flags | Plan cookie spec |
| `apps/api/src/modules/identity/http/session.middleware.ts` | New | Cookie → `req.actor` | T6 |
| `apps/api/src/modules/identity/http/auth.routes.ts` | New | `GET /auth/session`, `POST /auth/sign-out` | Plan API table |
| `apps/api/src/modules/identity/index.ts` | Existing (S01) | Mount middleware and routes | Wiring |
| `apps/api/src/shared/http/middleware/require-auth.ts` | New | Guard | Plan file table |
| `apps/api/src/shared/http/middleware/require-verified.ts` | New | ACC-03 guard | Plan file table |
| `apps/api/src/shared/http/middleware/csrf.ts` | New | CSRF | T7 |
| `apps/api/src/shared/http/types.d.ts` | Existing (PM0.2-S02) | `req.actor`, `req.session` | Typing |
| `apps/api/src/config/env.ts`, `.env.example`, `render.yaml` | Existing | `IP_HASH_SALT` (secret, `sync: false`) | PRIV-01 |
| `packages/shared/src/schemas/auth.ts` | New | `SessionUser`, session response | Plan API contracts |
| `packages/shared/src/errors/codes.ts`, `packages/shared/locales/en/errors.json` | Existing | `CSRF_INVALID`, `REAUTH_REQUIRED` | Error contract |
| `apps/api/test/helpers/{auth,log-capture}.ts` | New (test, 0 LOC) | Plan §2.6 helpers | Tests |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `application/ports.ts` | Modified | 18 |
| `application/session.service.ts` | New | 90 |
| `infrastructure/prisma-session.repository.ts` | New | 50 |
| `infrastructure/prisma-user.repository.ts` | New | 25 |
| `http/session-cookie.ts` | New | 22 |
| `http/session.middleware.ts` | New | 55 |
| `http/auth.routes.ts` | New | 35 |
| `identity/index.ts` | Modified | 12 |
| `shared/http/middleware/require-auth.ts` | New | 10 |
| `shared/http/middleware/require-verified.ts` | New | 10 |
| `shared/http/middleware/csrf.ts` | New | 45 |
| `shared/http/types.d.ts` | Modified | 6 |
| `env.ts`, `.env.example`, `render.yaml` | Modified | 8 |
| `packages/shared/src/schemas/auth.ts` | New | 15 |
| `codes.ts`, `errors.json` | Modified | 6 |
| **Total** | | **~410** |

**6. Implementation steps**
1. Write `csrf.test.ts` (unit): equal tokens pass; different tokens of equal length fail; different lengths fail without throwing; allow-listed path skips the token check; disallowed `Origin` fails.
2. Write `session.service.test.ts` (unit, in-memory repository fake, fake clock): create returns a 43-character cookie value and stores only its hash; resolve within 30 days slides only when stale > 1 day; resolve at 30 d + 1 s returns null and deletes; `revokeAll` with `except`.
3. Implement ports, service, repositories, cookie helper, middleware, guards, CSRF and routes; register them in the identity module (middleware first, CSRF after it, routes).
4. Write `test/helpers/auth.ts` and `log-capture.ts`.
5. Write `identity.session.test.ts` (integration, cases in §7) and make it pass.
6. Add the error codes and messages; add `IP_HASH_SALT` to config, `.env.example` and `render.yaml` (`sync: false`).

**7. Testing plan**
- **Integration (`identity.session.test.ts`):**
  - `GET /auth/session` anonymous → `{ user: null, csrfToken: null }`, `Cache-Control: no-store`.
  - With a helper session → `SessionUser` fields and a CSRF token.
  - Cookie flags on a slid session's `Set-Cookie`: `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, `Max-Age=2592000` (DoD).
  - [SEC-03] fake clock +29 d 23 h → valid; a session last seen 30 d + 1 s ago → anonymous and the row is deleted.
  - Sliding: a request 2 days after `lastSeenAt` updates `expiresAt`; a request 1 hour after does not write.
  - Banned user's session → anonymous, row deleted, cookie cleared; suspended user's session → still resolves (P1.11 decides whether suspension revokes sessions; plan TRS-04 says suspend revokes sessions, done there).
  - Sign-out: without CSRF header → 403 `CSRF_INVALID` (plan test); with header → 204, row deleted, cookie cleared; repeated → 204.
  - `ip_hash` is stored and is not the raw IP; `user_agent` is stored.
- **`[SEC-01] authorization`:** sign-out as visitor → 204 (idempotent, no data); a second user's CSRF token with the first user's cookie → 403.
- **Log capture:** a request with the session cookie and CSRF header produces no log line containing either value.
- **Regression risk:** a later module registered before identity would run without `req.actor`; identity is first in `modules/index.ts`, and a test asserts `req.actor` is set for a module route.

**8. Acceptance criteria**
- A valid `av_sid` cookie yields `req.actor` with the user's id, roles, verification and status on every route; an invalid or expired one yields `anonymousActor`.
- Sessions expire after 30 days of inactivity and slide at most once per day.
- Mutating requests without a valid CSRF token (outside the allow-list) return 403 `CSRF_INVALID`.
- Cookie flags and the absence of secrets in logs are asserted by integration tests.

**9. Dependencies and integration**
- **Prerequisites:** S01 (tables), S02 (token generation and hashing). M0.2 S03 (errors, `Actor`), S05, S11 (rate limits read `req.actor.userId`).
- **Contracts provided:**
  - `req.actor`, `req.session` on every request.
  - `SessionService.create/resolve/revoke/revokeAll`.
  - `requireAuth`, `requireVerified`, the CSRF middleware and its allow-list.
  - `GET /auth/session` and `POST /auth/sign-out`.
  - Test helpers `createVerifiedUser`, `signInAs`, `asVisitor`, log capture.
- **Downstream:** S05 (session on verify), S06, S07 (revoke all), S08, S09, S10 (web session), P1.2 (`requireRole`, roles in `Actor`), P1.11 and P1.12 (`revokeAll` on suspension and deletion), every later endpoint.
- **Parallel:** with S04 (S04 does not need sessions).
- **Unresolved:** none.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: ~550 production lines with comments (estimate 410).

**Implementation notes (2026-10-28)**
- **Branch:** `slice/pp1.1-s03` (on top of S01); commit `d2de4a5`. Not opened as a PR (from 2026-11-01).
- **Session service** as specified: the cookie value is 32 random bytes (43 characters) and only its SHA-256 hash is stored; CSRF token; `ip_hash` = HMAC-SHA256 with `IP_HASH_SALT`; user agent cut to 512 characters. `resolve()` deletes expired sessions and sessions of missing, banned, deleted or pending-deletion accounts, and slides the expiry when the last write is over a day old. Suspended accounts keep their sessions (P1.11).
- **Lifetime rules** (30 days, slide after 1 day, which statuses end sessions) live in `domain/session.ts`.
- **Cookie:** `av_sid; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000` (asserted in an integration test). Cleared when the cookie matches no usable session.
- **Deviations from the spec (approved, D-231):**
  - *CSRF without a session:* the token check applies only when there is a session. Without one there is no signed-in authority to misuse, and the guards answer 401 where a route needs a member. This makes sign-out as a visitor return 204, as the spec's own test expects. The Origin check still applies to every mutating request.
  - *`IP_HASH_SALT` on Render* uses `generateValue: true` (like `SESSION_SECRET` and `RATE_LIMIT_PEPPER`, D-182) instead of `sync: false`, so nobody has to type a secret into the dashboard. PR previews get a fresh random value.
  - *Layer rule (D-153):* `http/` reads `SESSION_TTL_MS` and `anonymousActor` through the application layer (`session.service.ts` and the new `shared/application/actor.ts` re-export).
- **Container:** a `logger` override, used only by the log-capture test helper.
- **Error messages (approved, D-231):**
  - `CSRF_INVALID`: "This page is out of date. Refresh it and try again."
  - `REAUTH_REQUIRED`: "For your security, please enter your password again to continue."
- **Tests:**
  - unit: lifetime rules (3), session service (7), CSRF (6), guards (3), shared schemas (2);
  - integration `identity.session.test.ts` (14): visitor and member session, unknown cookie cleared, IP hash and user agent stored, cookie flags, slide once a day, SEC-03 (29 d 23 h valid; 30 d + 1 s rejected and deleted), banned vs suspended, sign-out without/with token, repeated, as a visitor, another user's token, foreign Origin, `req.actor` seen by another module (health log line has the user ID), no cookie value or CSRF token in any log line.
  - One web router test (from S01) timed out once under full-suite load while loading the legal chunk; its heading wait is now 5 s.
- **Results (local):** lint (0 errors), format, typecheck, architecture and raw-SQL checks, unit (API 283 + 2 skipped, web 155, shared 29), integration 62, tools 87, build.
- **Dependencies:** none added.

---

### PP1.1-S04 — Sign-up with legal and data-hosting consent

**1. Identity**
- **Feature:** a visitor submits name, email, password, acceptance of the current Terms, Privacy Notice and Code of Conduct, and the data-hosting consent. After validation the API always answers 202 "Check your email" (your decision). Behind that response:
  - **new email:** one transaction creates the unverified user, the `member` role, the profile, four consent rows (with versions and date) and a 24 h verification token, and publishes `UserSignedUp`; the outbox handler enqueues the verification email;
  - **existing unverified account:** older unused verification tokens are invalidated and a fresh verification email is sent; the submitted name and password are discarded (your decision);
  - **existing verified account:** its owner receives a "someone tried to sign up with your email" message with sign-in and reset links, at most once per hour.
- **Value:** ACC-01, TRS-08, LEG-01 (hosting consent), SEC-05 (sign-up rate limit), without account enumeration.

**2. Traceability**
- **SRS:** ACC-01, TRS-08, LEG-04 (acceptance recorded), LEG-01 (data-hosting consent), SEC-05 (sign-up), COM-03 (essential emails, no unsubscribe link).
- **Plan tasks:** P1.1 T4 (session creation moved to S05 by your decision), T11 (verify template). API row `POST /auth/sign-up` (modified: 202, no 409). Files `auth.service.ts`, `prisma-*.repository.ts`, `identity/email/verify-email.ts`, `packages/shared/src/schemas/auth.ts`, `packages/shared/locales/en/{auth,email}.json`.
- **Inherited acceptance:** plan tests "[ACC-01] sign-up creates an unverified user and sends exactly one email; a 9-char password → 422; missing legal acceptance → 422; an old document version → 422; consents recorded with versions (TRS-08)" and "Rate limit: the 6th sign-up per hour from one IP → 429" — **amended by D-188/D-232: the 21st** (20 sign-ups per hour per IP address).

**3. Scope**
- **Included:**
  - Contract `signUpRequestSchema`: `{ name: 1–100 trimmed, email, password: 10–128, acceptedDocuments: [{ type: 'terms'|'privacy'|'code_of_conduct', version }], dataHostingConsent: true }`; response `{ data: { status: 'check_email' } }`.
  - Route `POST /auth/sign-up`: `validate`, `rateLimit('signUp')`, CSRF allow-listed (Origin check only).
  - `AuthService.signUp(input, ctx)`:
    1. `validatePassword`; normalize the email.
    2. Load current legal versions (`LegalDocumentRepository.current('en')`); all three types must be accepted at their current version, and `dataHostingConsent` must be `true`, else 422 `LEGAL_ACCEPTANCE_REQUIRED` with `details.current` listing the current versions.
    3. Hash the password with Argon2id **in every branch** (the result is discarded for existing emails), so all branches cost about the same.
    4. Look up the user by normalized email and take one of the three branches above. Each branch writes exactly one outbox event in a transaction (`UserSignedUp`, `VerificationRequested`, or `SignUpAttemptedOnExistingAccount`), so response timing and side effects look the same from outside.
    5. Return `{ status: 'check_email' }`.
  - Consents: `terms`, `privacy`, `code_of_conduct` with their accepted versions, and `data_hosting` with the Privacy Notice version (A-12); `grantedAt = clock.now()`.
  - Repositories: `UserRepository.create(tx, { user, role: 'member', profile })`, `findByEmailNormalized`; `AuthTokenRepository.create`, `invalidateUnused(tx, userId, purpose)`; `ConsentRepository.createMany`.
  - Domain events in `DomainEventMap`: `UserSignedUp { userId }`, `VerificationRequested { userId }`, `SignUpAttemptedOnExistingAccount { userId }`. How the raw verification token reaches the email without being stored is described in the design note below.
  - **Design note (token delivery):** the raw token must reach the email but must not be stored. The handler receives `{ userId, tokenRaw }` in the outbox payload. Because outbox rows are a plain table, the raw token would be stored in `outbox_events.payload` until purge. To avoid that, the token is generated **inside the outbox handler** instead: the transaction writes the event only; the handler (worker) creates the token row (invalidating older unused ones) and enqueues `email.send` with the link. The transaction still guarantees the event exists if the user was created.
  - Outbox handlers (`modules/identity/application/handlers.ts`): `UserSignedUp` and `VerificationRequested` → create a verify token, enqueue `email.send` (`templateId: 'verify-email'`, link `${APP_ORIGIN}/verify-email?token=<raw>`); `SignUpAttemptedOnExistingAccount` → if `RateLimiter.hit('signup-notice:<userId>', 3600, 1)` allows, enqueue `email.send` (`templateId: 'signup-existing-account'`, links to `/sign-in` and `/forgot-password`) (A-5).
  - Email templates (`modules/identity/email/verify-email.ts`, `signup-existing-account.ts`) with `defineEmailTemplate`; strings in `packages/shared/locales/en/email.json`. No unsubscribe link (essential, COM-03).
  - Error code `LEGAL_ACCEPTANCE_REQUIRED` and its message.
- **Excluded:**
  - Verification and session (S05); resend endpoint (S05).
  - The sign-up page (S11).
  - Re-acceptance of new legal versions by existing users (G-3).
- **Behavior after:**
  - A valid sign-up for a new email returns 202, creates an unverified user with role `member`, profile and four consents, and Mailpit (or the fake mailer) receives one verification email.
  - The same request for an existing verified email returns the same 202, creates nothing, and the owner gets one notice email (a second attempt within the hour sends nothing).
  - For an existing unverified email: same 202; the previous link stops working and a new verification email arrives.
- **Edge cases:**
  - Validation errors (9-character password, missing consent, old version) return 422 before any lookup, so they reveal nothing about the email.
  - Concurrent sign-ups for the same new email → the unique index on `email_normalized` makes one fail; the service catches the conflict and treats it as the "existing unverified" branch (still 202).
  - The email is stored as entered (`email`) and normalized (`email_normalized`).
  - The 21st sign-up per hour from one IP → 429 `RATE_LIMITED` (applies to all branches). The limit is 20 per hour per address (D-188, D-232): many Ethiopian users share one IP (campuses, offices, mobile networks).
  - Logs never contain the password, token or email body (log-capture test extended).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `packages/shared/src/schemas/auth.ts` | Existing (S03) | `signUpRequestSchema`, response | Plan API contracts |
| `apps/api/src/modules/identity/application/auth.service.ts` | New | `signUp` | T4 |
| `apps/api/src/modules/identity/application/handlers.ts` | New | Outbox handlers → tokens and emails | T4 |
| `apps/api/src/modules/identity/application/events.ts` | New | `DomainEventMap` augmentation | Outbox contract |
| `apps/api/src/modules/identity/application/ports.ts` | Existing | `AuthTokenRepository`, `ConsentRepository`, user write methods | Plan file table |
| `apps/api/src/modules/identity/infrastructure/prisma-user.repository.ts` | Existing (S03) | `create`, `findByEmailNormalized` | T4 |
| `apps/api/src/modules/identity/infrastructure/prisma-auth-token.repository.ts` | New | Token rows | T4 |
| `apps/api/src/modules/identity/infrastructure/prisma-consent.repository.ts` | New | Consent rows | TRS-08 |
| `apps/api/src/modules/identity/email/verify-email.ts`, `signup-existing-account.ts` | New | Templates | T11, your decision |
| `apps/api/src/modules/identity/http/auth.routes.ts` | Existing (S03) | `POST /auth/sign-up` | Plan API table |
| `apps/api/src/modules/identity/index.ts` | Existing | Register service, handlers, templates | Wiring |
| `packages/shared/locales/en/email.json` | Existing (PM0.2-S10) | Template strings | C-7 |
| `packages/shared/src/errors/codes.ts`, `locales/en/errors.json` | Existing | `LEGAL_ACCEPTANCE_REQUIRED` | Error contract |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `schemas/auth.ts` | Modified | 25 |
| `application/auth.service.ts` | New | 105 |
| `application/handlers.ts` | New | 55 |
| `application/events.ts` | New | 12 |
| `application/ports.ts` | Modified | 20 |
| `prisma-user.repository.ts` | Modified | 40 |
| `prisma-auth-token.repository.ts` | New | 40 |
| `prisma-consent.repository.ts` | New | 18 |
| `email/verify-email.ts`, `email/signup-existing-account.ts` | New | 30 |
| `http/auth.routes.ts` | Modified | 20 |
| `identity/index.ts` | Modified | 15 |
| `locales/en/email.json` | Modified | 20 |
| `codes.ts`, `errors.json` | Modified | 4 |
| **Total** | | **~405** |

**6. Implementation steps**
1. Write `identity.sign-up.test.ts` (integration, cases in §7) using the fake mailer and running the outbox dispatcher and the `email.send` processor in-process (`pollOnce`, job processor called directly). It fails.
2. Add the shared schema and error code.
3. Implement repositories and ports.
4. Implement `AuthService.signUp` with the three branches and the conflict fallback.
5. Implement the events, handlers and templates; register them.
6. Attach the route with `validate` and `rateLimit('signUp')`.
7. Extend `identity.logs.test.ts` with a sign-up (no password, token or link in logs).

**7. Testing plan**
- **Integration (`identity.sign-up.test.ts`):**
  - [ACC-01] new email → 202 `check_email`; user unverified with role `member` and profile; exactly one email (verify template, link contains a token whose hash is in `auth_tokens`, purpose `email_verify`, expires in 24 h).
  - [ACC-01] 9-character password → 422 with `fieldErrors.password`; name of 101 characters → 422.
  - [TRS-08] missing acceptance → 422 `LEGAL_ACCEPTANCE_REQUIRED`; an old version (after seeding v1) → 422 with `details.current`; `dataHostingConsent: false` → 422.
  - [TRS-08] consents: four rows with kinds, versions and `grantedAt` = fake clock time.
  - Existing verified email → 202, no new user, one notice email; a second attempt within the hour → no email; after 1 hour → one more.
  - Existing unverified email → 202; the old token is marked used/invalid; one new verification email; the stored password hash and name are unchanged.
  - Same response body and status for the three branches; response time within the same order of magnitude (a coarse check: no branch skips the Argon2 hash; asserted with a hasher spy, not wall-clock).
  - Concurrent identical new sign-ups → both 202; one user row.
  - [SEC-05] 21st sign-up from one IP within an hour → 429 (20 per hour, D-188, D-232).
- **`[SEC-01] authorization`:** public endpoint; a signed-in caller gets the same behavior (no session effects).
- **Log capture:** no password, raw token or verification link in logs.
- **Regression risk:** a future change returning different statuses per branch; the "same response" test guards enumeration.

**8. Acceptance criteria**
- A new visitor's sign-up creates an unverified account with recorded consents (four kinds with versions and dates) and sends exactly one verification email (ACC-01, TRS-08).
- Sign-up responses are identical for new, unverified and verified emails, and no endpoint returns `EMAIL_TAKEN`.
- Missing or outdated legal acceptance, or a missing data-hosting consent, returns 422.
- The raw verification token is never stored in the database (only its hash) and never logged.

**9. Dependencies and integration**
- **Prerequisites:** S01 (tables, legal repository), S02 (policy, tokens, hasher). M0.2 S08 (outbox), S10 (`email.send`, templates), S11 (`signUp` policy, `RateLimiter`).
- **Contracts provided:** `AuthService.signUp`; `UserRepository.create/findByEmailNormalized`; `AuthTokenRepository`; `ConsentRepository` (reused by P1.12, P3.10); events `UserSignedUp`, `VerificationRequested`, `SignUpAttemptedOnExistingAccount`; templates `verify-email`, `signup-existing-account`; the "token created in the handler" pattern (reused by S07).
- **Downstream:** S05 (verify), S07 (pattern), S11 (page), P1.2 (audit may subscribe to `UserSignedUp`), P1.13 (sign-up metrics).
- **Parallel:** yes, with S03.
- **Unresolved:** A-5, A-12.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: _to record_.

**Approved copy (D-231)**
- `LEGAL_ACCEPTANCE_REQUIRED`: "To create an account, please accept the Terms of Service, Privacy Notice and Code of Conduct, and agree to how your data is hosted." The consent wording on the form stays a placeholder until counsel answers (D-228).
- Verify email: subject "Confirm your email for AyoungVest"; "Welcome to AyoungVest. Please confirm your email address to finish creating your account."; button "Confirm email address"; "This link works for 24 hours. If it expires, you can ask for a new one from the sign-in page." (item 7 adjusted: unverified accounts can't sign in).
- Existing-account notice: subject "Someone tried to sign up with your email"; "Someone tried to create a new AyoungVest account with this email address. You already have an account, so no new account was created."; "If this was you, sign in with your existing password. Forgot it? You can reset it from the sign-in page."; one button "Sign in" (instead of sign-in and reset links).


**Implementation notes (2026-10-28)**
- **Branch:** `slice/pp1.1-s04` (on top of S03); commit `286c088`. Not opened as a PR (from 2026-11-01).
- **Flow as specified:** always 202 `check_email`; the password is hashed in every branch; each branch writes one outbox event in one transaction; a concurrent sign-up that loses the unique-email race continues as an existing account.
- **Legal check:** the three documents must match the versions currently published in English. Otherwise the answer is 422 `LEGAL_ACCEPTANCE_REQUIRED`, with `details.current` listing the three versions. If a required document isn't published at all, that is a deployment fault (500), not a user error. `ValidationError` gained an optional `extra` argument for these details.
- **Token delivery (design note):** the outbox handler creates the token in the worker; outbox rows hold only the user ID (tested: the raw token is in no row). The email's idempotency key is the token's ID, not the event's. If a handler reruns after a crash, the newest email carries a working link: the worst case is a duplicate email, never a dead link.
- **Existing-account notice:** at most one an hour per account (`RateLimiter`, A-5), with one "Sign in" button (D-231).
- **Wiring:** the identity module exports `registerEmailTemplates` and `registerOutboxHandlers`, called from `jobs/index.ts`, where the `email.send` worker and dispatcher run (separate or in-process, D-178). The email queue is a small port (`AccountEmailQueue`), so `application/` doesn't import the jobs code.
- **Rate limit:** 20 sign-ups per hour per IP address (D-188, confirmed in D-232); the test checks that the 21st is refused. The spec above now says the same.
- **Field error codes** (for the S11 page): `NAME_LENGTH`, `EMAIL_INVALID`, `PASSWORD_LENGTH`, `LEGAL_ACCEPTANCE_REQUIRED`.
- **Tests:**
  - shared schema: 3;
  - integration `identity.sign-up.test.ts` (12), end to end through the outbox dispatcher and the `email.send` worker with a fake mailer:
    - new account, consents, 422 cases and the old version;
    - verified and unverified existing accounts;
    - the same answer and an Argon2 hash in every branch;
    - concurrent sign-ups, the rate limit, a signed-in caller, a foreign Origin;
    - logs contain no password, token, link or email address.
- **Results (local):** lint (0 errors), format, typecheck, architecture and raw-SQL checks, unit (API 283 + 2 skipped, web 155, shared 32), integration 74, tools 87, build.
- **Dependencies:** none added.

---

### PP1.1-S05 — Email verification and resend

**1. Identity**
- **Feature:** following the verification link verifies the email **and signs the user in** (your decision): `POST /auth/verify-email { token }` checks the token (24 h, single use), sets `email_verified_at`, marks the token used, creates a session and sets the cookie, all in one transaction. Expired links return 410 `TOKEN_EXPIRED`; used or unknown links return 400 `TOKEN_INVALID`. `POST /auth/verification/resend { email }` always returns 202 and, only for an existing unverified account, invalidates older links and sends a new one.
- **Value:** ACC-02 ("mark the email as verified and open profile setup"); the SRS scenario's "resend" link.

**2. Traceability**
- **SRS:** ACC-02, ACC-03 (resend link from the scenario), SEC-05 (resend rate limit).
- **Plan tasks:** P1.1 T5 (verify, resend), T4's "create the session" (moved here). API rows `POST /auth/verify-email`, `POST /auth/verification/resend` (modified: public, by email, always 202).
- **Inherited acceptance:** plan test "[ACC-02] a valid token verifies; at 24 h + 1 s → 410; reuse → 400".

**3. Scope**
- **Included:**
  - Contracts: `verifyEmailRequestSchema { token: string(43) }` → `{ data: { verified: true, user: SessionUser } }`; `resendVerificationRequestSchema { email }` → 202 `{ data: { status: 'check_email' } }`.
  - `AuthService.verifyEmail(token, ctx)`: hash → find `email_verify` token → `tokenState`: expired → `TOKEN_EXPIRED` (410); used or missing → `TOKEN_INVALID` (400); valid → transaction: set `emailVerifiedAt` (if not already), mark token used, `SessionService.create`; return the session user. A user who is banned or deleted cannot be signed in this way (`signInEligibility` checked; ineligible → `TOKEN_INVALID`, no session).
  - `AuthService.resendVerification(email)`: normalize; if a user exists and is unverified, publish `VerificationRequested` (handler from S04 invalidates older tokens and emails a new link); otherwise do nothing; always 202.
  - Routes with `validate`; `rateLimit('resendVerification')`; both CSRF allow-listed.
  - Rate-limit policy change (M0.2 policy table): `resendVerification` becomes `3/h per email` and `20/h per IP` (it was per user; there is no session now). **20 per IP, not 10 (D-233):** many users share one IP.
  - Error codes `TOKEN_EXPIRED` (410 — a new status; M0.2's error handler maps a `GoneError` added here to 410) and `TOKEN_INVALID` (400 via a `BadRequestError`); messages.
- **Excluded:** the verify and check-email pages (S11).
- **Behavior after:** a valid link verifies, returns the user, and sets the session cookie; the browser is signed in.
- **Edge cases:**
  - Already verified user following a still-unused link (e.g. from an earlier resend) → verified stays as is, token marked used, session created (harmless).
  - Two clicks on the same link in quick succession → the second sees `used` → 400 (the transaction marks it used with a conditional update).
  - Token at exactly 24 h → valid; 24 h + 1 s → 410.
  - Resend for an unknown email or a verified account → 202, no email.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `packages/shared/src/schemas/auth.ts` | Existing | Verify and resend contracts | Plan API |
| `apps/api/src/modules/identity/application/auth.service.ts` | Existing (S04) | `verifyEmail`, `resendVerification` | T5 |
| `apps/api/src/modules/identity/infrastructure/prisma-auth-token.repository.ts` | Existing (S04) | `findByHash`, conditional `markUsed` | T5 |
| `apps/api/src/modules/identity/infrastructure/prisma-user.repository.ts` | Existing | `markVerified` | T5 |
| `apps/api/src/modules/identity/http/auth.routes.ts` | Existing | Two routes | Plan API |
| `apps/api/src/shared/http/rate-limit-policies.ts` | Existing (PM0.2-S11) | `resendVerification` keys | Your decision consequence |
| `apps/api/src/shared/domain/errors.ts`, `shared/http/middleware/error-handler.ts` | Existing (PM0.2-S03) | `GoneError` → 410, `BadRequestError` → 400 | Plan status codes |
| `packages/shared/src/errors/codes.ts`, `locales/en/errors.json` | Existing | `TOKEN_EXPIRED`, `TOKEN_INVALID` | Error contract |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `schemas/auth.ts` | Modified | 12 |
| `auth.service.ts` | Modified | 50 |
| `prisma-auth-token.repository.ts`, `prisma-user.repository.ts` | Modified | 15 |
| `auth.routes.ts` | Modified | 20 |
| `rate-limit-policies.ts` | Modified | 4 |
| `errors.ts`, `error-handler.ts` | Modified | 14 |
| `codes.ts`, `errors.json` | Modified | 6 |
| **Total** | | **~120** |

**6. Implementation steps**
1. Write `identity.verify.test.ts` (cases in §7). It fails.
2. Add `GoneError`/`BadRequestError` and their mapping (unit tests in the M0.2 error-handler suite).
3. Implement the repository methods and the two service methods; attach routes.
4. Update the rate-limit policy and its policy-table test.
5. Extend the log-capture test (verify request does not log the token).

**7. Testing plan**
- **Integration (`identity.verify.test.ts`):**
  - [ACC-02] sign up, read the token from the fake mailer, verify → 200, `user.emailVerified = true`, session cookie set with the S03 flags, `GET /auth/session` now returns the user.
  - [ACC-02] fake clock 24 h + 1 s → 410 `TOKEN_EXPIRED`; reuse → 400 `TOKEN_INVALID`; random token → 400.
  - A banned user's valid token → 400, no session.
  - Resend for an unverified account → 202, one new email, old token no longer valid; unknown email → 202, no email; verified account → 202, no email.
  - Resend rate limit: 4th request for one email within an hour → 429.
- **`[SEC-01] authorization`:** both endpoints public; verifying someone else's token signs in as that account (expected: token = proof of email ownership); no data about other accounts in any response.
- **Regression risk:** the session must be created only after the token is marked used in the same transaction (tested by the double-click case).

**8. Acceptance criteria**
- A valid verification link within 24 hours marks the email verified and returns a signed-in session (ACC-02).
- Expired links return 410, reused or unknown links 400.
- Resend never reveals whether an email exists or is verified.

**9. Dependencies and integration**
- **Prerequisites:** S03 (`SessionService`, cookie), S04 (token repository, `VerificationRequested` handler).
- **Contracts provided:** `POST /auth/verify-email` (signs in); `POST /auth/verification/resend` (public, by email); `GoneError`/`BadRequestError` mapping (reused by S07).
- **Downstream:** S06 (unverified 403 offers resend), S10/S11 (pages), P1.3 (onboarding after verification).
- **Parallel:** with S06, S07.
- **Unresolved:** none.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: ~200 production lines with comments (estimate 120).

**Approved copy (D-233)**
- `TOKEN_EXPIRED`: "This link has expired. You can ask for a new one from the sign-in page."
- `TOKEN_INVALID`: "This link isn't valid or has already been used. If you've already confirmed your email, you can sign in."

**Implementation notes (2026-10-31)**
- **Branch:** `slice/pp1.1-s05` (on top of S04); commit `95cf313`. Not opened as a PR.
- **Verify:** as specified, in one transaction. `markUsed` is a conditional update, so two clicks at once give one 200, one 400 and one session. An account that is banned, deleted or pending deletion gets `TOKEN_INVALID` and is not verified. A malformed token is 422 (`TOKEN_INVALID` field code).
- **Addition to the spec:** if the browser already had a session, it is ended when the link signs in another account, because its cookie is replaced.
- **Bug caught by the tests:** the per-email rate limit reads the *validated* body, so `validate()` must run before the limit. With the limit first, the email rule silently fell back to the IP key: 3 resends per hour per IP, which would have broken D-233 on shared networks. Fixed by the route order, with a comment; the test sends 20 requests from one IP with different emails.
- **Rate-limit tests:** the policy table test is updated; the old "counts per user" test now uses the `post` policy.
- **Tests:** shared schemas (2), error mapping (2), integration `identity.verify.test.ts` (12): valid link signs in with the cookie flags, exactly 24 h valid, 24 h + 1 s 410, reuse, unknown and malformed links, two clicks at once, banned account, already verified account, a signed-in browser switching account, resend (new link replaces the old one; unknown or verified email gives the same 202 and no email), 4th per email and 21st per IP refused, foreign Origin, no token or cookie in logs.
- **Results (local):** lint (0 errors), format, typecheck, architecture and raw-SQL checks, unit (API 285 + 2 skipped, web 155, shared 34), integration 86, tools 87, build.
- **Dependencies:** none added.

---

### PP1.1-S06 — Sign-in with account lockout

**1. Identity**
- **Feature:** `POST /auth/sign-in { email, password }` starts a secure session for a verified, eligible account. After 5 failed attempts for one email within 15 minutes, further attempts for that email are refused for 15 minutes with 429 `SIGN_IN_LOCKED` and `Retry-After`, whether or not the email exists. Missing accounts cost the same work (dummy hash). Correct credentials on an unverified account return 403 `EMAIL_NOT_VERIFIED`; suspended accounts 403 `ACCOUNT_SUSPENDED` with `suspendedUntil`; banned accounts 403 `ACCOUNT_BANNED`. Outdated hashes are upgraded on success. If Redis is unreachable, the lockout check is skipped and the error reported (your decision).
- **Value:** ACC-04; SEC-05 (sign-in rate limit); SEC-03 (rehash).

**2. Traceability**
- **SRS:** ACC-04, SEC-03, SEC-05.
- **Plan tasks:** P1.1 T3 (rehash on sign-in), T5 (sign-in). API row `POST /auth/sign-in`. Files `infrastructure/redis-attempt-counter.ts`, port `AttemptCounter`. Plan ACC-04 row: key `login_fail:<normalizedEmail>`.
- **Inherited acceptance:** plan tests "[ACC-04] 5 wrong passwords then the correct one → 429 `SIGN_IN_LOCKED`; after 15 min (fake clock / Redis TTL) → 200; a non-existent email gives the same response and timing class" and "Suspended user sign-in → 403 with the reason" (reason deferred to P1.11 by your decision).

**3. Scope**
- **Included:**
  - Port `AttemptCounter { failures(key): Promise<number>; recordFailure(key, windowSec): Promise<number>; lockedFor(key): Promise<number> /* seconds */; lock(key, sec); clear(key) }` and `RedisAttemptCounter` (`login_fail:<email>` counter with a 15-minute TTL set on the first failure; `login_lock:<email>` with a 15-minute TTL set at the 5th failure).
  - `AuthService.signIn({ email, password }, ctx)`:
    1. Normalize the email. If `lockedFor > 0` → `LimitExceededError('SIGN_IN_LOCKED', retryAfterSec)` (429). Redis errors → skip, log and report (your decision).
    2. Load the user; verify with the hasher, or `verifyDummy` when missing or without a password hash.
    3. Wrong password or missing user → `recordFailure`; if it reaches 5 → `lock`; respond 401 `INVALID_CREDENTIALS`.
    4. Correct password → `clear`; then `signInEligibility`: `unverified` → 403 `EMAIL_NOT_VERIFIED` (with `details.canResend: true`); `suspended(until)` → 403 `ACCOUNT_SUSPENDED` (`details.suspendedUntil`); `banned` → 403 `ACCOUNT_BANNED`; `unavailable` → 401 `INVALID_CREDENTIALS` (A-3); suspended with `until` in the past → status set to `active` (A-2).
    5. `needsRehash` → rehash and store; revoke the caller's existing session if a cookie was sent (session fixation, A-6); `SessionService.create`; set `last_active_at`; set the cookie; return `SessionUser`.
  - Route with `validate` **before** `rateLimit('signIn')` (10 per 15 min per email and 50 per IP, D-188, D-235; the email rule keys on the validated body), CSRF allow-listed.
  - Error codes `INVALID_CREDENTIALS`, `SIGN_IN_LOCKED`, `ACCOUNT_SUSPENDED`, `ACCOUNT_BANNED`; messages.
- **Excluded:** sign-in page (S10); reason and appeal link (P1.11); Google sign-in (P2.5).
- **Behavior after:** verified users sign in and get a session; the lockout and status rules apply as above.
- **Edge cases:**
  - The 5th wrong attempt still returns 401; the 6th attempt (even with the right password) returns 429.
  - Lock expiry: after 15 minutes the lock and counter keys are gone (Redis TTL), so the next correct attempt succeeds.
  - A correct sign-in clears the failure counter.
  - Missing email: same 401 body and the same Argon2 cost; it also counts toward the lockout for that email (identical behavior).
  - Lockout and the IP rate limit are independent: the IP limit (429 `RATE_LIMITED`) can trip first.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/identity/application/ports.ts` | Existing | `AttemptCounter` | Plan file table |
| `apps/api/src/modules/identity/infrastructure/redis-attempt-counter.ts` | New | Redis counters | Plan file table |
| `apps/api/src/modules/identity/application/auth.service.ts` | Existing | `signIn` | T5 |
| `apps/api/src/modules/identity/infrastructure/prisma-user.repository.ts` | Existing | `updatePasswordHash`, `setStatus`, `touchLastActive` | T3, T5 |
| `apps/api/src/modules/identity/http/auth.routes.ts` | Existing | `POST /auth/sign-in` | Plan API |
| `packages/shared/src/schemas/auth.ts` | Existing | Sign-in contract | Plan API |
| `packages/shared/src/errors/codes.ts`, `locales/en/errors.json` | Existing | Four codes | Error contract |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `application/ports.ts` | Modified | 8 |
| `infrastructure/redis-attempt-counter.ts` | New | 45 |
| `auth.service.ts` | Modified | 70 |
| `prisma-user.repository.ts` | Modified | 15 |
| `auth.routes.ts` | Modified | 18 |
| `schemas/auth.ts` | Modified | 8 |
| `codes.ts`, `errors.json` | Modified | 10 |
| **Total** | | **~175** |

**6. Implementation steps**
1. Write `identity.sign-in.test.ts` (cases in §7). It fails.
2. Implement `RedisAttemptCounter` with an integration test (TTLs; lock at 5).
3. Implement `signIn`; attach the route; add codes and messages.
4. Extend the log-capture test (password never logged on success or failure).

**7. Testing plan**
- **Integration (`identity.sign-in.test.ts`):**
  - Verified user, correct password → 200 `SessionUser`, cookie flags, `last_active_at` set.
  - [ACC-04] 5 wrong passwords → five 401s; then the correct password → 429 `SIGN_IN_LOCKED` with `Retry-After` ≈ 900; after the lock TTL expires (Redis `PEXPIRE` to 1 s in the test, or a 2-second test lock) → 200.
  - [ACC-04] non-existent email: same 401 body; the hasher's `verifyDummy` is called (spy); after 5 attempts → 429 like a real account.
  - Unverified, correct password → 403 `EMAIL_NOT_VERIFIED`; wrong password → 401 (no state revealed).
  - Suspended until tomorrow → 403 `ACCOUNT_SUSPENDED` with `suspendedUntil`; suspended until yesterday → 200 and status `active`; banned → 403 `ACCOUNT_BANNED`; `pending_deletion` → 401.
  - Rehash: a user whose hash was made with `timeCost 1` signs in → stored hash now has `t=2`.
  - Existing session cookie on sign-in → that session row is deleted; a new one is created.
  - Redis stopped (adapter throws) → sign-in still works and the error reporter fake is called.
  - [SEC-05] 11th sign-in from one IP within 15 minutes → 429 `RATE_LIMITED`.
- **`[SEC-01] authorization`:** public endpoint; no account data in error responses.
- **Regression risk:** returning different bodies for "no account" and "wrong password"; the test compares them byte for byte (except `requestId`).

**8. Acceptance criteria**
- Valid credentials of a verified, eligible account start a session (ACC-04).
- After 5 failures in 15 minutes, further attempts for that email are refused for 15 minutes with 429 and `Retry-After`, identically for existing and non-existing emails (ACC-04).
- Unverified, suspended and banned accounts get their specific 403 only after a correct password.

**9. Dependencies and integration**
- **Prerequisites:** S01, S02, S03.
- **Contracts provided:** `POST /auth/sign-in`; `AttemptCounter` (reused by S08 for re-authentication failures); the four error codes.
- **Downstream:** S08, S10 (page), P1.11 (adds reason/appeal to `ACCOUNT_SUSPENDED`/`ACCOUNT_BANNED`), P1.14 (security review).
- **Parallel:** with S05, S07.
- **Unresolved:** A-2, A-3, A-6.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: 279 non-test lines added, comments included, across 10 files (estimate ~175); 623 with tests.

**Implementation notes (2026-11-02)**
- **Commit order (D-236):** `4bf7fd4` was committed before integration tests because Docker was being reinstalled after the Windows rebuild, and its message says so. `test:int` then passed on that commit with no fixes, so no follow-up commit was needed.
- **Deviations:** accounts pending deletion or deleted with the correct password count as a failure toward lockout, the same as an unknown email. Redis keys are HMACs under `RATE_LIMIT_PEPPER`, not `login_fail:<email>` (D-169), so no email address sits in Redis. The spec's "11th per IP" test became 11th per email and 51st per IP (D-188, D-235). The response is `{ data: { user } }`.
- **Redis down:** the attempt counter fails open and reports once a minute, so an outage skips lockout.
- **Test timeout:** the "handles at most 100 events" case in `outbox.test.ts` hit the 5-second default intermittently and now has 30 seconds; the exact cause is unknown.
- **Results (local, 2026-11-02):** lint, format, typecheck, architecture and raw-SQL checks, unit (API 287 + 2 skipped, web 155, shared 35), integration 101, tools 87, build.

**Approved copy and rules (D-235)**
- `INVALID_CREDENTIALS`: "That email or password isn't right. Check them and try again."
- `SIGN_IN_LOCKED`: "Too many sign-in attempts. Please wait up to 15 minutes and try again."
- `ACCOUNT_SUSPENDED_UNTIL`: "Your account is suspended until {{date}}."
- `ACCOUNT_SUSPENDED`: "Your account is suspended."
- `ACCOUNT_BANNED`: "This account has been banned and can no longer sign in."
- Lockout behaves the same for emails that don't exist. Suspended and banned messages come only after the correct password; a wrong password always gives `INVALID_CREDENTIALS`.

---

### PP1.1-S07 — Password reset

**1. Identity**
- **Feature:** `POST /auth/password/forgot { email }` always returns 202; if an account exists, a single-use reset link valid for 1 hour is emailed (older unused reset links are invalidated). `POST /auth/password/reset { token, newPassword }` sets the new password, marks the token used, revokes all of the user's sessions and clears the sign-in lockout; expired links return 410, used or unknown links 400.
- **Value:** ACC-05.

**2. Traceability**
- **SRS:** ACC-05, SEC-03 (hashing), SEC-05 (`passwordForgot` limit), COM-03 (essential email).
- **Plan tasks:** P1.1 T8 (forgot, reset), T11 (reset template). API rows `POST /auth/password/forgot`, `POST /auth/password/reset`.
- **Inherited acceptance:** plan test "[ACC-05] forgot with an unknown email → 202 and no email; known → 202 and one email; reset after 1 h → 410; second use → 400; old sessions revoked."

**3. Scope**
- **Included:**
  - Contracts `forgotPasswordRequestSchema { email }` → 202 `{ data: { status: 'check_email' } }`; `resetPasswordRequestSchema { token, newPassword: 10–128 }` → 204.
  - `AuthService.forgotPassword(email)`: normalize; if the user exists and is not `deleted`, publish `PasswordResetRequested { userId }`; always 202. The hasher is not involved, so timing is equal by construction (one indexed lookup + one optional outbox insert).
  - Handler: create a `password_reset` token (1 h), invalidating older unused ones; enqueue `email.send` (`templateId: 'reset-password'`, link `${APP_ORIGIN}/reset-password?token=<raw>`).
  - `AuthService.resetPassword(token, newPassword)`: `validatePassword`; token state (410/400 as in S05); transaction: set the new hash, mark the token used, `revokeAll(userId)`, set `emailVerifiedAt` if null (A-1); after commit, clear the lockout counter.
  - Routes with `validate`; `rateLimit('passwordForgot')` (5/h/IP and 3/h/email, M0.2); both CSRF allow-listed.
  - Template `modules/identity/email/reset-password.ts`; strings in `email.json`.
- **Excluded:** pages (S12); notifying the user that the password was changed (not in the plan; see G-4).
- **Behavior after:** a known email receives one reset email; the link sets a new password once and signs out every device.
- **Edge cases:**
  - Two forgot requests → two emails; only the newest link works.
  - Reset with a 9-character password → 422, token not consumed.
  - Banned user resetting: allowed (the password changes) but sign-in is still refused by S06.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `packages/shared/src/schemas/auth.ts` | Existing | Contracts | Plan API |
| `apps/api/src/modules/identity/application/auth.service.ts` | Existing | `forgotPassword`, `resetPassword` | T8 |
| `apps/api/src/modules/identity/application/handlers.ts`, `events.ts` | Existing (S04) | `PasswordResetRequested` | T8 |
| `apps/api/src/modules/identity/email/reset-password.ts` | New | Template | T11 |
| `apps/api/src/modules/identity/http/auth.routes.ts` | Existing | Two routes | Plan API |
| `packages/shared/locales/en/email.json` | Existing | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `schemas/auth.ts` | Modified | 12 |
| `auth.service.ts` | Modified | 55 |
| `handlers.ts`, `events.ts` | Modified | 25 |
| `email/reset-password.ts` | New | 15 |
| `auth.routes.ts` | Modified | 25 |
| `prisma-user.repository.ts` | Modified | 10 |
| `locales/en/email.json` | Modified | 12 |
| `identity/index.ts` | Modified | 4 |
| **Total** | | **~160** |

**6. Implementation steps**
1. Write `identity.password-reset.test.ts` (cases in §7). It fails.
2. Implement the event, handler and template.
3. Implement the two service methods and routes.
4. Extend the log-capture test.

**7. Testing plan**
- **Integration:**
  - [ACC-05] unknown email → 202, no email; known → 202, exactly one email with a 1 h token.
  - [ACC-05] reset with a valid token → 204; sign-in with the new password works and with the old one fails; all previous sessions are gone (two sessions created beforehand).
  - [ACC-05] 1 h + 1 s → 410; second use → 400.
  - Newer forgot request invalidates the older link.
  - Locked-out account: reset clears the lockout (sign-in succeeds immediately).
  - Unverified user resets → `emailVerifiedAt` set (A-1).
  - Rate limit: 4th forgot for one email within an hour → 429.
- **`[SEC-01] authorization`:** public endpoints; identical responses for known and unknown emails (byte comparison except `requestId`).
- **Regression risk:** none beyond the shared token rules (S02).

**8. Acceptance criteria**
- Forgot always returns 202 and sends one single-use, 1-hour link only when the account exists (ACC-05).
- Reset sets the password once, revokes all sessions and rejects expired (410) or reused (400) links.

**9. Dependencies and integration**
- **Prerequisites:** S03 (`revokeAll`), S04 (token repository, handler pattern), S05 (`GoneError`/`BadRequestError`).
- **Contracts provided:** forgot/reset endpoints; `PasswordResetRequested`; `reset-password` template.
- **Downstream:** S12 (pages); S10 (sign-in page links "Forgot password?"); P1.11/P1.12 (none).
- **Parallel:** with S05, S06.
- **Unresolved:** A-1.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: 195 non-test lines added (comments and the 7 approved strings included) across 14 files (estimate ~160); 498 with tests.


**Implementation notes (2026-11-03)**
- **Commit:** `c7ec10f` on `slice/pp1.1-s07` (from `slice/pp1.1-s06`), pushed; no PR yet (D-241).
- **Deviations:** expired links answer `TOKEN_EXPIRED` and every other bad link `RESET_LINK_INVALID` (D-241), not `TOKEN_INVALID`.
  A link for an account deleted since it was sent is `RESET_LINK_INVALID`. Forgot skips accounts pending deletion or deleted; banned and suspended accounts get the email (`allowedAccountStates: ['suspended']`, banned counts as suspended for email) and may reset.
  The rate limit is the one already configured, 3/h per email and 20/h per IP (D-233); `passwordReset` keys on the token (5/h) and the IP (30/h).
- **Email order:** the layout puts paragraphs before the button, so the email reads intro, expiry, sign-out note, "stays the same" line, then the button (as in the verification email).
- **Sessions:** `revokeAll` and `deleteAllForUser` take an optional transaction, so the hash change, the token, the sessions and the verification commit together. If the browser that resets has a session, its cookie is cleared too.
- **Password rule:** `validatePassword` takes the field name, so a short password is reported on `newPassword`; it runs before the link is touched, so the link still works afterwards.
- **Tests:** `identity.password-reset.test.ts` (14): ACC-05 cases, newest link wins, account states, the 4th request per email → 429, Origin, malformed input, 9-character password, lockout cleared, A-1, banned, deleted since, logs. Shared schema tests (2). A deliberate break (sessions not ended) made the ACC-05 test fail, so the tests check the real behaviour.
- **Results (local):** format, lint (0 errors; 4 existing warnings in `apps/web/src/shared/ui/form.tsx`), typecheck, architecture and raw-SQL checks, unit (API 287 + 2 skipped, web 155, shared 37), integration 115, tools 87, build.
- **Follow-up `035a6f0` (D-243):** the reset transaction also writes a `PasswordChanged` outbox event, so a "password changed" email (links to `/forgot-password`, no token) goes out only when the reset committed; a rejected reset sends nothing. +46 non-test lines; integration 116.

**Approved copy and scope (D-241, 2026-11-03)**
- Email `resetPassword`: subject "Reset your AyoungVest password"; intro "Someone asked to reset the password for your AyoungVest account. If it was you, choose a new password below."; button "Choose a new password"; expiry "This link works for 1 hour and can be used once. If it expires, you can ask for a new one from the sign-in page."; "Choosing a new password signs you out on all your devices."; "Your password stays the same unless you use this link."
- `RESET_LINK_INVALID`: "This link isn't valid or has already been used. You can ask for a new one from the sign-in page." Expired links: `TOKEN_EXPIRED` as approved.
- No "password changed" email (G-4, decide with S08). Rate limit as built: 3/h per email, 20/h per IP (D-233).

---

### PP1.1-S08 — Re-authentication and password change

**1. Identity**
- **Feature:** a signed-in member confirms their password with `POST /auth/reauthenticate`, which stamps the session's `reauth_at`. Sensitive endpoints use `requireRecentAuth`, which requires `reauth_at` within the last 10 minutes and otherwise returns 403 `REAUTH_REQUIRED`. The first such endpoint is `POST /auth/password/change { newPassword }`, which sets the new password and revokes all other sessions.
- **Value:** SEC-03 ("sensitive settings require re-authentication"); reused by P1.12 (deletion) and later sensitive settings.

**2. Traceability**
- **SRS:** SEC-03.
- **Plan tasks:** P1.1 T8 (reauthenticate, changePassword, `requireRecentAuth`). API rows `POST /auth/reauthenticate`, `POST /auth/password/change`. Plan SEC-03 row (10-minute window).
- **Inherited acceptance:** plan test "[SEC-03] … password change without reauth → 403; with reauth → 204."

**3. Scope**
- **Included:**
  - `POST /auth/reauthenticate { password }` (session + CSRF): verifies the password; wrong → 401 `INVALID_CREDENTIALS` and a failure recorded on the same `AttemptCounter` key as sign-in (A-4; locked → 429 `SIGN_IN_LOCKED`); right → `SessionRepository.setReauth(sessionId, now)` → 204.
  - `shared/http/middleware/require-recent-auth.ts`: `requireRecentAuth(windowSec = 600)` → 403 `REAUTH_REQUIRED` when `session.reauthAt` is null or older.
  - `POST /auth/password/change { newPassword }` (session + CSRF + `requireRecentAuth`): `validatePassword`; set the hash; `revokeAll(userId, { except: currentSessionId })` → 204.
- **Excluded:** the settings page and `ReauthDialog` (S13); account deletion (P1.12).
- **Behavior after:** as described; the window is exactly 10 minutes.
- **Edge cases:** 9 min 59 s → allowed; 10 min 1 s → 403; changing to the same password is allowed (no rule against it); a user without a password hash (Google-only, R2) cannot reauthenticate by password (P2.5 adds another method).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/identity/application/auth.service.ts` | Existing | `reauthenticate`, `changePassword` | T8 |
| `apps/api/src/shared/http/middleware/require-recent-auth.ts` | New | 10-minute guard | T8 |
| `apps/api/src/modules/identity/http/auth.routes.ts` | Existing | Two routes | Plan API |
| `packages/shared/src/schemas/auth.ts` | Existing | Contracts | Plan API |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `auth.service.ts` | Modified | 50 |
| `require-recent-auth.ts` | New | 18 |
| `auth.routes.ts` | Modified | 30 |
| `schemas/auth.ts` | Modified | 8 |
| `prisma-session.repository.ts` | Modified | 6 |
| **Total** | | **~110** |

**6. Implementation steps**
1. Write `identity.reauth.test.ts` (cases in §7) and a unit test for `requireRecentAuth` with the fake clock. They fail.
2. Implement the middleware, service methods and routes.
3. Extend the log-capture test.

**7. Testing plan**
- **Integration:** [SEC-03] change without reauth → 403 `REAUTH_REQUIRED`; reauth with the wrong password → 401; with the right one → 204, then change → 204; other sessions revoked, current kept; after 10 min 1 s (fake clock) → 403 again; 5 wrong reauths → locked (429).
- **`[SEC-01] authorization`:** visitor → 401; missing CSRF → 403; a second user's session can only change its own password.
- **Regression risk:** later sensitive endpoints forgetting `requireRecentAuth`; P1.14 security review.

**8. Acceptance criteria**
- Password change requires a re-authentication within the last 10 minutes and revokes all other sessions (SEC-03).
- Re-authentication failures count toward the sign-in lockout.

**9. Dependencies and integration**
- **Prerequisites:** S03 (sessions, CSRF), S06 (`AttemptCounter`).
- **Contracts provided:** `POST /auth/reauthenticate`, `requireRecentAuth`, `POST /auth/password/change`.
- **Downstream:** S13 (page and dialog), P1.12 (deletion request uses `requireRecentAuth`), later sensitive settings.
- **Parallel:** with S07, S09.
- **Unresolved:** A-4.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: 123 non-test lines added (comments included) across 6 files (estimate ~110); 436 with tests.


**Implementation notes (2026-11-03)**
- **Commit:** `f944af7` on `slice/pp1.1-s08` (from `slice/pp1.1-s07`), pushed; no PR yet (D-241).
- **Guard:** `requireRecentAuth(clock, windowSec = 600)` in `shared/http/middleware/`; at exactly 10 minutes it still passes. It takes any `{ now(): Date }`, so `http/` does not import `shared/domain/clock` (D-153). Visitors get 401 from it first.
- **Re-authentication:** looks up the account's email and checks the same `signin:<email>` lockout key as sign-in; an account without a password hashes the dummy and answers 401 like a wrong password. Success clears the failures and calls `SessionService.markReauthenticated` (`setReauth`, already in the repository since S03; `reauth_at` already in the schema).
- **Change:** the hash, `revokeAll(userId, { except: current, tx })` and the `PasswordChanged` event commit together. The re-authentication time is kept, so a second change within the window needs no new re-entry.
- **Tests:** `identity.reauth.test.ts` (11) and `require-recent-auth.test.ts` (4, fake clock); shared schema tests (2). Deliberate breaks were caught: without the guard 3 tests failed, without counting failures the A-4 test failed.
- **Results (local):** format, lint (0 errors; the 4 existing `form.tsx` warnings), typecheck, architecture and raw-SQL checks, unit (API 291 + 2 skipped, web 155, shared 39), integration 127, tools 87, build.

**Approved copy and scope (D-243, 2026-11-03)**
- Email `passwordChanged` after a password change and after a reset: subject "Your AyoungVest password was changed"; "The password for your AyoungVest account was just changed."; "If you did this, you don't need to do anything."; "If you didn't, reset your password from the sign-in page now. That also signs you out on all your devices."; button "Reset your password" → `/forgot-password`.
- Re-authentication failures count on the sign-in lockout key (A-4); locked → 429 `SIGN_IN_LOCKED`. No other new messages.

---

### PP1.1-S09 — Daily activity tracking

**1. Identity**
- **Feature:** each signed-in member's activity is recorded once per UTC day in `user_activity_days`, by a middleware that checks a Redis flag first so the database is written at most once per user per day.
- **Value:** the data ADM-02 activation metrics (P1.13) count, collected from the first signed-in request.

**2. Traceability**
- **SRS:** ADM-02 (data source; metrics themselves are P1.13).
- **Plan tasks:** P1.1 T9.
- **Inherited acceptance:** T9: "middleware upserts `user_activity_days(user_id, day)` once per user per day (cached flag in Redis)."

**3. Scope**
- **Included:** `http/activity.middleware.ts` (after the session middleware; skips anonymous requests and `/health`): `day = UTC YYYY-MM-DD` (A-7); `SET activity:<userId>:<day> 1 NX EX 172800`; if newly set → `UserActivityRepository.recordDay(userId, day)` (portable upsert: create, ignore unique-violation). Runs after the response is sent (`res.on('finish')`) so it never delays requests; failures are logged, never surfaced.
- **Excluded:** metrics and dashboards (P1.13); `last_active_at` updates on every request (only sign-in sets it, per plan T5).
- **Behavior after:** one row per member per active UTC day.
- **Edge cases:** Redis down → falls back to the upsert (still idempotent); two parallel first requests → one row (PK).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/modules/identity/http/activity.middleware.ts` | New | Daily flag + upsert | T9 |
| `apps/api/src/modules/identity/infrastructure/prisma-user-activity.repository.ts` | New | Upsert | T9 |
| `apps/api/src/modules/identity/application/ports.ts`, `index.ts` | Existing | Port; mount middleware | Wiring |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `activity.middleware.ts` | New | 32 |
| `prisma-user-activity.repository.ts` | New | 15 |
| `ports.ts`, `index.ts` | Modified | 8 |
| **Total** | | **~55** |

**6. Implementation steps**
1. Write `identity.activity.test.ts` (cases in §7). It fails.
2. Implement the repository and middleware; mount it after the session middleware.

**7. Testing plan**
- **Integration:** three requests on one day → one row; fake clock next UTC day → a second row; anonymous request → no row; Redis adapter throwing → still one row per day.
- **Regression risk:** the middleware adding latency; it runs on `finish`.

**8. Acceptance criteria**
- Each member's active days are recorded once per UTC day, without extra latency on requests.

**9. Dependencies and integration**
- **Prerequisites:** S03 (`req.actor`), S01 (table).
- **Contracts provided:** `user_activity_days` populated.
- **Downstream:** P1.13 (ADM-02 metrics), P1.12 (export and deletion include the table).
- **Parallel:** with S04–S08.
- **Unresolved:** A-7.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: 111 non-test lines added (comments included) across 6 files (estimate ~55); 243 with tests.

**Implementation notes (2026-11-03)**
- **Commit:** `738f112` on `slice/pp1.1-s09` (from `slice/pp1.1-s08`), pushed; no PR yet (D-241). No public text and no decisions needed (A-7 approved with A-1 to A-15).
- **Deviation (layering):** the Redis flag and the write sit in `application/activity.service.ts` behind two ports (`DailyFlags`, `UserActivityRepository`), with `infrastructure/redis-daily-flags.ts` and `prisma-user-activity.repository.ts`; the middleware only calls the service on `finish`. The spec put the Redis logic in the middleware, which `http/` may not import (D-153). That is why the LOC is about twice the estimate.
- **Behaviour:** UTC day from the clock; `SET activity:<userId>:<day> 1 NX EX 172800` with the 500 ms Redis timeout; any Redis error → write anyway (no extra report: the rate limiter and attempt counter already report outages). Skips visitors and `/health*`. Duplicates (P2002) and an account deleted before the write (P2003) are ignored.
- **Found by the full run:** the first version logged `{ err: { name } }`, which the logger's `err` serializer can't handle (it expects an Error), so a failed write after a test cleared the database became an unhandled error. Now it logs `{ errorName }`, the log call is guarded, and P2003 is treated as nothing to record.
- **Tests:** `identity.activity.test.ts` (5): one row for three requests, a second row the next UTC day, visitors and health checks skipped, a lost Redis flag still one row, parallel writes one row, a deleted account. `activity.service.test.ts` (4) covers Redis unavailable. Removing the health skip made its test fail.
- **Results (local):** format, lint (0 errors; the 4 existing `form.tsx` warnings), typecheck, architecture and raw-SQL checks, unit (API 295 + 2 skipped, web 155, shared 39), integration 132, tools 87, build.
- **For P1.12/P1.14:** the privacy notice must mention daily activity records (ADM-02); the v0 legal drafts are dev/test only (D-229).

---

### PP1.1-S10 — Web session, sign-in and sign-out with full-stack E2E

**1. Identity**
- **Feature:** the web app uses the real session. `useSession()` calls `GET /auth/session` (the M0.3 dev override is removed, your decision). `SignInPage` signs members in and handles every response: invalid credentials, lockout with a countdown, unverified with a "Resend verification email" button, suspended (with the end date) and banned. Members can sign out from the TopBar account menu (desktop) and the More sheet (mobile). A reusable helper maps 422 field errors into forms (UI-05). CI gains a full-stack E2E job (database, Redis, Mailpit, API, worker, web) that every later auth E2E test runs on.
- **Value:** ACC-04 end to end in the browser; the test infrastructure for S11–S13 and later phases.

**2. Traceability**
- **SRS:** ACC-04, UI-05 (inline validation, keep data on error), C-7.
- **Plan tasks:** P1.1 T10 (sign-in page, `useSession` real); files `apps/web/src/features/auth/{api.ts, hooks.ts}`, `pages/SignInPage.tsx`, `router.tsx`. Plan E2E `auth.spec.ts` (harness reading Mailpit in CI).
- **Inherited acceptance:** plan: "`router.tsx` … `useSession` now real"; E2E "read the email from Mailpit API (CI)".

**3. Scope**
- **Included:**
  - `features/auth/api.ts`: `getSession`, `signIn`, `signOut`, `resendVerification` via `apiFetch` and the shared schemas.
  - `features/auth/hooks.ts`: `useSignIn` (on success sets the session query data), `useSignOut` (clears the query cache and navigates to `/`), `useResendVerification`.
  - `features/auth/useSession.ts` (M0.3 S06): query function now `getSession()`; the dev/test override and its tests are deleted; `setUserLocale` hook point (M0.3 S03) fed from `user.locale`.
  - `pages/SignInPage.tsx` (route `/sign-in`, `PublicLayout`): React Hook Form + `zodResolver(signInRequestSchema)`; error handling by code: `INVALID_CREDENTIALS` (form-level message), `SIGN_IN_LOCKED` (message with a live countdown from `Retry-After`), `EMAIL_NOT_VERIFIED` (message + `ResendVerificationButton` for the typed email), `ACCOUNT_SUSPENDED` (message with the formatted date via `useFormat`), `ACCOUNT_BANNED`, `RATE_LIMITED`; links "Forgot password?" (`/forgot-password`, "Coming soon" until S12) and "Create an account" (`/sign-up`); on success navigates to the sanitized `next` or `/home`. Signed-in users visiting `/sign-in` are redirected to `/home`.
  - `components/ResendVerificationButton.tsx`: calls resend, then shows "If an unverified account exists for this email, we sent a new link" (generic); disabled for 60 s after use.
  - `src/shared/lib/form-errors.ts`: `applyServerErrors(form, error)` maps `details.fieldErrors` (M0.2 A-8 keys) to `setError` and returns `true` if any field matched; non-field errors stay as a form-level message; entered values are kept (UI-05).
  - Sign-out: an account menu in the TopBar (avatar placeholder with "Settings" and "Sign out") and a "Sign out" item in the More sheet.
  - Strings: `packages/shared/locales/en/auth.json` (new namespace from plan §2.5) for sign-in texts; errors in `errors.json` already exist (S03–S06).
  - Full-stack E2E:
    - `apps/web/playwright.config.ts`: a `fullstack` project group used by `e2e/auth/*.spec.ts` with `BASE_URL` pointing at `vite preview` (which proxies `/api` to the API, M0.3 S07).
    - `apps/web/e2e/support/mailpit.ts` (test code): `latestEmailTo(address)`, `extractLink(email, path)`.
    - `apps/api/test/e2e-seed.ts` (test code): creates verified users (member, admin) through repositories; Playwright `globalSetup` runs it and saves signed-in `storageState` files by signing in through the UI.
    - The M0.3 layout and routing specs that used the override now use these storage states.
    - `.github/workflows/ci.yml`: the `e2e` job gains services (postgres, redis, mailpit), runs `db:deploy` and `db:seed`, starts the built API and worker in the background, waits for `/api/v1/health`, then runs Playwright.
- **Excluded:** sign-up, verify and check-email pages (S11); reset pages (S12); settings (S13).
- **Behavior after:** a seeded verified member signs in through the UI and lands on `/home`; sign-out returns to the landing page; all error states render their messages.
- **Edge cases:** a 401 from any authed API call clears the session and redirects (M0.3 S07 behavior, now real); the countdown reaching zero re-enables submit; `next=//evil.com` → `/home`.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/auth/api.ts`, `hooks.ts` | New | Auth calls and hooks | Plan file table |
| `apps/web/src/features/auth/useSession.ts` | Existing (PM0.3-S06) | Real query; override removed | Your decision |
| `apps/web/src/features/auth/pages/SignInPage.tsx` | New | Sign-in | Plan file table |
| `apps/web/src/features/auth/components/ResendVerificationButton.tsx` | New | Generic resend | Your decision |
| `apps/web/src/shared/lib/form-errors.ts` | New | 422 → field errors | UI-05 |
| `apps/web/src/app/nav/TopBar.tsx`, `MoreSheet.tsx` | Existing (PM0.3-S05) | Account menu, sign-out | Sign-out access |
| `apps/web/src/app/router.tsx` | Existing | `/sign-in` real; signed-in redirect | Plan |
| `packages/shared/locales/en/auth.json` | New | Strings | Plan file table |
| `apps/web/playwright.config.ts`, `e2e/support/mailpit.ts`, `e2e/global-setup.ts`, `apps/api/test/e2e-seed.ts` | New/existing (test, 0 LOC) | Full-stack E2E | Plan E2E |
| `.github/workflows/ci.yml` | Existing | Full-stack `e2e` job | Plan E2E |
| `apps/web/package.json` | Existing | `react-hook-form`, `@hookform/resolvers` | Dependencies (plan §1.2) |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `features/auth/api.ts` | New | 40 |
| `features/auth/hooks.ts` | New | 45 |
| `features/auth/useSession.ts` | Modified (net) | 15 |
| `pages/SignInPage.tsx` | New | 120 |
| `components/ResendVerificationButton.tsx` | New | 35 |
| `shared/lib/form-errors.ts` | New | 25 |
| `TopBar.tsx`, `MoreSheet.tsx` | Modified | 35 |
| `router.tsx` | Modified | 10 |
| `locales/en/auth.json` | New | 35 |
| `.github/workflows/ci.yml` | Modified | 60 |
| `package.json` | Modified | 3 |
| **Total** | | **~425** |

**6. Implementation steps**
1. Build the full-stack E2E harness first: CI services and API/worker startup, `e2e-seed.ts`, `mailpit.ts`, `globalSetup`; migrate the M0.3 specs from the override to storage states; delete the override and its tests. Confirm the M0.3 marker scan still passes.
2. Write `e2e/auth/sign-in.spec.ts` (cases in §7) and unit tests for `SignInPage` (each error code renders its message; values kept), `form-errors.ts`, `ResendVerificationButton`. They fail.
3. Implement `api.ts`, `hooks.ts`, the real `useSession`, `form-errors.ts`, `ResendVerificationButton`, `SignInPage`, the account menu and routes; add `auth.json`.
4. Run E2E on both projects with axe.

**7. Testing plan**
- **Unit:** `SignInPage` per error code (MSW-free: `apiFetch` mocked); countdown; `applyServerErrors` mapping; resend button disables for 60 s and shows the generic message.
- **E2E (`auth/sign-in.spec.ts`, full stack):** seeded member signs in → `/home`; wrong password → message; 5 wrong + right → locked message with countdown; unverified seeded user → "Verify your email" + resend → an email appears in Mailpit; sign-out from the account menu (desktop) and More sheet (mobile) → landing; `/home` after sign-out → `/sign-in?next=%2Fhome`; axe passes.
- **Regression risk:** removing the override breaks M0.3 specs; step 1 migrates them first.

**8. Acceptance criteria**
- The web app reflects the real session everywhere (guards, nav, redirects); no dev override remains and the prod-bundle scan passes.
- Members sign in and out in the browser; every sign-in error state shows a translated message, and entered values are kept on error.
- The CI `e2e` job runs the full stack and reads emails from Mailpit.

**9. Dependencies and integration**
- **Prerequisites:** S03 (session endpoints), S05 (resend), S06 (sign-in). M0.3 S05–S08.
- **Contracts provided:** `features/auth` API and hooks; `applyServerErrors`; `ResendVerificationButton`; full-stack E2E harness (storage states, Mailpit helper, seed script).
- **Downstream:** S11–S13; every later phase's E2E and forms.
- **Parallel:** no; S11–S13 build on it.
- **Unresolved:** none.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: about 568 non-test lines added and 78 removed across the three commits (including the CI job, locale files and comments; estimate ~425).


**Implementation notes (2026-11-03)**
- **Commits:** `b15eb96` (harness, real session), `71e8dda` (page, menu), `c96b98a` (sign-in spec, CI, screenshots) on `slice/pp1.1-s10`, pushed; no PR yet (D-241).
- **Harness:** Playwright starts `e2e/support/start-api.mjs` (builds the API unless `E2E_SKIP_BUILD`, then runs `dist/main.js` and `dist/worker.js` with `DATABASE_URL = DATABASE_URL_TEST` and `APP_ORIGIN = http://localhost:4173`; never reuses a server on port 3000, which would be the development API) and the web preview. A `setup` project runs `apps/api/test/e2e-seed.ts` (refuses any database but the test one; four accounts, legal documents, clears sign-in counters and rate limits) and saves member and admin sessions; specs load them as cookies (`openAs`, `signInAs`).
- **Deviations:** the saved sessions come from the sign-in API in the setup project, not from typing into the page (the page is tested by the sign-in spec). The sign-in route is not under `VisitorOnly`: the page redirects signed-in visitors itself, so `next` is kept. `/forgot-password` is "Coming soon" until S12 (no dead link). The account menu is a lazy chunk like the theme menu (first load 193.23 kB of 250). `PW_CHANNEL=chrome` lets local runs use an installed Chrome; under it the two PWA installability tests fail locally ("in-incognito", branded Chrome only); CI uses Playwright's Chromium.
- **Bugs the browser tests found (fixed):** the `auth` namespace was never loaded (pages must list it in `useTranslation`; `ComingSoonPage` now loads its title's namespace); sign-in reused the cached visitor session (app `staleTime` 30 s) so members bounced back to sign-in, now `fetchQuery(..., staleTime: 0)`; the lockout countdown counted from page load, now from `Retry-After`.
- **CI caveat (rebase):** the P1.1 stack predates #54, so this branch's e2e job has no Playwright container. When P1.1 is rebased onto `main`, the full-stack services must be added to the container job, where services are reached by name (`postgres`, `redis`, `mailpit`, and `MAILPIT_URL=http://mailpit:8025`), not `localhost`. Measure the extra CI minutes on that first run (D-244).
- **Results (local):** format, lint (0 errors; the 4 existing `form.tsx` warnings), typecheck, architecture and raw-SQL checks, unit (API 295 + 2 skipped, web 163, shared 39), integration 132, tools 87, build, prod-bundle scan, size 193.23 kB; Playwright 78 passed, 11 skipped by design, 2 local-only PWA failures as above. The S3 integration tests failed once with `RequestTimeTooSkewed` from the local RustFS container; restarting it fixed it (environment, no code change).
- **Screenshots:** `docs/screenshots/pp1.1-s10/` (sign-in desktop and mobile in light and dark, wrong password, unverified after resend, locked, account menu).

**Approved copy and decisions (D-244, 2026-11-03)**
- Sign-in page: heading "Sign in"; "Email"; "Password"; button "Sign in"; "Forgot your password?"; "New to AyoungVest? Create account"; `EMAIL_INVALID` "Enter a valid email address."; `PASSWORD_REQUIRED` "Enter your password."
- Lockout countdown "Too many sign-in attempts. You can try again in {{time}}."; unverified: approved `EMAIL_NOT_VERIFIED` message + "Resend verification email" (60 s), then "If an unverified account exists for this email, we sent a new link."
- Account menu: accessible name "Account menu"; "Settings"; "Sign out".
- CI e2e runs the full stack (measure the cost on the first PR run). The dev session override is removed; browser tests use seeded accounts.

---

### PP1.1-S11 — Web sign-up and email verification

**1. Identity**
- **Feature:** visitors create an account in the browser. `SignUpPage` shows name, email and password fields with the password rule (10–128 characters), three acceptance checkboxes linking to the current Terms, Privacy Notice and Code of Conduct, and the data-hosting consent checkbox; it validates inline and keeps values on server errors. After submit, `CheckEmailPage` says "Check your email" and offers a resend. `VerifyEmailPage` (from the email link) verifies the token, which signs the user in, and opens `/onboarding` (registered here as "Coming soon" until P1.3); expired or invalid links show a resend form.
- **Value:** ACC-01, ACC-02 and TRS-08 end to end; the plan's E2E "sign up → read the email from Mailpit → verify → land on onboarding".

**2. Traceability**
- **SRS:** ACC-01, ACC-02, TRS-08, LEG-01 (hosting consent), UI-05, C-7.
- **Plan tasks:** P1.1 T10 (`SignUpPage`, `VerifyEmailPage`, `CheckEmailPage`; legal links; password rules; keep values on server error; redirect to `/onboarding`).
- **Inherited acceptance:** plan E2E "`auth.spec.ts`: sign up → read the email from Mailpit API (CI) → verify → land on onboarding".

**3. Scope**
- **Included:**
  - `pages/SignUpPage.tsx` (`/sign-up`): React Hook Form + `zodResolver(signUpRequestSchema)`; password rule shown below the field with live length feedback; checkboxes built from `useLegalCurrent()` (S01) with links opening `/legal/<doc>` in a new tab; the data-hosting checkbox text (placeholder wording, A-12); submit → `CheckEmailPage` with the email in navigation state; 422 → `applyServerErrors`; `LEGAL_ACCEPTANCE_REQUIRED` (documents changed) → refetch current versions, uncheck outdated boxes and show a message.
  - `pages/CheckEmailPage.tsx` (`/check-email`): generic message, the email (if known from state), `ResendVerificationButton`, a link to sign in.
  - `pages/VerifyEmailPage.tsx` (`/verify-email?token=`): on mount calls `POST /auth/verify-email` once; success → set the session query data → navigate to `/onboarding`; `TOKEN_EXPIRED` → "This link has expired" + email field + resend; `TOKEN_INVALID` → "This link is invalid or was already used" + links to sign in and resend; missing token → invalid state.
  - Router: `/sign-up`, `/check-email`, `/verify-email` (public); `/onboarding` (`RequireAuth`, "Coming soon").
  - API/hooks additions: `signUp`, `verifyEmail`, `useSignUp`, `useVerifyEmail`.
  - Strings in `auth.json`.
- **Excluded:** onboarding itself (P1.3).
- **Behavior after:** as described.
- **Edge cases:** React 19 strict-mode double effects must not call verify twice (guard with a ref; a second call would return `TOKEN_INVALID`); the token is removed from the URL after use (`history.replaceState`) so it does not stay in history or referrers; visitors already signed in who open a verify link still get verified (new session replaces the old).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/auth/pages/SignUpPage.tsx` | New | Sign-up form | Plan file table |
| `apps/web/src/features/auth/pages/CheckEmailPage.tsx` | New | Post-sign-up | Plan file table |
| `apps/web/src/features/auth/pages/VerifyEmailPage.tsx` | New | Link landing | Plan file table |
| `apps/web/src/features/auth/api.ts`, `hooks.ts` | Existing (S10) | Sign-up and verify | Wiring |
| `apps/web/src/app/router.tsx` | Existing | Routes incl. `/onboarding` | Plan |
| `packages/shared/locales/en/auth.json` | Existing (S10) | Strings | C-7 |
| `apps/web/e2e/auth/sign-up.spec.ts` | New (test, 0 LOC) | Plan E2E | Plan tests |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `SignUpPage.tsx` | New | 150 |
| `CheckEmailPage.tsx` | New | 40 |
| `VerifyEmailPage.tsx` | New | 75 |
| `api.ts`, `hooks.ts` | Modified | 35 |
| `router.tsx` | Modified | 10 |
| `locales/en/auth.json` | Modified | 55 |
| **Total** | | **~365** |

**6. Implementation steps**
1. Write `e2e/auth/sign-up.spec.ts` (plan E2E plus cases in §7) and unit tests for the three pages. They fail.
2. Implement the API calls and hooks, then the pages; register the routes.
3. Add strings; run E2E with axe on both projects and `en-XA`.

**7. Testing plan**
- **E2E (full stack):** sign up a new email → "Check your email" → read the email in Mailpit → open the link → `/onboarding` ("Coming soon") signed in (plan E2E); sign-up with a short password shows the inline error and keeps other values; unchecked consent blocks submit with a message; signing up again with the same (now verified) email shows the same "Check your email" page and the owner receives the notice email; an expired link (seeded token) shows the expired state and resend works; a reused link shows the invalid state.
- **Unit:** checkbox list built from current documents; outdated-version recovery; verify called once under strict mode.
- **Accessibility:** checkboxes have labels including the document name; errors announced; axe passes.

**8. Acceptance criteria**
- A visitor can sign up, receive the email, follow the link and land on `/onboarding` signed in (ACC-01, ACC-02; plan E2E).
- The form requires all four consents, shows the password rule, validates inline and keeps values on error (TRS-08, UI-05).
- The sign-up page never reveals whether an email is registered.

**9. Dependencies and integration**
- **Prerequisites:** S01 (`useLegalCurrent`, legal pages), S04 (sign-up API), S05 (verify, resend), S10 (auth module, form helper, resend button, E2E harness).
- **Contracts provided:** the `/onboarding` route (P1.3 replaces "Coming soon").
- **Downstream:** P1.3 (onboarding page).
- **Parallel:** with S12, S13.
- **Unresolved:** A-12 (consent wording).

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: 458 non-test lines added across 9 files (comments and locale strings included).


**Implementation notes (2026-11-04)**
- **Commit:** `faa0602` on `slice/pp1.1-s11` (from `slice/pp1.1-s10`), pushed; no PR yet (D-241).
- **Production guard (D-245):** `/sign-up` is the form only when `import.meta.env.MODE !== 'production'`; production keeps "Coming soon". Checked on a production build: the sign-up page code is absent; only the lazy `auth` locale chunk still contains the placeholder sentence (never shown). Replace `auth:signUp.hostingConsentPlaceholder` and remove the guard when counsel's wording is approved (D-229).
- **Deviations:** `useLegalCurrent` did not exist (the spec assumed S01 built it); added in `features/auth/hooks.ts` with `keys.legalCurrent`. The form keeps four booleans and builds `acceptedDocuments` from the current versions; on `LEGAL_ACCEPTANCE_REQUIRED` it reloads them and clears the three document boxes (the hosting box stays). The verify page has the default tab title. Check-email takes the email from navigation state only, never the URL.
- **Verify page:** one call even under StrictMode (ref guard), the token is removed with `history.replaceState` before the call, success fetches the session fresh (as in S10) and opens `/onboarding`; expired → `TOKEN_EXPIRED`, anything else → `TOKEN_INVALID` (D-233 texts), each with an Email field and the resend button.
- **Tests:** `e2e/auth/sign-up.spec.ts` (plan E2E: sign up → Mailpit → verify → onboarding; invalid link; required boxes); `SignUpFlow.test.tsx` (verify once under StrictMode, token removed, expired link, check-email texts, documents changed). The test setup gained a `ResizeObserver` stub for the Radix checkbox.
- **Results (local):** format, lint (0 errors; the 4 existing `form.tsx` warnings), typecheck, architecture and raw-SQL checks, unit (API 295 + 2 skipped, web 167, shared 39), integration 132, tools 87, build, prod-bundle scan, size 196.22 kB of 250; Playwright 84 passed, 11 skipped, 2 local-only PWA failures (S10 notes).
- **Open, small:** with a too-short password, "Use 10 to 128 characters." shows as both the hint and the error (both approved texts).
- **Screenshots:** `docs/screenshots/pp1.1-s11/` (sign-up desktop and mobile in light and dark, errors, invalid link).

**Approved copy and decisions (D-245, 2026-11-04)**
- Sign-up, check-email, verify and onboarding texts as listed in D-245; expired and invalid links reuse D-233.
- **Data-hosting checkbox wording is a dev/test placeholder** (not counsel-approved): production builds keep `/sign-up` as "Coming soon" until counsel's wording replaces it (D-229).
- Check-email never reveals whether an email has an account.

---

### PP1.1-S12 — Web password reset

**1. Identity**
- **Feature:** `ForgotPasswordPage` (`/forgot-password`) asks for an email and always shows "If an account exists, we sent a link". `ResetPasswordPage` (`/reset-password?token=`) asks for a new password (with the rule shown), submits once, and on success sends the user to sign in with a confirmation; expired and invalid links show a "request a new link" path.
- **Value:** ACC-05 end to end; the plan's E2E "forgot/reset flow".

**2. Traceability**
- **SRS:** ACC-05, UI-05, C-7.
- **Plan tasks:** P1.1 T10 (`ForgotPasswordPage`, `ResetPasswordPage`).
- **Inherited acceptance:** plan E2E "forgot/reset flow".

**3. Scope**
- **Included:** the two pages; API calls and hooks (`forgotPassword`, `resetPassword`); routes; strings; the token removed from the URL after submit; after a successful reset, the session cache is cleared (all sessions were revoked server-side) and the user goes to `/sign-in` with a "Password changed, sign in" message.
- **Excluded:** password-changed notification email (G-4).
- **Behavior after:** a user who forgot their password can set a new one from the email and sign in with it.
- **Edge cases:** `RATE_LIMITED` on forgot shows a message with the wait time; reset with a short password → inline error, token not consumed.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/auth/pages/ForgotPasswordPage.tsx` | New | Request link | Plan file table |
| `apps/web/src/features/auth/pages/ResetPasswordPage.tsx` | New | Set password | Plan file table |
| `apps/web/src/features/auth/api.ts`, `hooks.ts` | Existing | Calls | Wiring |
| `apps/web/src/app/router.tsx` | Existing | Routes | Plan |
| `packages/shared/locales/en/auth.json` | Existing | Strings | C-7 |
| `apps/web/e2e/auth/password-reset.spec.ts` | New (test, 0 LOC) | Plan E2E | Plan tests |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `ForgotPasswordPage.tsx` | New | 60 |
| `ResetPasswordPage.tsx` | New | 80 |
| `api.ts`, `hooks.ts` | Modified | 20 |
| `router.tsx` | Modified | 6 |
| `locales/en/auth.json` | Modified | 25 |
| **Total** | | **~190** |

**6. Implementation steps**
1. Write `e2e/auth/password-reset.spec.ts` and page unit tests. They fail.
2. Implement API calls, hooks and pages; add routes and strings.

**7. Testing plan**
- **E2E (full stack):** forgot for a seeded member → generic message → email in Mailpit → reset with a new password → sign-in page message → sign in with the new password works, old password fails; forgot for an unknown email → same message, no email in Mailpit; an expired link shows the expired state.
- **Unit:** pages render rule, errors and success states.

**8. Acceptance criteria**
- The forgot/reset flow works end to end in the browser (plan E2E) and never reveals whether an email exists (ACC-05).

**9. Dependencies and integration**
- **Prerequisites:** S07 (API), S10 (auth module, form helper, harness).
- **Contracts provided:** none beyond the pages.
- **Downstream:** none.
- **Parallel:** with S11, S13.
- **Unresolved:** none.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: 313 non-test lines added across 10 files (comments and locale strings included).


**Implementation notes (2026-11-04)**
- **Commit:** `bf6119d` on `slice/pp1.1-s12` (from `slice/pp1.1-s11`), pushed; no PR yet (D-241).
- **Deviations:** the reset page removes the token from the URL on arrival (the spec said after submit), so it never stays in history or a referrer; the token is kept in component state. The reset form reuses `changePasswordRequestSchema` (same 10–128 rule, field `newPassword`). The "password changed" email after a reset was already added in S07 (D-243), so the spec's G-4 exclusion no longer applies.
- **Shared:** `PasswordHint` (hides the rule while the length error shows, D-246) on sign-up and reset. A fifth seed account `e2e-reset@example.com`: a reset ends all its sessions, so no other spec may use it.
- **Tests:** `e2e/auth/password-reset.spec.ts` (forgot → Mailpit → short password inline error with the hint hidden → new password → sign-in confirmation → sign in; the "password changed" email; unknown email same answer; invalid link). The S11 verify unit test got a 5 s wait (it timed out once under full-suite load).
- **Size budget (found here):** `size-limit` read 234.08 kB, but `index.html` loads only 178.95 kB gzipped. Chunks shared between lazy pages (form, dropdown menu, input, ...) are not dynamic entries, so `vite.config.ts` writes them to `assets/`, not `assets/lazy/`, and the budget counts them. Proposed to the founder: measure what `index.html` loads.
- **Results (local):** format, lint (0 errors; the 4 existing `form.tsx` warnings), typecheck, architecture and raw-SQL checks, unit (API 295 + 2 skipped, web 167 twice, shared 39), integration 132, tools 87, build, prod-bundle scan; Playwright 88 passed, 13 skipped, 2 local-only PWA failures (S10 notes).
- **Screenshots:** `docs/screenshots/pp1.1-s12/` (forgot and sent on desktop and mobile, short password, invalid link).

**Approved copy and decisions (D-246, 2026-11-04)**
- Forgot and reset page texts as listed in D-246; link errors reuse D-241; the hint hides while the length error shows.

---

### PP1.1-S13 — Web settings hub and password change

**1. Identity**
- **Feature:** `/settings` becomes a settings hub listing sections (only "Account" active in P1.1; later phases add theirs). `/settings/account` lets a member change their password. Changing it needs a recent re-authentication: when the API answers 403 `REAUTH_REQUIRED`, a reusable `ReauthDialog` asks for the current password, calls `POST /auth/reauthenticate`, and retries the original action.
- **Value:** SEC-03 in the UI; the `ReauthDialog` pattern for every later sensitive setting (P1.12 deletion, etc.).

**2. Traceability**
- **SRS:** SEC-03, UI-05, C-7.
- **Plan tasks:** P1.1 T10 (`ReauthDialog`, `AccountSettingsPage`). Your decision: `/settings` hub + `/settings/account`.
- **Inherited acceptance:** plan: "reauth dialog reused for sensitive settings"; "`AccountSettingsPage.tsx` — Change password (with reauth)".

**3. Scope**
- **Included:**
  - `features/settings/pages/SettingsHubPage.tsx` (`/settings`, `RequireAuth`): a list of sections from `features/settings/sections.ts` (`{ id, labelKey, path, release }`), with "Account" active; P1.3, P1.12 and P2.2 add entries.
  - `features/settings/pages/AccountSettingsPage.tsx` (`/settings/account`): shows the email (read-only) and a change-password form (new password + confirm, rule shown); submit → `useChangePassword` wrapped by `withReauth`; success toast "Password changed; other devices were signed out".
  - `features/auth/components/ReauthDialog.tsx` and `features/auth/useReauth.ts`: `withReauth(action)` runs the action; on `REAUTH_REQUIRED` opens the dialog (password field, `INVALID_CREDENTIALS` and `SIGN_IN_LOCKED` messages), reauthenticates, then retries once; cancel aborts.
  - API/hooks: `reauthenticate`, `changePassword`.
  - Router: `/settings` (hub) replaces the M0.3 "Coming soon"; `/settings/account`. The More sheet and account menu "Settings" link to `/settings`.
  - Strings: `packages/shared/locales/en/settings.json` is not in plan §2.5's list, so strings go under `common:settings.*` (hub) and `auth:account.*` (account page and dialog).
- **Excluded:** preferences (P1.3), privacy/export/delete (P1.12), notifications (P2.2), email change (not in P1.1).
- **Behavior after:** a member changes their password through the dialog flow; other devices are signed out.
- **Edge cases:** confirm mismatch → inline error (client only); the dialog traps focus and returns it to the submit button; a lockout during reauth shows the countdown message.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/settings/pages/SettingsHubPage.tsx` | New | Hub | Your decision |
| `apps/web/src/features/settings/sections.ts` | New | Section registry | Extension point |
| `apps/web/src/features/settings/pages/AccountSettingsPage.tsx` | New | Change password | Plan file table |
| `apps/web/src/features/auth/components/ReauthDialog.tsx` | New | Re-authentication dialog | Plan file table |
| `apps/web/src/features/auth/useReauth.ts` | New | `withReauth` | Reuse |
| `apps/web/src/features/auth/api.ts`, `hooks.ts` | Existing | Calls | Wiring |
| `apps/web/src/app/router.tsx` | Existing | Routes | Plan |
| `packages/shared/locales/en/common.json`, `auth.json` | Existing | Strings | C-7 |
| `apps/web/e2e/auth/change-password.spec.ts` | New (test, 0 LOC) | E2E | Verification |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `SettingsHubPage.tsx` | New | 40 |
| `sections.ts` | New | 15 |
| `AccountSettingsPage.tsx` | New | 75 |
| `ReauthDialog.tsx` | New | 60 |
| `useReauth.ts` | New | 25 |
| `api.ts`, `hooks.ts` | Modified | 15 |
| `router.tsx` | Modified | 6 |
| `common.json`, `auth.json` | Modified | 20 |
| **Total** | | **~255** |

**6. Implementation steps**
1. Write `e2e/auth/change-password.spec.ts` and unit tests for `useReauth` (retries once after success; cancel rejects) and `ReauthDialog`. They fail.
2. Implement API calls, `useReauth`, `ReauthDialog`, the hub and account pages; routes and strings.

**7. Testing plan**
- **E2E (full stack):** a seeded member in two browser contexts; in context A, change password → dialog → wrong password → message → right password → success toast; context B's next navigation → redirected to sign-in (session revoked); sign in with the new password works; axe passes on the hub, the account page and the open dialog.
- **Unit:** `withReauth` flow; dialog focus management.

**8. Acceptance criteria**
- A member can change their password only after re-authenticating, and other devices are signed out (SEC-03).
- `/settings` lists sections with "Account" active, and the hub is the place later phases add settings.

**9. Dependencies and integration**
- **Prerequisites:** S08 (API), S10 (auth module, harness).
- **Contracts provided:** `withReauth` / `ReauthDialog`; the settings section registry and `/settings/<section>` convention.
- **Downstream:** P1.3 (Preferences section), P1.12 (Privacy, Export, Delete — uses `withReauth`), P2.2 (Notifications).
- **Parallel:** with S11, S12.
- **Unresolved:** none.

**10. Definition of done:** global DoD, plus the acceptance criteria. Actual LOC: 435 non-test lines added, 30 removed (comments and locale strings included).

---

**Implementation notes (2026-11-04)**
- **Commit:** `156bd76` on `slice/pp1.1-s13` (from `slice/pp1.1-s12`), pushed; no PR yet. **P1.1 is complete in code.**
- **Built:** `/settings` hub from `features/settings/sections.ts` (Account only), `/settings/account` (email read-only; new and confirm password; `PASSWORDS_DIFFERENT` inline), `useReauth` + `ReauthDialog` (on `REAUTH_REQUIRED`: current password, reauthenticate, retry once; cancel rejects with `ReauthCancelledError`). The lockout countdown moved to `features/auth/useCountdown.ts` (sign-in and the dialog). A seventh seed account `e2e-settings@example.com`.
- **Deviation:** the success message is an inline status line, not a toast. **Bug the browser test found (fixed):** the API client treated every 401 as a lost session, so a wrong password in the dialog reset the session and closed the dialog; now only `UNAUTHENTICATED` does (unit test added).
- **Size budget (D-247):** `apps/web/.size-limit.js` replaces `.size-limit.json` and counts what `dist/index.html` loads. With S13 the old glob read 256.91 kB (over 250) for a real first load of 181.6 kB. CI downloads the build artifact (`apps/web/dist`) before the size step, so it works there too.
- **Results (local):** format, lint (0 errors; the 4 existing `form.tsx` warnings), typecheck, architecture and raw-SQL checks, unit (API 295 + 2 skipped, web 173, shared 39), integration 132, tools 87, build, prod-bundle scan, size 181.6 kB; Playwright 91 passed, 14 skipped, 2 local-only PWA failures (S10 notes).

**Approved copy and decisions (D-247, 2026-11-04)**
- Settings hub, account page and re-authentication dialog texts as listed in D-247; existing messages reused.
- The size budget counts only what `index.html` loads.

## 5. Slice dependency graph

```
M0.2 + M0.3 baseline
   ├──▶ PP1.1-S01 (schema + legal docs) ──┐
   └──▶ PP1.1-S02 (credential rules) ─────┤
                                          ├──▶ PP1.1-S03 (sessions + guards + CSRF) ──┬──▶ PP1.1-S06 (sign-in + lockout) ──▶ PP1.1-S08 (reauth + change)
                                          │                                           ├──▶ PP1.1-S09 (activity days)
                                          └──▶ PP1.1-S04 (sign-up) ───────────────────┤
                                                                                      ├──▶ PP1.1-S05 (verify + resend)  ◀── S03, S04
                                                                                      └──▶ PP1.1-S07 (password reset)   ◀── S03, S04, S05
   S03 + S05 + S06 ──▶ PP1.1-S10 (web session, sign-in/out, full-stack E2E)
                           ├──▶ PP1.1-S11 (web sign-up + verify)   ◀── S01, S04, S05
                           ├──▶ PP1.1-S12 (web reset)              ◀── S07
                           └──▶ PP1.1-S13 (web settings + reauth)  ◀── S08
```

**Dependency list:**
- S01: M0.2 (S03, S05, S07), M0.3 (S05, S06, S07, S08)
- S02: M0.2 (S03, S05)
- S03: S01, S02
- S04: S01, S02 (M0.2 S08, S10, S11)
- S05: S03, S04
- S06: S01, S02, S03
- S07: S03, S04, S05
- S08: S03, S06
- S09: S01, S03
- S10: S03, S05, S06
- S11: S01, S04, S05, S10
- S12: S07, S10
- S13: S08, S10

There are no circular dependencies.

---

## 6. Parallelizable slices and required execution order

**Recommended order:** S01 → S02 → S03 → S04 → S05 → S06 → S07 → S08 → S09 → S10 → S11 → S12 → S13.

**Parallel windows:**

| Window | Slices that can run in parallel | Condition |
|---|---|---|
| Start | S01, S02 | — |
| After S01 + S02 | S03, S04 | — |
| After S03 | S06, S09 | — |
| After S03 + S04 | S05 | — |
| After S05 | S07 | — |
| After S06 | S08 | — |
| After S03 + S05 + S06 | S10 | — |
| After S10 | S11, S12 (needs S07), S13 (needs S08) | — |

**Critical path:** S01 → S03 → S05 → S10 → S11 (S04 must also be done before S05).

---

## 7. Requirement-to-slice traceability matrix

**SRS IDs (Edited SRS):**

| Requirement | Part | Slice(s) |
|---|---|---|
| ACC-01 | Sign-up with name, email, password ≥ 10 creates an unverified account | S02 (policy), S04 (API), S11 (page) |
| ACC-01 | Sends a verification email | S04 |
| ACC-02 | Link within 24 h verifies | S02 (TTL), S05 (API), S11 (page) |
| ACC-02 | Opens profile setup | S05 (signs in, your decision), S11 (→ `/onboarding`); page itself P1.3 |
| ACC-03 | Unverified accounts cannot act | S04/S05/S06 (no session before verification, your decision); S03 (`requireVerified` for later endpoints); enforcement points P1.5, P1.6, P1.8, P2.3 |
| ACC-04 | Secure session | S03 (sessions, cookie, CSRF), S06 (sign-in), S10 (web) |
| ACC-04 | 5 failures in 15 min → delay 15 min | S02 (rule), S06 (Redis lockout), S10 (countdown UI) |
| ACC-05 | Single-use link valid 1 h | S02 (TTL), S07 (API), S12 (pages) |
| ACC-05 | Does not reveal whether the email exists | S07, S12 |
| TRS-08 | Accept Terms, Privacy, Code of Conduct at sign-up | S04 (API), S11 (form) |
| TRS-08 | Record version and date | S04 (`consents`) |
| LEG-04 | Publish the four documents | S01 (registry, pages; placeholder content until M0.4 T1) |
| LEG-04 | Record acceptance | S04 |
| LEG-01 | Consent for hosting outside Ethiopia | S04 (`data_hosting` consent), S11 (checkbox); wording pending counsel (D-1) |
| SEC-03 | Salted hashing | S02 (Argon2id), S06 (rehash) |
| SEC-03 | 30 days of inactivity | S03 |
| SEC-03 | Re-authentication for sensitive settings | S08 (API), S13 (UI) |
| SEC-05 | `signUp`, `signIn`, `passwordForgot`, `resendVerification` | S04, S06, S07, S05 |
| COM-03 | Essential emails without unsubscribe link | S04, S07 (templates); domain authentication M0.4 T2 |
| UI-05 | Inline validation, keep data on error | S10 (`applyServerErrors`), S11, S12, S13 |
| ADM-02 | Activity data | S09 (metrics in P1.13) |
| PRIV-01 | Minimal data: IP stored only as a salted hash | S03 |

**Plan tasks:**

| Plan task | Slice(s) |
|---|---|
| T1: models, migration, seed legal documents | S01 |
| T2: password policy, token, lockout rule | S02 |
| T3: Argon2 hasher, `needsRehash` on sign-in | S02 (hasher), S06 (rehash) |
| T4: sign-up (session creation moved to verification) | S04; session part in S05 |
| T5: verify, resend, sign-in | S05 (verify, resend), S06 (sign-in) |
| T6: session middleware | S03 |
| T7: CSRF middleware; `GET /auth/session` returns the token | S03 |
| T8: forgot, reset, reauthenticate, change, `requireRecentAuth` | S07 (forgot, reset), S08 (reauth, change, guard) |
| T9: activity tracking | S01 (table), S09 (middleware) |
| T10: web pages, banner, reauth dialog, legal links | S10, S11, S12, S13; legal pages S01; `VerifyEmailBanner` not built (decision consequence, §1) |
| T11: verify and reset templates | S04 (verify + existing-account notice), S07 (reset) |

**Plan tests and DoD:**

| Plan item | Verified in |
|---|---|
| Unit: password policy; token expiry 24 h / 1 h; lockout 5 vs 6 | S02 |
| Unit: CSRF timing-safe compare | S03 |
| [ACC-01] integration tests | S04 (adapted: 202, no 409) |
| [ACC-02] integration tests | S05 |
| [ACC-04] integration tests | S06 |
| [ACC-05] integration tests | S07 |
| [SEC-03] 30-day expiry; change without/with reauth | S03, S08 |
| CSRF 403 `CSRF_INVALID` | S03 |
| 6th sign-up per hour from one IP → 429 | S04 |
| Suspended user sign-in → 403 (reason in P1.11) | S06 |
| E2E sign up → Mailpit → verify → onboarding | S11 |
| E2E forgot/reset | S12 |
| E2E banner and resend | Banner not built (decision consequence); resend covered in S10 (sign-in page) and S11 (check-email and expired link) |
| DoD: cookie flags asserted | S03 |
| DoD: no password, token or cookie in logs | S03 (harness), extended by S04–S08 |
| DoD: emails render in Mailpit | S10–S12 E2E (Mailpit) |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Identity tables and enums (`users`, `user_roles`, `sessions`, `auth_tokens`, `legal_documents`, `consents`, `profiles`, `user_activity_days`) | S01 | Every slice; P1.2 (roles), P1.3 (profiles, preferences), P1.11 (status), P1.12 (consents, deletion), P1.13 (activity) |
| `LegalDocumentRepository.current()`, `GET /legal/current`, `/legal/:doc[/:version]`, Markdown file convention | S01 | S04, S11; P1.6 (IP notice link); P1.14 T23 (non-v0 gate) |
| `validatePassword`, `generateToken`/`TOKEN_TTL`/`tokenState`, `LOCKOUT`, `normalizeEmail`, `signInEligibility`, `PasswordHasher`, `limits.auth` | S02 | S03–S08, web forms; P1.12 (`account_delete` TTL); P2.5 |
| `req.actor` / `req.session`; `SessionService` (`create`, `resolve`, `revoke`, `revokeAll`) | S03 | Every later endpoint; P1.11 and P1.12 revoke sessions |
| `requireAuth`, `requireVerified`, CSRF middleware + allow-list | S03 | Every mutating endpoint from P1.2 on; ACC-03 enforcement in P1.5, P1.6, P1.8, P2.3 |
| `GET /auth/session` (`SessionUser`, `csrfToken`) | S03 | M0.3 `apiFetch` CSRF header; S10 `useSession` |
| Identity events (`UserSignedUp`, `VerificationRequested`, `SignUpAttemptedOnExistingAccount`, `PasswordResetRequested`) and the "token created in the handler" pattern | S04, S07 | P1.2 audit subscriptions; P1.12 (deletion confirmation follows the same pattern) |
| `ConsentRepository` and consent kinds (`terms`, `privacy`, `code_of_conduct`, `data_hosting`) | S04 | P1.12 (withdrawal, export), P3.10 (`ai_personalization`) |
| Email templates `verify-email`, `signup-existing-account`, `reset-password` | S04, S07 | — |
| `GoneError` (410) / `BadRequestError` (400) mapping | S05 | Later token flows |
| `AttemptCounter` | S06 | S08; P2.5 (if needed) |
| `requireRecentAuth(windowSec)` | S08 | P1.12 deletion; later sensitive settings |
| `user_activity_days` | S09 | P1.13 ADM-02 |
| `features/auth` API and hooks; `applyServerErrors`; `ResendVerificationButton`; full-stack E2E harness (Mailpit helper, seed, storage states) | S10 | S11–S13; every later web form and E2E |
| `/onboarding` route | S11 | P1.3 |
| `withReauth` / `ReauthDialog`; settings section registry and `/settings/<section>` | S13 | P1.3, P1.12, P2.2 |

**Boundary with P1.2:** P1.2 adds `requireRole`, role management, the audit log and the admin console. It reads `user_roles` (every user has `member` from S04) and `req.actor.roles` (S03).

**Boundary with P1.3:** P1.3 replaces `/onboarding`, extends `profiles`, adds the Preferences section to the settings hub, and lets users edit `locale`, `calendar` and `theme` (columns created in S01; `SessionUser` already carries `locale` and `calendar`).

**Boundary with P1.11 / P1.12:** P1.11 adds the reason and appeal link to the sign-in 403s, sets `status`/`suspended_until`, and revokes sessions via `SessionService.revokeAll`. P1.12 adds account deletion (using `requireRecentAuth`, the `account_delete` token purpose and the handler pattern) and consent withdrawal.

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? | Justification |
|---|---|---|---|
| S01 | ~335 | **In range** | — |
| S02 | ~155 | Below | Pure rules and one adapter; a shared foundation used by six flows. Merging into a flow would hide rules that P1.12 and P2.5 also reuse. |
| S03 | ~410 | **In range** | — |
| S04 | ~405 | **In range** | — |
| S05 | ~120 | Below | One flow with two small endpoints. Merging with S04 (→ ~525) would exceed 500; merging with S06 would combine two different user actions (follow a link vs sign in). |
| S06 | ~175 | Below | One flow. Lockout and sign-in are inseparable, so they stay together; merging with S08 would mix ACC-04 with SEC-03 re-authentication. |
| S07 | ~160 | Below | One flow (ACC-05). |
| S08 | ~110 | Below | One flow (SEC-03 re-authentication). |
| S09 | ~55 | Below | A single middleware with its own requirement (ADM-02 data) and no relation to the auth flows' behavior. |
| S10 | ~425 | **In range** | — |
| S11 | ~365 | **In range** | — |
| S12 | ~190 | Below | Two small pages for one flow. |
| S13 | ~255 | Below | One settings feature with its dialog. |
| **Total** | **~3,160** | | Five slices are inside the range; eight are below. No slice exceeds 500 LOC. |

**If you prefer fewer, larger slices,** these are the most natural merges (only S12 + S13 reaches the range; the API flows are genuinely small), each at the cost of the one-feature rule:

- S07 + S08 (~270, still below) or S06 + S08 (~285, still below): "password security".
- S05 + S07 (~280, still below): "email-link flows" (verify and reset share the token handling).
- S12 + S13 (~445, in range): "account web pages".
- S02 + S09 (~210): not recommended (unrelated).

This document keeps them separate. Say if you want any of them merged.

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: the target phase is P1.1, same conventions (Edited SRS IDs only; `docs/slices/P1.1/`; `PP1.1-Sxx`; earlier phases planned but not built).
- D-b: sign-up never reveals whether an email exists; verified owners get a "someone tried to sign up" email (resolves plan Q-5).
- D-c: users must verify before getting a session; sign-in is refused until verified.
- D-d: a separate required data-hosting consent at sign-up (`consents.kind = 'data_hosting'`), wording pending counsel.
- D-e: the verification link signs the user in and opens `/onboarding`.
- D-f: re-sign-up for an unverified account resends verification only; original details kept.
- D-g: legal documents are Markdown in the web app, referenced by seeded `legal_documents` rows.
- D-h: suspended/banned sign-in returns the code (and `suspendedUntil`); reason and appeal link in P1.11.
- D-i: unverified sign-in with the correct password → 403 `EMAIL_NOT_VERIFIED` with a resend option (resend by email, always 202).
- D-j: the M0.3 dev session override is removed; E2E signs in for real.
- D-k: password rule is length only (10–128); no breach-list check.
- D-l: `/settings` hub + `/settings/account`.
- D-m: if Redis is down, sign-in skips the lockout check and reports the error.

**Assumptions (please confirm or correct):**
- **A-1:** a successful password reset also marks the email verified (the reset link proves ownership of the email). Without this, an unverified user who resets would still be refused at sign-in.
- **A-2:** a suspended account whose `suspended_until` has passed may sign in, and its status is set back to `active` at that moment.
- **A-3:** `pending_deletion` and `deleted` accounts get the generic 401 `INVALID_CREDENTIALS` at sign-in (P1.12 handles cancellation through support, plan Q-15).
- **A-4:** failed re-authentication attempts count toward the same lockout counter as sign-in.
- **A-5:** the "someone tried to sign up with your email" notice is sent at most once per hour per account; re-sign-up resends for unverified accounts share the `resendVerification` limits.
- **A-6:** signing in while a session cookie is already present revokes that old session (session-fixation defence).
- **A-7:** activity days use UTC dates (`YYYY-MM-DD` string column, because the portable schema forbids `@db.Date`).
- **A-8:** legal URLs are `/legal/<slug>` for the current version and `/legal/<slug>/<version>` for a specific one; v0 placeholders carry a "draft" banner; the P1.14 launch gate requires non-v0 versions.
- **A-9:** dependencies: `argon2` (plan §1.2), `react-hook-form` and `@hookform/resolvers` (plan §1.2), and `react-markdown` (named in plan §2.4 for R3, needed now for legal pages).
- **A-10:** the raw verification and reset tokens are generated inside the outbox handlers (worker), so they are never stored in `outbox_events.payload`; only their hashes reach the database.
- **A-11:** `SessionUser` stays as the plan defines it (`theme` is not included; P1.3 decides whether to add it).
- **A-12:** the data-hosting consent is recorded with the current Privacy Notice version; its checkbox text is placeholder wording until counsel answers D-1.
- **A-13:** `ip_hash` is HMAC-SHA256 of the IP with a secret `IP_HASH_SALT` (new production secret).
- **A-14:** E2E test users are created by a test-only seed script through the repositories, not through a test API endpoint.
- **A-15:** `POST /auth/sign-out` is idempotent (204 even without a session).

**Risks:**
- **R-1:** timing differences between sign-up branches could still leak account existence. Mitigation: every branch runs one Argon2 hash and writes one outbox row; email sending is asynchronous in all branches.
- **R-2:** the `argon2` native module must build or download prebuilt binaries for Windows dev machines, CI (Linux) and Render. Mitigation: pin a version with Node 24 prebuilds; CI runs on the same OS family as Render.
- **R-3:** Mailpit-based E2E adds CI time and moving parts (API, worker, database, Redis). Mitigation: one full-stack `e2e` job with health waits; Playwright retries once with traces.
- **R-4:** the verify link auto-signs in; anyone who obtains a fresh link (forwarded email) gets a session. Mitigation: single use, 24 h, hashed storage, link removed from the URL after use.
- **R-5:** with Redis down, the lockout is off (your decision D-m). Mitigation: Argon2 cost and the IP rate limit (also fail-open) still slow guessing; errors alert through Sentry.
- **R-6:** email deliverability without the authenticated domain (M0.4 T2) would block sign-up in production. Mitigation: production launch depends on M0.4 T2.

**Gaps (known, not silently dropped):**
- **G-1:** the plan's `VerifyEmailBanner` and the SRS ACC-03 scenario text ("Verify your email to publish") have no place in P1.1, because unverified users cannot sign in (D-c). The blocking guard (`requireVerified`) and the resend paths exist; if a later feature creates signed-in unverified users (e.g. email change), that phase adds the banner.
- **G-2:** email change (`auth_tokens.purpose = email_change`) is not in any P1.1 task and is not built.
- **G-3:** re-acceptance of new legal versions by existing users is not in any P1.1 task. When M0.4 T1 publishes v1, existing users keep their v0 consents. Candidate for P1.12 or P1.14.
- **G-4:** no "your password was changed" notification email (not in the plan).
- **G-5:** real legal texts (M0.4 T1), consent wording (D-1, counsel) and the email domain (M0.4 T2) are external prerequisites for production.

**Unresolved questions:** none block S01–S13. A-1 to A-15 are open for your confirmation.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase P1.1 requirement mapped to at least one slice | Yes: ACC-01–05, TRS-08, LEG-04, SEC-03, SEC-05 (part), COM-03 (part) and the added LEG-01 consent, UI-05 (part), ADM-02 data and PRIV-01 (§7). |
| Every plan task T1–T11 mapped | Yes (§7); T4's session creation moved to S05 and T10's banner not built, both as consequences of your decisions (§1) |
| Every plan file-table row mapped | Yes; files appear in the slices' file plans (identity domain, application, infrastructure, http, shared middleware, templates, seed, shared schemas and locales, web feature files, router) |
| Every plan test and DoD item verified by a slice | Yes (§7), with the adaptations required by your decisions (202 sign-up, no banner, reason in P1.11) |
| Your decisions D-b to D-m reflected | Yes: S04 (generic sign-up, notice, resend-only, hosting consent), S05 (verify signs in, public resend), S06 (unverified 403, suspended/banned codes, Redis fail-open), S01 (Markdown legal docs), S10 (override removed), S02 (length rule only), S13 (settings hub) |
| Each slice implements exactly one cohesive feature | Yes: schema+legal publication / credential rules / sessions and guards / sign-up / verification / sign-in / reset / re-authentication / activity / web sign-in / web sign-up / web reset / web settings |
| Each slice has a clear scope boundary (included and excluded) | Yes, in §3 of each slice |
| Production LOC excludes tests, E2E seed, generated migrations, legal content and docs | Yes (§2 methodology) |
| Exceptions to 300–500 justified, not inflated | Yes (§9) |
| File paths: no existing code; paths are New or created by an earlier slice (M0.x or P1.1) | Yes |
| Dependencies form a valid order with no cycles | Yes (§5, §6) |
| No slice relies on unimplemented functionality | Yes. External prerequisites (legal texts, consent wording, email domain) affect production, not implementation. |
| Tests and acceptance criteria verify observable behavior | Yes |
| No scope leakage into P1.2+ | Yes. Roles management, onboarding, preferences, suspension reasons, deletion, email change and Google sign-in are excluded explicitly. |
