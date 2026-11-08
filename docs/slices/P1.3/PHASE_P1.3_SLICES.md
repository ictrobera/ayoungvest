# Phase P1.3 — Onboarding and profiles: implementation slices

**Source plan:** `docs/IMPLEMENTATION_PLAN.md` §5 "P1.3 — Onboarding and profiles" (tasks T1–T9), with §1.4, §2.1–§2.5, §2.7, §12, §13.3 (Q-6, Q-7).
**Authoritative SRS:** `docs/EditedAyoungVest — Software Requirements Specification.docx` (v0.1, Oct 11, 2026).
**Prerequisite decompositions:** `docs/slices/M0.1/` – `M0.4/`, `P1.1/`, `P1.2/`. These phases are planned but **not built**; their slice specs are the assumed baseline.
**Slice ID format:** `PP1.3-Sxx`.
**Sizing rule (your decision):** merge small features so slices land at about 300–500 production LOC.
**Status:** S01–S08 built; S09 in progress (see the implementation notes in each slice).
**Numbering (D-262, 2026-11-07):** four of the eight planned slices were split while building (D-256, D-257, D-258, D-261), so P1.3 now has **12 slices**. This document uses the new numbers throughout; a section that was split carries both numbers in its heading. Decision-log entries written before the renumbering keep the numbers they used at the time.

---

## 1. Phase P1.3 scope summary

**Objective (from the plan, extended by your decisions):** a verified user goes through a skippable onboarding wizard (now including a profile-visibility choice), then maintains a full profile with photo, experience, education/training and publications. Profiles are members-only by default; members-only profiles are hidden from visitors and search engines, and public profiles show link previews when shared. Profile photos are cropped square and stored as a ≤ 300 KB WebP. Users set language, calendar and theme in Preferences.

**What P1.3 inherits:**

- **P1.1:** `users` (`locale`, `calendar`, `theme`), minimal `profiles` (`display_name`), `consents` + `ConsentRepository`, `req.actor`, `requireAuth`/`requireVerified`/CSRF, `SessionUser`, `/onboarding` route ("Coming soon"), settings hub and section registry (PP1.1-S13), `applyServerErrors`, full-stack E2E harness.
- **P1.2:** `requireRole` (not needed here), audit (not needed: no staff actions in P1.3).
- **M0.2:** `Storage` port + S3 adapter (public bucket, `publicUrl`), outbox, rate-limit policy `upload` (60/h/user), error envelope, Redis connection. The `Cache` port was deferred "until a phase needs it" (M0.2 D-k): **P1.3 needs it** (profile-meta cache) and adds it.
- **M0.3:** layouts, router, `AdaptiveLayout`, `PageMeta`, `useFormat`, `ThemeProvider` + no-flash script, `LanguageSwitcher`, Vercel Edge Middleware for `/api/*` (PM0.3-S07), state components, dev gallery.
- **M0.4:** vocabulary confirmation (PM0.4-S12) — non-blocking; codes can change in code.

**Requirements in scope:**

| SRS ID | Text (Edited SRS) | P1.3 part |
|---|---|---|
| ACC-07 | "When a new user completes onboarding, the system shall ask for role(s), location, languages, skills, interests, sectors and what they are looking for or can help with, and allow every field to be skipped and edited later." | Wizard (plus the visibility step), every step skippable, all fields editable later |
| PRF-01 | "… profile with photo, name, headline, bio (up to 2,000 characters), status line, location, languages, skills, interests, links, 'can help with' tags and 'looking for' tags." | Profile fields, vocabularies, skills, links |
| PRF-02 | "… add, edit, reorder and delete experience, education and training, and research and publication entries." | Entry CRUD and reorder |
| PRF-03 | Projects on profile | Placeholder section only (P1.7 fills it) |
| PRF-05 | Profile activity tab | Placeholder tab only (P1.8 fills it) |
| PRF-06 | "When a user sets profile visibility to 'members only', the system shall hide the profile from visitors and search engines." | Visibility policy, 404 for visitors, `noindex` (API header, page meta, edge `X-Robots-Tag`) |
| PRF-07 | "… accept JPEG, PNG or WebP up to 5 MB and store a compressed copy no larger than 300 KB." | Upload middleware, image pipeline |
| L10N-01 (R1) | Language switching; Ethiopian calendar "where chosen" | Preferences page (language, calendar, theme) |
| LEG-01 | Consent | Visibility choice recorded as consent |
| UI-05, UI-03, ACC-A-01 | Forms, states, accessibility | All web slices (keyboard reorder, keyboard/touch crop) |
| USE-01 | Profile + project in < 10 minutes | Short, skippable wizard |

**Your decisions for this phase (2026-10-17):**

- **Visibility is chosen in onboarding:** a preselected "Members only" option (not blocking); continuing or skipping keeps Members only; one plain-language line per option; the choice and its timestamp are recorded as consent (LEG-01); changeable any time; accounts created any other way (CLI, seed, import) default to Members only; project visibility (PRJ-06) stays separate.
- **Interests use the sector codes** (plan Q-6).
- **Languages:** BCP 47 codes (so ISO 639-3 codes like `sid`, `wal`, `gru` work); a curated "common" section (Ethiopian languages, then major world languages) above a searchable full list (ISO 639-1 plus relevant 639-3 codes); display names from `Intl.DisplayNames` in the UI language with an English fallback and a small override map; optional proficiency (basic, conversational, fluent, native); separate from the interface language.
- **Onboarding redirect until done:** users without `onboarding_completed_at` land on `/onboarding` after each sign-in until they finish or skip through it.
- **Avatar:** client square crop (keyboard and touch, with "Use as is"), server applies EXIF orientation, center-crops square, strips all EXIF (incl. GPS), resizes to 512×512 WebP ≤ 300 KB; server validates JPEG/PNG/WebP ≤ 5 MB regardless of the client; only the processed file is stored.
- **Profile URLs:** `/u/:userId`, with `/profile` redirecting to your own; the `:param` resolution is designed so handles can be added later and ID links keep working forever; visitors opening a members-only profile see a sign-in prompt (no profile data) and the page is `noindex`; Open Graph tags only for public profiles; a "Copy profile link" button on your own profile. Handles are an open question for a later phase.
- **Theme syncs from the server:** `theme` (`light | dark | system`) is added to `SessionUser`; after sign-in the server value wins and is written to localStorage (no flash next load); toggling while signed in saves optimistically with revert on failure; sign-out keeps the last theme locally.
- **Count caps** enforced on the server through shared Zod schemas, with translated limit messages and a test per cap: skills ≤ 30, languages ≤ 15, each tag kind ≤ 15, experiences ≤ 50, educations ≤ 50, **publications ≤ 100**.
- **Open Graph via the Edge Middleware:** `GET /profiles/:id/meta` returns name, headline and avatar URL for public profiles only, and the same generic response for members-only or unknown IDs; every injected value is HTML-escaped; ~1 s timeout with generic fallback (fail open for the page, closed for data); meta cached ~5 minutes and invalidated on profile or visibility change; `X-Robots-Tag: noindex` for members-only and unknown profiles; reusable later for project pages (P2.6).

**Phase dependants:** P1.5 (block check in `canViewProfile`), P1.6 (`TagPicker`, `CountrySelect`, `SkillAutocomplete` reuse), P1.7 (projects section), P1.8 (activity tab), P1.9 (search reads profiles/tags; excludes members-only from public search), P1.12 (profile hiding, export, deletion), P2.6 (OG mechanism for projects), P2.7, P2.9, P3.11.

**Out of scope:** connections/follows/blocks (P1.5; `BlockQuery` stub returns false), projects on profile (P1.7), activity (P1.8), highlights (PRF-04, R2), verification badges (PRF-10, R3), usernames/handles (later; open question), sitemap (P1.14), account deletion/export (P1.12).

---

## 2. Decomposition principles and LOC methodology

**Principles:**

1. **One cohesive feature per slice, 300–500 LOC** (your sizing rule). Slightly unrelated small parts are merged only when they share a screen or contract (e.g. avatar processing and share previews both produce what others see of a profile; profile page and preferences share the "my profile" area).
2. **Shared foundations separately** when several slices and later phases reuse them: vocabularies and schema (S01–S02), profile pickers (S08).
3. **TDD** with unit tests for policy, normalization and image processing; integration tests per endpoint with the `[SEC-01] authorization` block (owner, second member, visitor, suspended owner); E2E on the full-stack harness.

**LOC methodology** (unchanged): counted — TS/TSX under `apps/api/src`, `apps/web/src`, `apps/web/middleware.ts`, `packages/shared/src`; `schema.prisma`; vocabulary code lists and translation JSON; YAML and `package.json` changes. Excluded — tests, fixtures (sample images), generated migration SQL, docs, comments. **Code lists:** the full language and country code lists are data; they are counted at one line per ~10 codes (compact arrays). All numbers are **estimates**; measure actual LOC with `npx cloc --vcs=git --not-match-f="\.test\." --exclude-dir=test,e2e,fixtures <changed paths>`.

---

## 3. Slice overview

| Slice ID | Feature | Dependencies | Estimated production LOC | Main deliverable |
|---|---|---|---|---|
| PP1.3-S01 | Profile vocabularies, languages, countries and limits | P1.1 | ~460 (with S02) | Vocab code lists (BCP 47 languages, ISO countries), `vocab.json` labels, display names, `limits.ts` caps. Actual 251. |
| PP1.3-S02 | Profile tables, visibility policy and profiles module | S01 | (with S01) | Migration `p1_3_profiles`, `canViewProfile`, profiles module skeleton. Actual 179. |
| PP1.3-S03 | Profile read API | S02 | ~480 (with S04) | `GET /profiles/:id`, `GET /me/profile`, `noindex`, `POST /me/onboarding/complete`, `GET /skills`. Actual 287. |
| PP1.3-S04 | Profile write API and settings | S03 | (with S03) | `PATCH /me/profile` (tags, languages, skills, links, visibility consent, caps), `PATCH /me/settings`, `theme` and `onboardingCompleted` in `SessionUser`. Actual 290. |
| PP1.3-S05 | Profile entries API | S02 | ~260 | CRUD + reorder for experiences, educations, publications with caps. Actual ~264. |
| PP1.3-S06 | Profile photo upload and processing | S04 | ~330 (with S07) | Upload middleware, sharp pipeline, `POST`/`DELETE /me/avatar`. Actual 225. |
| PP1.3-S07 | Profile share previews | S04, S06 | (with S06) | `Cache` port, profile events, `GET /profiles/:id/meta`, edge OG/robots injection for `/u/:id`. Actual 221. |
| PP1.3-S08 | Shared profile pickers | S01, S03 | ~260 | `TagPicker`, `SkillAutocomplete`, `CountrySelect`, `LanguagePicker`, display-name utility. Actual 448. |
| PP1.3-S09 | Onboarding wizard, part 1 | S04, S08 | ~470 (with S10) | Wizard shell (progress, Back/Skip/Next, step in the URL, save per step), redirect-until-done guard, steps 1–4. |
| PP1.3-S10 | Onboarding wizard, part 2 | S09 | (with S09) | Steps 5–8 (incl. visibility with consent), completion, settings link, full browser test. |
| PP1.3-S11 | Profile page and share link | S04, S07 | ~430 (with S12) | `/u/:id`, `/profile` redirect, header, about, read-only entries, visitor sign-in prompt, copy link, placeholders. |
| PP1.3-S12 | Preferences and theme sync | S04, S11 | (with S11) | Preferences page (language, calendar, theme on the server), theme sync rules. |
| PP1.3-S13 | Profile editing: basics, about, visibility | S04, S08, S11 | ~400 | `/profile/edit` Basics, About (tags, languages, skills, links), Visibility; Edit profile button (D-269). |
| PP1.3-S14 | Entry editors | S05, S13 | ~420 | Experience, education and training, research and publications: add, edit, delete, reorder by drag or Up/Down (D-269). |
| PP1.3-S15 | Photo upload and crop | S06, S13 | ~380 | Avatar uploader, crop dialog (keyboard and touch), Use as is, progress bar (A-11), Remove photo (D-269). |
| | **Total** | | **~3,160** (planned) | Thirteen slices after the splits; actual LOC per slice in its notes. |

---

## 4. Detailed slice specifications

### PP1.3-S01 and S02 — Profile data model, vocabularies, limits and visibility policy

**1. Identity**
- **Feature:** the profile data model and the rules every profile feature uses: the `p1_3_profiles` migration; controlled vocabularies (roles, sectors — also used for interests — lookingFor, canHelpWith) with English labels; the language list (BCP 47 codes, curated common section, full list) and country list (ISO 3166-1 alpha-2) with display names from `Intl.DisplayNames` plus an override map; all field and count limits in `limits.ts`; and the visibility policy `canViewProfile`.
- **Value:** consistent, validated profile data (FD-5c, ACC-07, PRF-01) and one place for PRF-06 visibility rules.

**2. Traceability**
- **SRS:** ACC-07, PRF-01, PRF-02 (entry tables), PRF-06 (policy), FD-5c.
- **Plan tasks:** T1 (vocab + labels + test), T2 (migration), T3 (limits and policy). Files `packages/shared/src/vocab/*`, `packages/shared/locales/en/vocab.json`, `modules/profiles/domain/{profile.ts, profile.policy.ts, limits.ts}`.
- **Inherited acceptance:** T1 "every code has an `en` label (a test iterates all vocabs)" — adapted: languages and countries get labels from `Intl.DisplayNames` with an override map, so the test checks that every code resolves to a non-code English name; T3 policy matrix (owner all; member public + members; visitor public only; suspended/banned/pending-deletion hidden from others; blocked → 404).

**3. Scope**
- **Included:**
  - **Vocabularies** (`packages/shared/src/vocab/`): `roles`, `sectors`, `lookingFor` (incl. `co_founder`), `canHelpWith` (incl. `co_founding`) from the plan's proposed lists (to be adjusted by PM0.4-S12); `languages.ts` — `COMMON_LANGUAGES` (ordered: `am`, `om`, `ti`, `so`, `sid`, `wal`, `aa`, `gru` (Gurage, A-1), `hdy`, `gmo`, …; then `en`, `ar`, `fr`, `sw`, `es`, `pt`, `zh`, `hi`, `de`, `it`, …) and `ALL_LANGUAGES` (ISO 639-1 codes plus selected 639-3 codes for Ethiopian and regional languages); `countries.ts` — ISO 3166-1 alpha-2 codes with `ET` first in UI ordering; `index.ts` — `isValidCode(vocab, code)`, `VOCAB_KINDS`.
  - **Display names** (`packages/shared/src/vocab/display-names.ts`): `languageName(code, uiLocale)` and `countryName(code, uiLocale)` via `Intl.DisplayNames`, falling back to English, then to `LANGUAGE_NAME_OVERRIDES` (for codes browsers do not know, e.g. some 639-3 codes), never returning the raw code.
  - **Labels** in `packages/shared/locales/en/vocab.json` for roles, sectors, lookingFor, canHelpWith; `language.proficiency.*` labels (basic, conversational, fluent, native).
  - **Limits** (`packages/shared/src/constants/limits.ts` `profile`): name 1–100, headline ≤ 120, bio ≤ 2,000, status line ≤ 100, city ≤ 100, links ≤ 10 (label ≤ 60, URL ≤ 2,048, http/https only), skills ≤ 30 (each ≤ 60 chars), languages ≤ 15, each tag kind ≤ 15, experiences ≤ 50, educations ≤ 50, publications ≤ 100, entry description ≤ 1,000, entry titles/organizations ≤ 150.
  - **Migration `p1_3_profiles`** (portable, plan §2.2):
    - `profiles` adds `headline?`, `bio?`, `statusLine?`, `countryCode?`, `city?`, `avatarKey?`, `visibility ProfileVisibility @default(members)`, `onboardingCompletedAt?`, `deletedAt?`.
    - `profile_tags` (`profileId`, `kind ProfileTagKind { role, interest, sector, looking_for, can_help_with }`, `code`), PK (`profileId`, `kind`, `code`), index (`kind`, `code`). (`language` is removed from the plan's enum because languages now carry proficiency.)
    - `profile_languages` (`profileId`, `code` (BCP 47, ≤ 35 chars), `proficiency? LanguageProficiency { basic, conversational, fluent, native }`, `position`), PK (`profileId`, `code`), index (`code`).
    - `skills` (`id`, `name`, `nameNormalized` UNIQUE); `profile_skills` (`profileId`, `skillId`, `position`), PK both.
    - `profile_links` (`id`, `profileId`, `label`, `url`, `position`).
    - `experiences` (`id`, `profileId`, `title`, `organization`, `countryCode?`, `startDate` (string `YYYY-MM`), `endDate?` (`YYYY-MM`), `isCurrent`, `description?`, `position`).
    - `educations` (`id`, `profileId`, `kind EducationKind { education, training }`, `institution`, `qualification`, `field?`, `startDate?`, `endDate?`, `description?`, `position`).
    - `publications` (`id`, `profileId`, `kind PublicationKind { research, publication }`, `title`, `venue?`, `year?`, `url?`, `description?`, `position`).
    - All child tables FK to `profiles` with cascade delete.
  - **Domain** (`modules/profiles/domain/`): `profile.ts` (types; `normalizeSkillName` — NFKC, lowercase, trim, collapse whitespace; safe for Ethiopic); `profile.policy.ts` — `canViewProfile(actor, profile, owner, blockedEither)`: owner → full; others → `false` if the owner's status is `suspended`, `banned`, `pending_deletion` or `deleted`, or `profile.deletedAt`, or `blockedEither`; member → public and members; visitor → public only. `BlockQuery` port with a stub returning `false` until P1.5.
  - Default `members` for every new profile regardless of creation path (DB default) — covers CLI, seed and import (your decision).
- **Excluded:** services and routes (S03–S04, S05); web pickers (S08).
- **Behavior after:** schema applied; vocabularies, limits and the policy are importable and tested.
- **Edge cases:** `Intl.DisplayNames` unavailable or returns the code → override map → English name; BCP 47 codes are stored lowercase for the language subtag (`am`, `sid`) and validated against `ALL_LANGUAGES`; `YYYY-MM` validated (month 01–12); skill names differing only in case, width or spacing normalize to the same value; Ethiopic `ዲዛይን` stays intact after normalization.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `packages/shared/src/vocab/{roles,sectors,lookingFor,canHelpWith}.ts` | New | Code lists | T1, FD-5c |
| `packages/shared/src/vocab/languages.ts`, `countries.ts` | New | BCP 47 and ISO lists, common section | Your decision |
| `packages/shared/src/vocab/display-names.ts` | New | `Intl.DisplayNames` + overrides | Your decision |
| `packages/shared/src/vocab/index.ts` | New | `isValidCode`, kinds | T1 |
| `packages/shared/locales/en/vocab.json` | Existing (PM0.3-S03) | Labels | T1 |
| `packages/shared/src/constants/limits.ts` | Existing | `profile` limits and caps | Your decision |
| `apps/api/prisma/schema.prisma` + migration | Existing / new (generated) | Profile tables | T2 |
| `apps/api/src/modules/profiles/domain/profile.ts`, `profile.policy.ts` | New | Normalization; policy | T3 |
| `apps/api/src/modules/profiles/application/ports.ts` | New | `BlockQuery` (stub), repositories declared | T3 |
| `apps/api/src/modules/profiles/index.ts`, `src/modules/index.ts` | New/existing | Module registration | Wiring |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| Four vocab files | New | 65 |
| `languages.ts` (common + full list) | New | 45 |
| `countries.ts` | New | 30 |
| `display-names.ts` | New | 35 |
| `vocab/index.ts` | New | 25 |
| `vocab.json` | Modified | 70 |
| `limits.ts` | Modified | 30 |
| `schema.prisma` | Modified | 110 |
| `domain/profile.ts`, `profile.policy.ts` | New | 35 |
| `application/ports.ts`, `index.ts`, `modules/index.ts` | New/modified | 15 |
| **Total** | | **~460** |

**6. Implementation steps**
1. Write `vocab.test.ts` (every code in the four vocabs has an `en` label; every language and country code resolves to a non-code English name; common languages are a subset of all languages; `isValidCode`).
2. Implement vocab files, display names and labels.
3. Write `limits.test.ts` (caps exported and positive) and add the limits.
4. Write `profile.policy.test.ts` (full matrix incl. statuses, deleted profile, block stub) and `normalizeSkillName` tests (case, NFKC, spacing, Ethiopic); implement the domain files.
5. Add models; generate `p1_3_profiles`; check no drift and that it applies on a database at the P1.2 state.
6. Integration `profiles.schema.test.ts`: cascades, unique `name_normalized`, PKs.

**7. Testing plan**
- **Unit:** vocab labels and display names; policy matrix; skill normalization incl. `ዲዛይን`; `YYYY-MM` validation helper.
- **Integration:** schema constraints; default visibility `members` on profile creation.
- **Regression risk:** a vocab code renamed after data exists; codes are append-only (documented in `vocab/index.ts`).

**8. Acceptance criteria**
- The migration applies cleanly with no drift; new profiles default to `members`.
- Every vocabulary code has an English label; every language/country code has a readable English name.
- The policy matrix tests pass.

**9. Dependencies and integration**
- **Prerequisites:** P1.1 (identity tables, `profiles`); M0.2 baseline.
- **Contracts provided:** vocab lists, `isValidCode`, display-name helpers, `limits.profile`, profile tables, `canViewProfile`, `BlockQuery` port (P1.5 implements), `normalizeSkillName`.
- **Downstream:** S02–S12; P1.5, P1.6 (sectors, countries), P1.9, P1.10 (sectors, countries).
- **Parallel:** no; first slice.
- **Unresolved:** A-1 (exact common list order and 639-3 additions to confirm with PM0.4-S12).

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC (S01 part after the D-256 split): 251 production lines including 73 lines of labels, below the 300–500 range because the migration, policy and module moved to the new S02.

**Implementation notes (2026-11-05, S01 = shared part)**
- **Branch:** `slice/pp1.3-s01` from `slice/pp1.2-s05`.
- **Built:** `packages/shared/src/vocab/`: `lists.ts` (roles, sectors, lookingFor, canHelpWith, proficiency from `docs/decisions/vocabularies-r1.md`, D-220), `languages.ts` (183 ISO 639-1 codes + `sid`, `wal`; common list per D-256), `countries.ts` (249 ISO 3166-1 codes; Ethiopia first in pickers), `display-names.ts` (`Intl.DisplayNames` → English → override map), `index.ts` (`VOCABS`, `VOCAB_KINDS`, `isValidCode`); English labels in `vocab.json`; `limits.profile`; a `./vocab` entry point so web pickers can import the lists without the rest of the package (D-200).
- **Checked:** every language and country code was checked against Node's `Intl.DisplayNames` (all known, no duplicates). `om` is shown as "Afaan Oromoo" in English (override), matching the interface-language switcher; Intl says "Oromo".
- **Labels:** copied from the approved vocabulary document (D-220), no new public text.
- **Results (local):** format, lint, typecheck, architecture checks, unit (shared 53, API 327 + 2 skipped, web 210) and tool tests, build, size 182.7 kB unchanged. One unit run in the full check loop failed once without a captured cause; three later runs passed.


**Implementation notes (2026-11-05, S02 = database part, split from S01 by D-256)**
- **Branch:** `slice/pp1.3-s02` from `slice/pp1.3-s01`. Actual LOC: 179 production lines (generated migration SQL, about 100 lines, excluded): below the 300–500 range because of the split.
- **Built:** migration `0003_p1_3_profiles` (generated, no hand-written SQL, so no MySQL note): the new `profiles` columns with `visibility` defaulting to `members`, `profile_tags`, `profile_languages` (BCP 47 code ≤ 35, optional proficiency), `skills` (unique normalized name) and `profile_skills`, `profile_links`, `experiences`, `educations`, `publications`, all cascading from `profiles`. Domain: `normalizeSkillName`, `isYearMonth` (1900-01 to 2100-12), `isOrderedRange`, `canViewProfile`. `BlockQuery` port with `noBlocks` until P1.5. Module `profiles` registered (no routes yet).
- **Policy detail:** a members-only profile needs an **active** signed-in viewer; the owner always sees their own, whatever its state.
- **Database roles (D-251):** the new tables get the app role's grants through the default privileges; the integration tests run as `app_user`.
- **Results (local):** format, lint, typecheck, architecture checks, unit and tool tests, build; integration 187 passed (new: schema 4); no drift on the test database (the development database is still at P1.1 until the founder migrates it).
---

### PP1.3-S03 and S04 — Profile and preferences API

> **Split (D-257, 2026-11-06):** built as **S03 (read)** — contracts, `GET /profiles/:id`, `GET /me/profile`, visibility and `noindex`, `POST /me/onboarding/complete`, `GET /skills` — and **S04 (write)** — `PATCH /me/profile` with consent, caps and events, `PATCH /me/settings`, `theme` and `onboardingCompleted` in `SessionUser`. A-2, A-3 and A-9 confirmed. Later headings are built two numbers on (this doc's S03 entries → S05 … S08 editing → S10).

**1. Identity**
- **Feature:** members read profiles and edit their own. `GET /profiles/:userId` returns a visibility-aware projection; `GET /me/profile` and `PATCH /me/profile` cover scalar fields, tags (replace per kind), languages with proficiency, skills (normalized upsert) and links, plus visibility changes recorded as consent; `POST /me/onboarding/complete` marks onboarding done; `GET /skills?q=` autocompletes; `PATCH /me/settings` saves language, calendar and theme, and `theme` joins `SessionUser`. Profile changes publish outbox events for cache invalidation (S06–S07) and search indexing (P1.9).
- **Value:** PRF-01, PRF-06, ACC-07 (data saved per step; completion), L10N-01 preferences, LEG-01 (visibility consent).

**2. Traceability**
- **SRS:** PRF-01, PRF-06, ACC-07, L10N-01, LEG-01, SEC-04 (server validation), C-1.
- **Plan tasks:** T4 (`getProfile`, `updateProfile`, skills upsert, `completeOnboarding`), T7 (routes, mapper, `X-Robots-Tag`). API rows `GET /profiles/:userId`, `GET /me/profile`, `PATCH /me/profile`, `POST /me/onboarding/complete`, `GET /skills`, `PATCH /me/settings`. Files `profile.service.ts`, `prisma-profile.repository.ts`, `profiles.routes.ts`, `me.routes.ts`, `profile.mapper.ts`, `packages/shared/src/schemas/profiles.ts`.
- **Inherited acceptance:** "[PRF-01] 2,001-char bio → 422; invalid vocab code → 422; tags replaced per kind"; "[PRF-06] visitor GET of a members-only profile → 404 + no fields; member → 200; `X-Robots-Tag` present"; "[ACC-07] onboarding completes with all steps skipped; all fields editable later"; "Unverified user cannot complete onboarding → 403".

**3. Scope**
- **Included:**
  - **Contracts** (`packages/shared/src/schemas/profiles.ts`): `ProfileDTO` (`userId`, `displayName`, `headline`, `bio`, `statusLine`, `countryCode`, `city`, `avatarUrl`, `visibility` (owner only), `tags` by kind, `languages[{ code, proficiency }]`, `skills[]`, `links[]`, `experiences[]`, `educations[]`, `publications[]`, `projects: []` (P1.7), `onboardingCompleted` (owner only)); `profilePatchSchema` (all optional; caps from `limits.profile`); `settingsPatchSchema` (`locale` ∈ enabled languages, `calendar`, `theme`); `skillsQuerySchema`.
  - **`ProfileService`:**
    - `getProfile(actor, userId)`: load profile + owner status + entries; `canViewProfile` (block stub); hidden → `NotFoundError('PROFILE_NOT_FOUND')` (no fields); response header `X-Robots-Tag: noindex` when the profile is not public (and always on `/me/profile`).
    - `getMe(actor)`.
    - `updateProfile(actor, patch)` in one transaction: scalars; tags per provided kind (delete + insert; codes validated with `isValidCode`; `interest` uses sector codes); languages (replace; BCP 47 codes validated; order = position); skills (normalize, upsert into `skills`, replace `profile_skills` with positions); links (replace; http/https only); visibility change → consent rows (A-2): insert `consents { kind: 'profile_visibility', documentVersion: '<public|members>', grantedAt: now }` and set `withdrawnAt` on the previous `profile_visibility` row; publish `ProfileUpdated { userId }` and, on visibility change, `ProfileVisibilityChanged { userId, visibility }`.
    - `completeOnboarding(actor)` (`requireVerified`): sets `onboardingCompletedAt` if null (idempotent).
    - Over-cap input (e.g. 31 skills) → 422 with a field error carrying the limit key (`details.fieldErrors.skills = ['limit:skills:30']`), so the web shows the translated message (your decision).
  - **Skills autocomplete** `GET /skills?q=` (auth): prefix on `name_normalized`, limit 10.
  - **Settings** `PATCH /me/settings` (auth + CSRF): updates `users.locale`, `calendar`, `theme`; `SessionUser` gains `theme` (`GET /auth/session` and sign-in responses, PP1.1-S03/S06 mapper change).
  - **Routes:** `profiles.routes.ts` (`GET /profiles/:userId` — `:userId` must be a UUID here; the web resolves handles later, A-3), `me.routes.ts` (`/me/profile`, `/me/onboarding/complete`, `/me/settings`), `skills.routes.ts`.
  - **Mapper** (`profile.mapper.ts`): owner projection vs others (no `visibility`/`onboardingCompleted` for others).
  - Error code `PROFILE_NOT_FOUND`; events in `DomainEventMap`.
- **Excluded:** entry writes (S05); avatar and meta (S06–S07); counts (connections in P1.5).
- **Behavior after:** profiles readable and editable through the API with all limits enforced.
- **Edge cases:** PATCH with an empty array for a tag kind clears it; omitted kinds stay unchanged; duplicate codes deduped; a suspended owner viewing their own profile → allowed (owner); a visitor requesting a public profile of a banned user → 404; theme `system` stored as `system`.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `packages/shared/src/schemas/profiles.ts` | New | Contracts | Plan API |
| `apps/api/src/modules/profiles/application/profile.service.ts` | New | Read, update, onboarding, settings | T4 |
| `apps/api/src/modules/profiles/application/events.ts` | New | `ProfileUpdated`, `ProfileVisibilityChanged` | Integration with S06–S07, P1.9 |
| `apps/api/src/modules/profiles/infrastructure/prisma-profile.repository.ts` | New | Profile aggregate reads/writes, skills upsert | T4 |
| `apps/api/src/modules/profiles/http/{profiles.routes.ts, me.routes.ts, skills.routes.ts, profile.mapper.ts}` | New | Routes and projections | T7 |
| `apps/api/src/modules/identity/application/session.service.ts` (+ shared `sessionUserSchema`) | Existing (PP1.1-S03) | `theme` in `SessionUser` | Your decision |
| `apps/api/src/modules/profiles/index.ts` | Existing (S01–S02) | Register | Wiring |
| `packages/shared/src/errors/codes.ts`, `locales/en/errors.json` | Existing | `PROFILE_NOT_FOUND`, limit message keys | Error contract |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `schemas/profiles.ts` | New | 75 |
| `profile.service.ts` | New | 140 |
| `events.ts` | New | 10 |
| `prisma-profile.repository.ts` | New | 110 |
| Routes (3) + mapper | New | 105 |
| `session.service.ts`, `sessionUserSchema` | Modified | 8 |
| `profiles/index.ts` | Modified | 12 |
| `codes.ts`, `errors.json` | Modified | 20 |
| **Total** | | **~480** |

**6. Implementation steps**
1. Write `profiles.read.test.ts` and `profiles.update.test.ts` (integration, cases in §7). They fail.
2. Add contracts and error codes.
3. Implement repository, service, mapper, routes; register.
4. Add `theme` to `SessionUser` (update PP1.1 tests).
5. Implement the events (consumed by S06–S07 and P1.9).

**7. Testing plan**
- **Integration (read):** [PRF-06] visitor GET members-only → 404 with no profile fields; member → 200 and `X-Robots-Tag: noindex`; visitor GET public → 200 without `noindex`; owner sees `visibility`; suspended owner's profile → 404 for others.
- **Integration (update):** [PRF-01] 2,001-char bio → 422; invalid vocab code → 422; tags replaced per kind; interest accepts a sector code and rejects a role code; languages with proficiency saved in order; invalid BCP 47 code → 422; skills normalized (`" Design  "` and `"design"` → one skill), Ethiopic skill kept; each cap: one over → 422 with the limit key (skills 31, languages 16, tag kind 16, links 11); visibility change → consent rows (history kept), events published.
- **Integration (onboarding):** [ACC-07] complete with nothing filled → `onboardingCompleted: true`; fields editable afterwards; unverified → 403 (cannot normally happen after P1.1 D-c; tested via a seeded unverified session).
- **Integration (settings):** locale outside enabled list → 422; theme saved and returned in `GET /auth/session`.
- **Skills:** prefix search returns ≤ 10.
- **`[SEC-01] authorization`:** `/me/*` visitor → 401; CSRF missing → 403; a second member cannot change another's profile (no endpoint takes another id); visitor/member/owner projections as above.
- **Regression risk:** mapper leaking owner-only fields; a snapshot of the non-owner projection keys.

**8. Acceptance criteria**
- Profiles are visible per PRF-06 (visitors 404 on members-only, with `noindex`), editable by owners with every limit enforced server-side, and visibility changes are recorded as consent.
- Onboarding completes even when every step is skipped (ACC-07).
- Preferences (language, calendar, theme) persist, and `theme` is in the session response.

**9. Dependencies and integration**
- **Prerequisites:** S01–S02; PP1.1-S03 (session), PP1.1-S04 (`ConsentRepository`); M0.2 outbox.
- **Contracts provided:** profile API and DTO; `ProfileUpdated`/`ProfileVisibilityChanged` events; `PATCH /me/settings`; `SessionUser.theme`; consent kind `profile_visibility`.
- **Downstream:** S06–S07 (cache invalidation), S08–S12; P1.5 (block check), P1.7 (projects in DTO), P1.9 (indexing), P1.12 (export/deletion).
- **Parallel:** with S05.
- **Unresolved:** A-2, A-3.

**10. Definition of done:** global DoD plus the acceptance criteria.

**Implementation notes, S03 = read part (2026-11-06, D-257)**
- **Branch:** `slice/pp1.3-s03` from `slice/pp1.3-s02`. Actual LOC: 287 production lines (just under the 300–500 range).
- **Built:** `packages/shared/src/schemas/profiles.ts` (`profileSchema`, `profileParamsSchema`, `skillsQuerySchema`); `ProfileRepository` (`load` with owner status and children in saved order, `markOnboardingComplete` once, `searchSkills`); `ProfileService` (`getProfile` through `canViewProfile` and the block stub, `getMe`, `completeOnboarding`, `searchSkills` with the normalized prefix, 10 results); `toProfileDto` (owner-only `visibility` and `onboardingCompleted`; avatar keys to public URLs); routes `GET /profiles/:userId`, `GET /me/profile`, `POST /me/onboarding/complete` (verified, CSRF), `GET /skills`; error `PROFILE_NOT_FOUND`.
- **Indexing:** `X-Robots-Tag: noindex` on every profile response except a public profile seen by someone else; always on `/me/profile`.
- **Deviation:** a non-UUID `:userId` answers 404 `PROFILE_NOT_FOUND` (like a hidden profile) instead of a 422 validation error, so handles can arrive later without changing the answer (D-257 A-3).
- **Copy:** `PROFILE_NOT_FOUND` "We couldn't find this profile." was approved by the founder on 2026-11-06 (D-192).
- **Results (local):** format, lint, typecheck, architecture and raw-SQL checks, unit and tool tests, build; integration 199 passed (new: read 12). An intermittent unit-test failure inside the full check loop (also seen in S01) didn't reproduce in seven runs; check runs now keep their output to catch it.

**Implementation notes, S04 = write part (2026-11-06, D-257)**
- **Branch:** `slice/pp1.3-s04` from `slice/pp1.3-s03`. Actual LOC: 290 production lines (just under the 300–500 range).
- **Built:** `profilePatchSchema` (all fields optional and strict; empty text clears; codes checked against the vocabularies; interests take sector codes; duplicates dropped; http(s) links only; over a cap → `limit:<name>:<max>`; other field codes `TOO_LONG`, `REQUIRED`, `VOCAB_INVALID`, `URL_INVALID`); `ProfileService.updateProfile` in one transaction (scalars; each tag kind given replaced; languages, skills and links replaced in order; skills normalized and upserted into the shared list, first spelling kept); a changed visibility closes the open `profile_visibility` consent and adds a new one (D-257 A-2); `PATCH /me/profile` (auth, CSRF; owner view, noindex). `PATCH /me/settings` in identity (`locale` limited to `enabledLocales` = en, calendar, theme; answers with the session user). `SessionUser` gains `theme` and `onboardingCompleted` (A-9).
- **Deviation:** no `ProfileUpdated` / `ProfileVisibilityChanged` events yet: nothing consumes them before the share-preview cache slice (and P1.9), and the outbox logs a warning for every event without a handler. They are added with their first consumer.
- **Interface languages:** `enabledLocales` in the shared package mirrors the web app's `LANGUAGES` (keep both in step when Amharic and Afaan Oromoo are switched on).
- **Tests changed:** the shared session schema test and the session integration test include the two new fields.
- **Results (local):** format, lint, typecheck, architecture checks, unit and tool tests, build; integration 215 passed (new: update 16). The local Docker services had stopped overnight and were restarted.

---

### PP1.3-S05 — Profile entries API

**1. Identity**
- **Feature:** owners add, edit, delete and reorder experience, education/training and research/publication entries through one generic service over three repositories, with caps (50, 50, 100) and ownership checks.
- **Value:** PRF-02.

**2. Traceability**
- **SRS:** PRF-02, SEC-04.
- **Plan tasks:** T5 (CRUD and reorder, generic). API rows `POST/PATCH/DELETE /me/{experiences,educations,publications}[/:id]`, `PUT /me/{…}/order`. Files `profile-entries.service.ts`, `prisma-profile-entries.repository.ts`.
- **Inherited acceptance:** "[PRF-02] create, edit, reorder and delete experiences; reorder with a foreign id → 422; second user cannot edit another's entry (404)."

**3. Scope**
- **Included:** contracts per type (create/patch schemas: experience `title`, `organization`, `countryCode?`, `startDate` `YYYY-MM`, `endDate?`, `isCurrent`, `description?`; `endDate` ≥ `startDate`; `isCurrent` ⇒ no `endDate`; education `kind`, `institution`, `qualification`, `field?`, dates optional; publication `kind`, `title`, `venue?`, `year?` (1900–current+1), `url?` http/https, `description?`); `ProfileEntriesService<T>` with `create` (appends at the end; cap check → 422 limit key), `update`, `delete` (re-compacts positions), `reorder(ids)` (must equal the owner's set exactly → else 422); routes generated by a small factory for the three types; owner-scoped queries (another user's id → 404); `ProfileUpdated` event after each change.
- **Excluded:** web editors (S12).
- **Behavior after:** entries manageable via API; `GET /profiles/:id` (S03–S04) returns them ordered by position.
- **Edge cases:** concurrent create at the cap → one succeeds (cap checked in the transaction with a count); reorder with a duplicated id → 422; deleting the last entry leaves an empty list.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `packages/shared/src/schemas/profiles.ts` | Existing (S03–S04) | Entry contracts | Plan API |
| `apps/api/src/modules/profiles/application/profile-entries.service.ts` | New | Generic CRUD + reorder | T5 |
| `apps/api/src/modules/profiles/infrastructure/prisma-profile-entries.repository.ts` | New | Three repositories via one generic adapter | T5 |
| `apps/api/src/modules/profiles/http/entries.routes.ts` | New | Route factory × 3 | Plan API |
| `apps/api/src/modules/profiles/index.ts` | Existing | Register | Wiring |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `schemas/profiles.ts` | Modified | 55 |
| `profile-entries.service.ts` | New | 75 |
| `prisma-profile-entries.repository.ts` | New | 70 |
| `entries.routes.ts` | New | 50 |
| `profiles/index.ts` | Modified | 10 |
| **Total** | | **~260** |

**6. Implementation steps:** write `profiles.entries.test.ts` (cases in §7) → contracts → generic repository → service → route factory → register.

**7. Testing plan**
- **Integration:** [PRF-02] create, edit, reorder, delete for each type; reorder with a foreign id → 422 (plan); second member editing another's entry → 404 (plan); caps: 51st experience, 51st education, 101st publication → 422 with the limit key; date rules (end before start → 422; current with end → 422); publication URL `javascript:` → 422.
- **`[SEC-01] authorization`:** visitor → 401; missing CSRF → 403; second member → 404.

**8. Acceptance criteria**
- Owners can add, edit, reorder and delete all three entry types within their caps; nobody else can (PRF-02).

**9. Dependencies and integration**
- **Prerequisites:** S01–S02 (tables, limits). S03–S04 for the `ProfileUpdated` event type (or define it here if S05 lands first).
- **Contracts provided:** entry endpoints and contracts.
- **Downstream:** S12.
- **Parallel:** with S03–S04.
- **Unresolved:** none.

**10. Definition of done:** global DoD plus the acceptance criteria.

**Implementation notes, built as S05 (2026-11-06, D-257 numbering)**
- **Branch:** `slice/pp1.3-s05` from `slice/pp1.3-s04`. Actual LOC: about 264 production lines (estimate ~260; below the 300–500 range, as the plan expected for this slice).
- **Built:** `experienceSchema`, `educationSchema`, `publicationSchema` and `ENTRY_TYPES` in the shared package (dates `YYYY-MM` 1900–2100, `END_BEFORE_START`, `CURRENT_WITH_END`, publication year up to next year, http(s) links); `ProfileEntriesService` (create at the end within the cap, update merged with the stored entry and checked as a whole, delete with positions re-compacted, reorder only with exactly the own ids); one Prisma adapter for the three tables; a route factory for `POST /me/<type>`, `PATCH`/`DELETE /me/<type>/:id`, `PUT /me/<type>/order`; error `ENTRY_NOT_FOUND`.
- **Concurrency:** every change locks the owner's profile row first (an update of the row, a row lock in PostgreSQL and InnoDB, no raw SQL), so three simultaneous creates at 49 entries give exactly one 201.
- **Deviation:** no `ProfileUpdated` event yet (as in S04: added with its first consumer).
- **Copy:** `ENTRY_NOT_FOUND` "We couldn't find this entry." was approved by the founder on 2026-11-06 (D-192).
- **Results (local):** format, lint, typecheck, architecture checks, unit and tool tests, build; integration 231 passed (new: entries 16).

---

### PP1.3-S06 and S07 — Profile photo pipeline and share previews

> **Split (D-258, 2026-11-06):** built as **S06 photo** (upload middleware with busboy, sharp pipeline, `POST`/`DELETE /me/avatar`, error codes) and **S07 share previews** (Cache port, meta endpoint, profile events and invalidation, edge Open Graph and `noindex`). sharp 0.35.5 and busboy 1.6.0 approved; no multer or file-type (sharp detects the format). A-5 and A-7 confirmed.

**1. Identity**
- **Feature:** what others see of a profile outside the app. (a) **Photo:** `POST /me/avatar` accepts JPEG, PNG or WebP ≤ 5 MB (checked by magic bytes on the server), applies EXIF orientation, center-crops to a square, strips all metadata, resizes to 512×512 and encodes WebP, lowering quality from 80 to 40 until ≤ 300 KB, stores only the processed file in the public bucket under a random key and deletes the old one after commit; `DELETE /me/avatar` removes it. (b) **Share previews:** `GET /profiles/:id/meta` returns name, headline and avatar URL for public profiles only (a single generic response otherwise), cached in Redis for 5 minutes and invalidated on profile, avatar or visibility change; the Vercel Edge Middleware injects HTML-escaped Open Graph/Twitter tags into `/u/:id` pages and adds `X-Robots-Tag: noindex` for non-public or unknown profiles, with a 1-second timeout and generic fallback.
- **Value:** PRF-07; PRF-06 ("hide from … search engines" at the HTML level); share previews for public profiles (your decision).

**2. Traceability**
- **SRS:** PRF-07, PRF-06, SEC-04 (upload type and size checks), PRIV-01 (no GPS/EXIF kept), SEC-05 (`upload` rate limit).
- **Plan tasks:** T6 (upload middleware, `SharpImageProcessor.compressAvatar`, storage, delete old after commit), T7 (`X-Robots-Tag`). Files `shared/http/upload.ts`, `avatar.service.ts`, `sharp-image.processor.ts`, `ImageProcessor` port. API rows `POST /me/avatar`, `DELETE /me/avatar`. Your decisions: crop/EXIF rules, meta endpoint and edge injection. M0.2 D-k: `Cache` port added when first needed.
- **Inherited acceptance:** "[PRF-07] 6 MB → 413; GIF → 415; a PNG renamed `.jpg` passes (magic bytes); a text file with an image extension → 415; the stored object is ≤ 300 KB and WebP; EXIF stripped."

**3. Scope**
- **Included:**
  - `shared/http/upload.ts`: `upload({ field: 'file', maxBytes, allowed: ['image/jpeg','image/png','image/webp'] })` — multer memory storage with `limits.fileSize = maxBytes` (→ 413 `FILE_TOO_LARGE`), then `file-type` sniffing of the buffer (→ 415 `UNSUPPORTED_TYPE` if not allowed; the client's MIME and extension are ignored). Reusable by P1.6 and later.
  - `ImageProcessor` port + `SharpImageProcessor.processAvatar(buffer)`: `sharp(buffer, { animated: false }).rotate()` (EXIF orientation) → `resize(512, 512, { fit: 'cover', position: 'centre' })` → `webp({ quality })` looping 80, 70, 60, 50, 40 until ≤ 300 KB (metadata is dropped by default; `withMetadata` never used); if still > 300 KB at 40 → 422 `IMAGE_TOO_COMPLEX` (A-5); decompression-bomb guard via `limitInputPixels` (e.g. 40 MP).
  - `AvatarService.set(actor, file)`: process → `Storage.put('public', 'avatars/<uuid>.webp', …)` → transaction updates `avatarKey` and publishes `ProfileUpdated` → after commit delete the old object (failures logged, not surfaced); `remove(actor)`.
  - Routes `POST /me/avatar` (auth + CSRF + `rateLimit('upload')` + `upload(...)`) → 200 `{ data: { avatarUrl } }`; `DELETE /me/avatar` → 204.
  - `Cache` port (`get`, `set(key, value, ttlSec)`, `del`) + `RedisCache` adapter in `shared/` (M0.2 D-k fulfilled here).
  - `GET /profiles/:id/meta` (public, no auth, lightweight): `{ data: { indexable: true, name, headline, avatarUrl } }` for a public, visible profile; `{ data: { indexable: false } }` for members-only, hidden, unknown or malformed IDs — identical body and status (200) in all non-public cases. Cached `profile-meta:<id>` for 300 s. Exempt from IP rate limits (called server-to-server by the middleware; A-6).
  - Outbox handler: `ProfileUpdated`, `ProfileVisibilityChanged` → `cache.del('profile-meta:<id>')`.
  - `apps/web/middleware.ts` (PM0.3-S07) extended: matcher adds `/u/:path*`; for a document request, fetch `${API_ORIGIN}/api/v1/profiles/<id>/meta` with a 1 s `AbortSignal.timeout`; fetch the deployment's `index.html`; replace a `<!--av:meta-->` marker in `<head>` with HTML-escaped `og:title`, `og:description`, `og:image`, `og:type=profile`, `og:url`, `twitter:card` (and `<title>`) when `indexable`; otherwise insert generic site tags and set `X-Robots-Tag: noindex`; on timeout or error, serve the unmodified `index.html` with generic tags (and `noindex`, fail closed for indexing).
  - `apps/web/index.html`: the `<!--av:meta-->` marker and generic default tags.
  - Error codes `FILE_TOO_LARGE`, `UNSUPPORTED_TYPE`, `IMAGE_TOO_COMPLEX` with messages.
- **Excluded:** the uploader and crop UI (S12); OG for project pages (P2.6 reuses the middleware pattern).
- **Behavior after:** avatars are processed and served from the public bucket; sharing a public profile link shows a preview; members-only and unknown profile pages are `noindex`.
- **Edge cases:** a PNG named `.jpg` passes; a text file named `.png` → 415; animated WebP → first frame; a 1×1 or very wide image → still 512×512; HEIC → 415; names with `<script>` or quotes are escaped in meta; switching to members-only → next page load (after invalidation) shows generic tags and `noindex`; the avatar URL in OG is WebP (A-7).

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/api/src/shared/http/upload.ts` | New | Upload middleware | T6; deferred from M0.2 (D-f) |
| `apps/api/src/modules/profiles/application/ports.ts` | Existing (S01–S02) | `ImageProcessor` | Plan file table |
| `apps/api/src/modules/profiles/infrastructure/sharp-image.processor.ts` | New | Avatar processing | T6 |
| `apps/api/src/modules/profiles/application/avatar.service.ts` | New | Set/remove avatar | T6 |
| `apps/api/src/modules/profiles/http/avatar.routes.ts`, `meta.routes.ts` | New | Avatar endpoints; meta endpoint | Plan API; your decision |
| `apps/api/src/modules/profiles/application/meta.service.ts`, `handlers.ts` | New | Meta projection + cache; invalidation | Your decision |
| `apps/api/src/shared/application/ports.ts`, `shared/infrastructure/cache.redis.ts` | Existing/new | `Cache` port and adapter | M0.2 D-k |
| `apps/web/middleware.ts`, `apps/web/index.html` | Existing (PM0.3-S07, S01) | OG injection, robots header | Your decision |
| `apps/api/package.json` | Existing | `multer`, `file-type`, `sharp` | Plan §1.2 |
| `packages/shared/src/errors/codes.ts`, `errors.json` | Existing | Three codes | Error contract |
| `apps/api/test/fixtures/images/*` | New (fixtures, 0 LOC) | JPEG with EXIF GPS + rotation, PNG-as-jpg, GIF, text-as-png, 6 MB file, animated WebP | Tests |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `shared/http/upload.ts` | New | 40 |
| `sharp-image.processor.ts` | New | 40 |
| `avatar.service.ts` | New | 45 |
| `avatar.routes.ts`, `meta.routes.ts` | New | 35 |
| `meta.service.ts`, `handlers.ts` | New | 45 |
| `Cache` port + `cache.redis.ts` | New | 30 |
| `middleware.ts`, `index.html` | Modified | 70 |
| `package.json`, `codes.ts`, `errors.json` | Modified | 15 |
| `profiles/index.ts` | Modified | 10 |
| **Total** | | **~330** |

**6. Implementation steps**
1. Create image fixtures; write `sharp-image.processor.test.ts` (orientation applied, square 512×512, WebP, ≤ 300 KB, no EXIF/GPS in output via `sharp(out).metadata()`).
2. Implement `upload.ts` with unit tests (size → 413; sniffed types → 415/pass).
3. Implement the processor, `AvatarService`, routes; integration `profiles.avatar.test.ts` (plan cases + old object deleted after commit; stored object read back from MinIO).
4. Add the `Cache` port and Redis adapter with an integration test.
5. Write `profiles.meta.test.ts` (public → data; members-only, unknown, malformed → identical generic body; cache hit; invalidation after visibility change); implement meta service, route and handler.
6. Write `middleware.test.ts` (public → escaped OG tags; generic + `noindex` for non-indexable; timeout → generic + `noindex`; `<script>` in a name escaped); implement the middleware change and the `index.html` marker.
7. Manual preview check: paste a public profile URL into a link-preview debugger (and WhatsApp) — preview shows name, headline, photo.

**7. Testing plan**
- **Unit:** processor outputs; upload middleware; HTML escaping; middleware branches.
- **Integration:** [PRF-07] 6 MB → 413; GIF → 415; PNG renamed `.jpg` passes; text file with image extension → 415; stored object ≤ 300 KB, WebP, 512×512, no EXIF (plan); old avatar object removed; `DELETE` clears `avatarKey`; upload rate limit 61st/hour → 429.
- **Integration (meta):** identical responses for non-public cases (byte comparison); cache TTL and invalidation on `ProfileVisibilityChanged`.
- **`[SEC-01] authorization`:** avatar endpoints require auth and CSRF; nobody can change another user's avatar (no id parameter); meta exposes only the three fields.
- **Regression risk:** sharp/libvips version changes affecting size; tests assert ≤ 300 KB, not exact sizes.

**8. Acceptance criteria**
- Uploaded photos are validated on the server and stored only as a 512×512 WebP ≤ 300 KB with no metadata (PRF-07, PRIV-01).
- Shared public profile links show name, headline and photo; members-only and unknown profiles are served with `noindex` and generic tags, and the meta endpoint reveals nothing about them.
- Visibility changes reach the share preview within one outbox cycle (cache invalidated).

**9. Dependencies and integration**
- **Prerequisites:** S01–S02, S03–S04 (events, profile repository). M0.2 (Storage, Redis, outbox, `upload` policy); PM0.3-S07 (middleware).
- **Contracts provided:** `upload()` middleware; `ImageProcessor`; `Cache` port; meta endpoint; the edge meta-injection pattern (P2.6 reuses it for projects).
- **Downstream:** S11 (avatar display, copy link), S12 (uploader); P1.6 (`upload()` for project media); P1.11 (status changes must publish an event that invalidates meta — noted in §8).
- **Parallel:** with S08.
- **Unresolved:** A-5, A-6, A-7.

**10. Definition of done:** global DoD plus the acceptance criteria.

**Implementation notes, S06 = photo (2026-11-06, D-258)**
- **Branch:** `slice/pp1.3-s06` from `slice/pp1.3-s05`. Actual LOC: 225 production lines (below the 300–500 range after the split).
- **Dependencies:** `sharp` 0.35.5 (already in the lockfile through the web app's PWA icon generator; now also a direct API dependency, libvips 8.18.7) and `busboy` 1.6.0 with `@types/busboy` 1.5.5; the lockfile gained exactly `busboy`, `streamsearch` 1.1.0 and `@types/busboy`.
- **Built:** `shared/http/upload.ts` (busboy, one file, 5 MB → 413 `FILE_TOO_LARGE`, type from the magic bytes → 415 `UNSUPPORTED_TYPE`, non-multipart → 415, no file → 422); `PayloadTooLargeError` (413) and `UnsupportedMediaTypeError` (415); `SharpImageProcessor` (EXIF rotation, centre crop, 512×512 WebP, quality 80 → 40, ≤ 300 KB else 422 `IMAGE_TOO_COMPLEX`, 40-megapixel guard, no metadata kept); `AvatarService` (new random key in the public bucket; old object deleted after commit; new object deleted if the database change fails; clean-up failures logged); `POST /me/avatar` (auth, CSRF, upload rate limit 60/h) and `DELETE /me/avatar`.
- **Tests:** images are generated with sharp in the tests (no binary fixtures): a rotated JPEG with a GPS tag, wide and 1×1 images, GIF, text, a 5 MB+ file. The 61st-upload 429 is covered by the rate-limit policy tests, not repeated here.
- **Flaky unit tests found (fixed, test-only):** two web tests waited on a lazily loaded chunk with short timeouts (the Toaster spinner test, 1 s; the LanguageSwitcher setup, 10 s) and failed now and then on a busy machine: the intermittent failures seen since P1.3-S01. They now allow 5 s and 30 s; three full runs in a row passed. **Also fixed:** the translation-key test now accepts plural keys (`key_one` and `key_other`); it had not been checking the two plural keys added in PP1.2-S04.
- **Copy:** `FILE_TOO_LARGE` and `IMAGE_TOO_COMPLEX` were approved by the founder on 2026-11-06 (D-192).
- **Results (local):** format, lint, typecheck, architecture checks, unit (API 357 + 2 skipped, web 210, shared 53) and tool tests, build; integration 237 passed (new: avatar 6; processor unit tests 5).


**Implementation notes, S07 = share previews (2026-11-06, D-258)**
- **Branch:** `slice/pp1.3-s07` from `slice/pp1.3-s06`. Actual LOC: 221 production lines (below the range after the split).
- **Built:** `Cache` port and `RedisCache` (keys `cache:`, JSON, fails open) on the container (M0.2 D-k); profile events `ProfileUpdated` (profile edit, photo set or removed) and `ProfileVisibilityChanged`, published in the changing transaction; `ProfileMetaService` (indexable only for a profile a visitor could open; the same `{ indexable: false }` for members-only, hidden, unknown and malformed ids; cached 300 s as `profile-meta:<id>`); outbox handlers that clear the cache entry; `GET /profiles/:id/meta` (public, always 200, itself `noindex`). No per-IP rate limit exists, so no exemption was needed (A-6).
- **Edge middleware:** the matcher adds `/u/:path*`; `profilePage` loads `index.html` and the meta (1 s timeout) together; for a public profile it replaces the block between `<!--av:meta:start-->` and `<!--av:meta:end-->` with escaped `<title>`, description, `og:type profile`, `og:title`, `og:description`, `og:url`, `og:image` (when there is a photo) and `twitter:card summary`; otherwise (and on timeout, error, a malformed id or no API origin) the page keeps the generic tags and gets `X-Robots-Tag: noindex`. The title follows the approved page-title pattern "Name — AyoungVest" (D-207); no new text. The markers survive the Vite build.
- **Tests:** integration (meta: public data; byte-identical generic answers; 300 s TTL; cleared through the outbox after a visibility change and after a photo removal), middleware unit tests (escaped tags incl. a `<script>` name, fallback description, generic + noindex for non-indexable, errors, network failure and the 1 s timeout; no API call for a malformed id).
- **Flaky test (test-only):** the router test's lazy legal page took 6 s once under load; it now waits up to 15 s (20 s per test).
- **Results (local):** format, lint, typecheck, architecture checks, unit (two clean full runs) and tool tests, build, size 182.74 kB; integration 241 passed (new: meta 4).
- **Manual check (later):** a link-preview debugger and WhatsApp need a deployed web app; to do when hosting is decided (D-156).
---

### PP1.3-S08 — Shared profile pickers

> **Built as S08 (D-258 numbering); D-260:** toggle chips for the tag lists, a native country select (Ethiopia first), common-language chips plus a full-list search with optional proficiency, and a skills type-ahead with chips.

**1. Identity**
- **Feature:** four reusable, accessible form inputs: `TagPicker` (multi-select from a vocabulary with labels, search and a cap message), `SkillAutocomplete` (free text with suggestions from `GET /skills`, chips, cap), `CountrySelect` (ISO list, Ethiopia first, names via `Intl.DisplayNames`) and `LanguagePicker` (curated common section above a searchable full list, optional proficiency per language, cap), plus a `useDisplayNames` hook.
- **Value:** consistent inputs for the wizard (S09–S10), profile editing (S12), and later projects (P1.6), search (P1.9) and opportunities (P1.10).

**2. Traceability**
- **SRS:** PRF-01, ACC-07, UI-05, UI-06 (long labels, Ethiopic), ACC-A-01 (keyboard, labels).
- **Plan tasks:** T8 (part); files `apps/web/src/shared/components/{TagPicker.tsx, SkillAutocomplete.tsx, CountrySelect.tsx}` ("Reused by projects, search, opportunities"); `LanguagePicker.tsx` added by your languages decision.
- **Inherited acceptance:** none explicit; defined below.

**3. Scope**
- **Included:** the four components built on shadcn `Command`/`Popover`/`Badge`; React Hook Form compatible (`value`/`onChange`); caps from `limits.profile` with translated messages ("You can add up to 30 skills"); `LanguagePicker` rows show the native/display name and an optional proficiency select; display names via `languageName`/`countryName` (S01–S02) in the current UI language; TSDoc and dev-gallery entries (PM0.3-S11 standard).
- **Excluded:** forms that use them (S09–S10, S12).
- **Behavior after:** components available in the gallery and usable in forms.
- **Edge cases:** at the cap the input disables adding and shows the message; keyboard: arrow keys, Enter to add, Backspace to remove the last chip; `en-XA` and Ethiopic names fit without overflow; offline autocomplete failure → still allows typing a new skill.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/shared/components/TagPicker.tsx` | New | Vocab multi-select | Plan file table |
| `apps/web/src/shared/components/SkillAutocomplete.tsx` | New | Skills input | Plan file table |
| `apps/web/src/shared/components/CountrySelect.tsx` | New | Country select | Plan file table |
| `apps/web/src/shared/components/LanguagePicker.tsx` | New | Languages + proficiency | Your decision |
| `apps/web/src/shared/hooks/useDisplayNames.ts` | New | Bound display-name helpers | Your decision |
| `apps/web/src/features/profile/api.ts` | New | `searchSkills` | Autocomplete |
| `apps/web/src/dev/sections/PickersSection.tsx` | New | Gallery entries | MNT-01 |
| `packages/shared/locales/en/profile.json` | New | Picker strings, limit messages | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `TagPicker.tsx` | New | 60 |
| `SkillAutocomplete.tsx` | New | 60 |
| `CountrySelect.tsx` | New | 35 |
| `LanguagePicker.tsx` | New | 70 |
| `useDisplayNames.ts` | New | 10 |
| `features/profile/api.ts` | New | 10 |
| `locales/en/profile.json` | New | 15 |
| Gallery section | New | 0 (dev-only, exempt per PM0.3 A-6; ~30 lines not counted as production) |
| **Total** | | **~260** |

**6. Implementation steps:** Testing Library tests per component (selection, cap message, keyboard flow, display names) → implement → gallery entries → axe via the gallery E2E.

**7. Testing plan**
- **Unit:** each component's add/remove, cap behavior and message, keyboard operation, display names for `am`, `sid`, `ET`.
- **E2E:** gallery page with pickers passes axe; `en-XA` no overflow.

**8. Acceptance criteria**
- The four pickers work by mouse, touch and keyboard, show translated cap messages, and render human-readable names for every code.

**9. Dependencies and integration**
- **Prerequisites:** S01–S02 (vocab, limits, display names), S03–S04 (`GET /skills`).
- **Contracts provided:** `TagPicker`, `SkillAutocomplete`, `CountrySelect`, `LanguagePicker`, `useDisplayNames`.
- **Downstream:** S09–S10, S12; P1.6, P1.9, P1.10.
- **Parallel:** with S06–S07.
- **Unresolved:** none.

**10. Definition of done:** global DoD plus the acceptance criteria.

**Implementation notes, built as S08 (2026-11-06, D-260)**
- **Branch:** `slice/pp1.3-s08` from `slice/pp1.3-s07`. Actual LOC: 448 production lines incl. 25 lines of strings and 54 lines of language-name overrides (dev gallery section not counted).
- **Built:** `TagPicker` with `ToggleChip` (labelled group, `aria-pressed`, the other chips disabled at the cap, limit announced in a status line), `CountrySelect` (native select, Ethiopia first, then by name in the interface language, "Not set"), `LanguagePicker` (common-language chips, "add another language" by name through the browser's suggestion list, an optional level per language, remove buttons, cap), `SkillAutocomplete` (type-ahead from `GET /skills` 250 ms after typing via a datalist; Enter adds, duplicates in any case ignored, Backspace in an empty field removes the last; chips with remove buttons; typing still works offline), `useDisplayNames`, `searchSkills`, namespace `profile`; a Profile pickers section in the dev gallery. No new packages.
- **Bug found and fixed:** Chrome ships trimmed language data and couldn't name 53 language codes (Afar showed as "aa"); checked every language and country code in Chrome 156 (all countries fine) and added the English names for those 53 codes from Node's full ICU to `LANGUAGE_NAME_OVERRIDES` (no names typed by hand); a unit test imitates a browser without names.
- **Test fixed (P1.2-S05 role spec):** the role-editor tests share one admin session, so whether the password dialog appeared depended on the tests' order; the helper now asks for the password only when the save answers 403. Three runs in a row passed.
- **Copy:** the `profile` strings were approved by the founder on 2026-11-06 (D-192).
- **Results (local):** format, lint, typecheck, architecture checks, unit (pickers 9; vocab 15) and build, size 182.78 kB; Playwright 116 passed, 19 skipped, 2 local-only PWA failures; the gallery's axe scan, keyboard and en-XA overflow checks pass on both viewports.

---

### PP1.3-S09 and S10 — Onboarding wizard

> **Split (D-261, 2026-11-07):** built as **S09** (shell, guard, steps 1–4) and **S10** (steps 5–8 with visibility consent, completion, settings link, full E2E). Finishing goes to Home until the profile page exists; the last step shows only "Finish" ("Post a project" from D-217 comes with P1.6). A-8 confirmed.

**1. Identity**
- **Feature:** an 8-step onboarding wizard at `/onboarding` — roles, location, languages, skills, interests, sectors, looking for / can help with, and profile visibility — with Skip, Back and Next on every step, a progress indicator, data saved per step (`PATCH /me/profile`), and completion (`POST /me/onboarding/complete`) at the end even if everything was skipped. Users without completed onboarding are redirected to it after each sign-in until done (your decision).
- **Value:** ACC-07; USE-01 (fast first profile); LEG-01 (visibility consent).

**2. Traceability**
- **SRS:** ACC-07, PRF-06 (visibility choice), LEG-01, USE-01, UI-05, ACC-A-01.
- **Plan tasks:** T8 (wizard), T9 (route guard; changed to "redirect until done"). Files `apps/web/src/features/onboarding/pages/OnboardingWizard.tsx`, `components/steps/*.tsx`, `locales/en/onboarding.json`.
- **Inherited acceptance:** E2E "skip all → profile; fill all → profile shows values".

**3. Scope**
- **Included:**
  - `OnboardingWizard.tsx` replacing P1.1's "Coming soon" at `/onboarding`; step state in the URL (`?step=3`) so refresh keeps the place; progress "Step 3 of 8"; Back/Skip/Next; Next saves the step's fields (optimistic, error shown inline, values kept); Skip moves on without saving; the last step's Next/Skip calls complete and navigates to the user's profile (`/u/<id>`).
  - Steps (`components/steps/`): `RolesStep` (TagPicker roles), `LocationStep` (CountrySelect + city), `LanguagesStep` (LanguagePicker), `SkillsStep` (SkillAutocomplete), `InterestsStep` (TagPicker sectors as interests), `SectorsStep` (TagPicker sectors), `GoalsStep` (lookingFor + canHelpWith), `VisibilityStep` (two radio options with one plain-language line each, "Members only" preselected; Continue records the choice — Skip keeps members-only without a consent row, A-2).
  - `RequireOnboarding` guard in the authed layout: if `session.user` exists and `onboardingCompleted` is false, redirect to `/onboarding` (once per session load, so users can still navigate after landing, A-8); `onboardingCompleted` comes from `SessionUser` (added here: one boolean, A-9).
  - Strings: `packages/shared/locales/en/onboarding.json`.
- **Excluded:** profile editing (S12).
- **Behavior after:** a newly verified user goes through or skips the wizard and lands on their profile; incomplete users return to it after sign-in.
- **Edge cases:** leaving mid-wizard and signing in again → resumes at step 1 with saved values prefilled; a user who completed onboarding visiting `/onboarding` → can re-run it (all values prefilled) from Settings link, without resetting completion.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/onboarding/pages/OnboardingWizard.tsx` | New | Wizard shell | Plan file table |
| `apps/web/src/features/onboarding/components/steps/*.tsx` (8) | New | Steps | ACC-07 + your decision |
| `apps/web/src/features/onboarding/hooks.ts` | New | Save step, complete | Wiring |
| `apps/web/src/app/guards/RequireOnboarding.tsx` | New | Redirect until done | Your decision |
| `apps/api/src/modules/identity/...` session mapper, `sessionUserSchema` | Existing | `onboardingCompleted` in `SessionUser` | Guard input |
| `apps/web/src/app/router.tsx` | Existing | Real `/onboarding`; guard in authed layout | Wiring |
| `apps/web/src/features/settings/sections.ts` | Existing (PP1.1-S13) | "Onboarding" link entry | T9 "reachable from settings" |
| `packages/shared/locales/en/onboarding.json` | New | Strings | Plan file table |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `OnboardingWizard.tsx` | New | 110 |
| Steps (8) | New | 200 |
| `hooks.ts` | New | 30 |
| `RequireOnboarding.tsx` | New | 25 |
| Session mapper + schema | Modified | 8 |
| `router.tsx`, `sections.ts` | Modified | 12 |
| `locales/en/onboarding.json` | New | 85 |
| **Total** | | **~470** |

**6. Implementation steps:** write `e2e/onboarding.spec.ts` (plan cases + redirect-until-done + visibility consent) and step unit tests → implement wizard, steps, hooks, guard → strings → E2E with axe and `en-XA`.

**7. Testing plan**
- **E2E (full stack):** [ACC-07] new verified user: skip all 8 steps → profile page, `onboardingCompleted` true (plan); fill all steps → profile shows every value (plan); leave at step 3, sign out, sign in → redirected to `/onboarding`; choose Public on the visibility step → profile public, consent row recorded (checked via API in the test); skip visibility → members-only.
- **Unit:** each step saves only its fields; Back keeps entered values; cap messages from pickers.
- **Accessibility:** step headings, progress announced (`aria-live`), axe passes.

**8. Acceptance criteria**
- Every onboarding step can be skipped, onboarding completes regardless, and all fields remain editable later (ACC-07).
- The visibility step defaults to Members only, and an explicit choice is recorded as consent.
- Incomplete users are redirected to onboarding after sign-in until they finish.

**9. Dependencies and integration**
- **Prerequisites:** S03–S04 (API), S08 (pickers); PP1.1-S11 (`/onboarding` route), PP1.1-S13 (settings registry).
- **Contracts provided:** `onboardingCompleted` in `SessionUser`; `RequireOnboarding`.
- **Downstream:** USE-01 testing (P1.14).
- **Parallel:** with S11.
- **Unresolved:** A-2, A-8, A-9.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**Later decisions (2026-10-26, D-216, D-217) to apply when this slice is built** (found when the P1.3 PR branch was prepared; applied per D-266):
- **Final step "What's next":** after the 8 steps, the wizard offers **"Post a project"** (opens a new draft project, P1.6) or **"Skip for now"** (opens the profile). If P1.6 isn't live yet, only "Skip for now" is shown (no dead buttons). This completes the "Start building" path from the landing page (D-217). *Amended by D-261: the last step shows only the finish button for now; "Post a project" comes with P1.6.*
- **Labels:** use the approved S48 labels (`docs/product/action-labels.md`): "Continue" (instead of "Next"), "Back", "Skip for now", "Finish setup", in sentence case. *Applied in the P1.3 PR (D-266), replacing "Next", "Skip" and "Finish" from S09/S10.* Step headings and help text follow `docs/product/voice-and-tone.md` and need approval as usual (D-192).

**Implementation notes (2026-11-07, S09 = wizard part 1, D-261)**

- **Branch:** `slice/pp1.3-s09` from `slice/pp1.3-s08`. Actual LOC: about 320 production lines (279 in new files including 29 lines of strings, about 40 in changed files).
- **Built:** `OnboardingWizard` at `/onboarding` (lazy route; the step in `?step=`, clamped to 1–4; "Step x of 4" in a polite live region; Back from step 2, Skip, Next; Next saves only that step's fields with `PATCH /me/profile` and keeps the values on an error; the last step shows "Finish", which calls `POST /me/onboarding/complete`, reloads the session and goes to Home); steps 1–4 in `features/onboarding/components/steps/steps.tsx` (roles, location, languages, skills, using the S08 pickers); `RequireOnboarding` inside `RequireAuth` (one redirect to `/onboarding` per app load until `onboardingCompleted`, A-8); profile hooks (`useMyProfile`, `useUpdateMyProfile`, `useCompleteOnboarding`); `@ayoungvest/shared/limits` subpath for the caps in the browser; `onboarding.json` strings.
- **Also changed:** `SpokenLanguage.proficiency` is now the proficiency code type (was any string); the step narrows stored values to known codes. The browser-test seed marks the existing e2e accounts as onboarded (they land where their specs expect) and adds `e2e-onboarding@example.com`, which hasn't onboarded.
- **Tests:** 7 unit tests (redirect to step 1, per-step save and Back, failed save keeps the values, skip through and Finish → Home, out-of-range step, one redirect per load, onboarded members never redirected); browser test: sign in → wizard, save roles, refresh keeps the place, skip the rest, Finish → Home, a reload stays on Home. Full run: all pass except the two local-only PWA "in-incognito" checks (D-254).
- **Docs:** this document renumbered to the 12 slices (D-262).
- **Copy:** `onboarding.json` approved by the founder on 2026-11-07 (D-192), as proposed.

**Implementation notes (2026-11-07, S10 = wizard part 2, D-261, D-263)**

- **Branch:** `slice/pp1.3-s10` from `slice/pp1.3-s09`. Actual LOC: about 180 production lines (about 150 of code and 28 of strings); below the 300–500 range after the split, as with S05–S07.
- **Built:** steps 5–8: interests (sector codes, Q-6), sectors, goals (looking for and can help with, saved together) and visibility (two radio options with one plain line each, Members only preselected); a shared `CodesInput` for the toggle-chip steps; "Set up your profile" in the settings hub, which re-runs the wizard with the saved values (completion stays).
- **Consent (D-263):** `PATCH /me/profile` takes `confirmVisibility: true` (only with `visibility`, else 422 `REQUIRED`). The visibility step's Finish sends it, so the choice is recorded as consent even when Members only is kept; Skip records nothing; `ProfileVisibilityChanged` only on a real change.
- **Tests:** API: an unchanged confirmed choice adds one consent row and no event; the flag without `visibility` → 422. Web: 10 wizard tests (adds goals, the preselected visibility, Public, and the consent flag). Browser (two new seeded accounts that haven't onboarded): fill every step and choose Public → Home, and `GET /me/profile` has every value; leave at step 3, sign out and in → back at step 1; skip all 8 → Home, Members only; the settings link reopens the wizard. Full runs: all pass except the two local-only PWA checks (D-254).
- **Seen once, not caused by this slice:** in two runs the sign-up and password-reset browser tests got no email or an older one. The worker logs show email jobs left from an earlier run being sent when the worker starts. A full rerun passed; watch for it in CI.
- **Copy:** steps 5–8 and the settings entry approved by the founder on 2026-11-07 (D-192), as proposed. **Counsel (D-265):** the two visibility explanations join the legal review of the data-hosting text (D-245); public sign-up stays off until counsel approves both.

---

### PP1.3-S11 and S12 — Profile page, share link and preferences

> **Split (D-264, 2026-11-07):** built as **S11** (profile page: `/u/:id`, `/profile` redirect, header, about, read-only entries, visitor sign-in prompt, `noindex`, Copy profile link, placeholders; onboarding Finish goes to the profile) and **S12** (Preferences and theme sync). Profile editing becomes **S13**. "Edit profile" stays hidden until S13 (no dead buttons).

**1. Identity**
- **Feature:** (a) **Profile page** at `/u/:param` (layout by session), with `/profile` redirecting to your own: header (photo, name, headline, status, location), About (bio, languages with proficiency, skills, interests, sectors, looking for, can help with, links), entries (experience, education/training, research/publications), a "Projects" placeholder (P1.7) and an "Activity" tab placeholder (P1.8); "Edit profile" and "Copy profile link" on your own profile; visitors opening a members-only or unknown profile see a sign-in prompt with no profile data; page `<title>`, client-side `noindex` for non-public profiles. The `:param` resolver treats UUIDs as IDs and is ready for handles later. (b) **Preferences** at `/settings/preferences`: language, calendar and theme saved on the server, with theme sync rules (your decision).
- **Value:** PRF-01/02 display; PRF-06 in the UI; L10N-01 ("where chosen" for the calendar); UI-04 theme preference.

**2. Traceability**
- **SRS:** PRF-01, PRF-02, PRF-03 (placeholder), PRF-05 (placeholder), PRF-06, L10N-01, UI-04.
- **Plan tasks:** T8 (profile view, placeholders, preferences page). Files `features/profile/pages/ProfilePage.tsx`, `components/{ProfileHeader, AboutSection, TagList, EntryList (read mode)}.tsx`, `features/settings/pages/PreferencesPage.tsx`.
- **Inherited acceptance:** E2E "members-only profile not visible when logged out".

**3. Scope**
- **Included:**
  - Router: `/u/:param` in `AdaptiveLayout`; `resolveProfileParam(param)` → UUID → `GET /profiles/:id`; non-UUID → NotFound for now (handle lookup added later; old ID links keep working, A-3); `/profile` → `/u/<me>` (signed in) or sign-in.
  - `ProfilePage`, `ProfileHeader`, `AboutSection`, `TagList`, `EntryList` (read mode, shared with S12's edit mode); dates via `useFormat` (`YYYY-MM` shown as month and year in the chosen calendar; A-10); language names via `useDisplayNames`.
  - Visitor + API 404 → `ProfileSignInPrompt` ("Sign in to see this profile") for every 404 (members-only and unknown look the same); member + 404 → NotFound page.
  - `PageMeta` with the person's name for visible profiles; `<meta name="robots" content="noindex">` when the profile is not public (the edge header from S06–S07 covers scrapers).
  - "Copy profile link" (Clipboard API with a fallback input, success toast) on your own profile; "Edit profile" button.
  - Placeholders: "Projects" section and "Activity" tab with an `EmptyState` "Coming soon".
  - `PreferencesPage` (`/settings/preferences`; settings section entry): language (`LanguageSwitcher`), calendar (Gregorian/Ethiopian), theme (light/dark/system); saves via `PATCH /me/settings` and updates the session cache; `useFormat` and i18n pick up changes immediately.
  - Theme sync (M0.3 `ThemeProvider` + `useSession`): on session load, if `session.user.theme` differs from local, apply it and write it to localStorage (server wins); `ThemeToggle` while signed in saves to the server optimistically and reverts with a toast on failure; on sign-out nothing is cleared (last theme kept locally).
  - Language sync: the session's `locale` already feeds the i18n detector (PP1.1-S10); Preferences changes update it.
- **Excluded:** editing (S12); projects and activity content (P1.7, P1.8); handles.
- **Behavior after:** profiles are viewable per visibility; users set preferences that follow them across devices.
- **Edge cases:** viewing your own members-only profile while signed out (another browser) → sign-in prompt; a deleted/suspended user's profile → same as unknown; theme save failure reverts; Preferences with `en` only enabled shows the disabled languages per M0.3 D-j.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/profile/pages/ProfilePage.tsx` | New | Profile view | Plan file table |
| `apps/web/src/features/profile/components/{ProfileHeader, AboutSection, TagList, EntryList, ProfileSignInPrompt, CopyProfileLink}.tsx` | New | View parts | Plan file table + your decisions |
| `apps/web/src/features/profile/resolve-param.ts` | New | ID now, handle later | Your decision |
| `apps/web/src/features/profile/api.ts`, `hooks.ts` | Existing (S08)/new | Profile queries | Wiring |
| `apps/web/src/features/settings/pages/PreferencesPage.tsx`, `sections.ts` | New/existing | Preferences | Plan file table |
| `apps/web/src/shared/theme/ThemeProvider.tsx`, `app/nav/ThemeToggle.tsx` | Existing (PM0.3) | Server sync rules | Your decision |
| `apps/web/src/app/router.tsx` | Existing | `/u/:param`, `/profile`, `/settings/preferences` | Wiring |
| `packages/shared/locales/en/profile.json`, `common.json` | Existing | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `ProfilePage.tsx` | New | 80 |
| View components (6) | New | 150 |
| `resolve-param.ts` | New | 12 |
| `api.ts`, `hooks.ts` | Modified/new | 25 |
| `PreferencesPage.tsx`, `sections.ts` | New/modified | 65 |
| `ThemeProvider.tsx`, `ThemeToggle.tsx` | Modified | 35 |
| `router.tsx` | Modified | 12 |
| Strings | Modified | 50 |
| **Total** | | **~430** |

**6. Implementation steps:** write `e2e/profile-view.spec.ts` and `e2e/preferences.spec.ts` (cases in §7) and component tests → implement view components, page, resolver, routes → Preferences page and theme sync → strings.

**7. Testing plan**
- **E2E (full stack):** members-only profile opened while signed out → sign-in prompt, no profile data in the DOM, robots `noindex` (plan); unknown id signed out → same prompt; public profile signed out → visible; own profile shows Edit and Copy link (clipboard contains `/u/<id>`); Projects and Activity placeholders visible; Preferences: switch calendar to Ethiopian → experience dates render in the Ethiopian calendar; set theme dark in browser A → sign in on browser B → dark applied with no flash on the next load; theme save failure (mocked 500) reverts.
- **Unit:** resolver (UUID vs other); sign-in prompt for visitor 404 vs NotFound for member 404.
- **Accessibility:** axe on profile and preferences pages.

**8. Acceptance criteria**
- Profiles display all PRF-01/02 data to permitted viewers; visitors never see members-only data (PRF-06).
- Owners can copy their profile link; placeholders show where projects and activity will appear.
- Language, calendar and theme preferences persist on the server and apply on every device, with the server value winning at sign-in.

**9. Dependencies and integration**
- **Prerequisites:** S03–S04 (profile API, settings, `theme` in session), S06–S07 (avatar URLs); S08 (`useDisplayNames`).
- **Contracts provided:** `/u/:param` route and resolver (handles later); `EntryList` read mode (S12 adds edit mode); theme sync behavior.
- **Downstream:** S12; P1.7 (projects section), P1.8 (activity tab), P2.6 (share).
- **Parallel:** with S09–S10.
- **Unresolved:** A-3, A-10.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**Implementation notes (2026-11-07, S11 = profile page, D-264)**

- **Branch:** `slice/pp1.3-s11` from `slice/pp1.3-s10`. Actual LOC: about 430 production lines (351 in new files, about 80 in changed files including 33 lines of strings).
- **Built:** `/u/:param` in the adaptive layout (`resolveProfileParam`: UUIDs only for now, A-3) and `/profile` → `/u/<me>`; `ProfilePage` with a Profile tab (header with photo or initials, name, headline, status line, location; About with bio, the five tag kinds, skills, languages with level, links with `rel="noopener noreferrer nofollow ugc"`; experience, education and training, research and publications in read mode; a Projects placeholder) and an Activity tab placeholder; empty parts are left out. Visitors get one sign-in prompt for members-only, unknown and non-ID profiles (no profile data); members get "Page not found". `<meta name="robots" content="noindex">` unless a visitor is viewing (only public profiles reach visitors). "Copy profile link" for the owner (clipboard, else a selected field with the link); "Edit profile" hidden until S13. Months as month and year in the chosen calendar (`formatMonth`, the Ethiopian month holding the 15th; A-10). Onboarding Finish now opens the profile.
- **Tests:** 10 unit tests (each viewer case, noindex, calendar, copy and its fallback, `/profile`, the resolver, `formatMonth`); browser: a public profile seen by a visitor, then members-only → sign-in prompt with no data and noindex, an unknown ID the same; the owner's `/profile`, placeholders, no Edit button, the copied link; the onboarding spec now checks the values on the profile page. A new seeded account `e2e-profile@example.com` is used only by the profile-view spec.
- **Copy:** profile page strings and `common:dates.ethiopianMonthYear` approved by the founder on 2026-11-07 (D-192), as proposed.

**Implementation notes (2026-11-07, S12 = preferences and theme sync, D-264)**

- **Branch:** `slice/pp1.3-s12` from `slice/pp1.3-s11`. Actual LOC: about 165 production lines (129 in new files, 36 in changed files including 5 lines of strings); below the 300–500 range after the split.
- **Built:** `PreferencesPage` at `/settings/preferences` (settings hub entry): the language switcher, calendar (Gregorian, Ethiopian) and theme (Light, Dark, System) as radio groups; each change saves at once with `PATCH /me/settings`, whose answer replaces the cached session user, so dates and theme update immediately. `useChooseTheme` (top-bar menu and Preferences): applies at once; signed in, also saves and puts the previous theme back with an error toast if the save fails; visitors keep it on the device only. `SessionTheme`: the server's theme wins when the session arrives or changes and is stored on the device (no flash next load); sign-out changes nothing. The language select also saves an enabled language for signed-in members.
- **Tests:** 6 unit tests (settings entry, calendar save, theme applied/stored/saved, failed save reverts, server theme wins, visitor theme not saved); the language switcher test now has a query client (test-only). Browser (new seeded account `e2e-preferences@example.com`, used only here): Ethiopian calendar → the profile shows "Megabit 2016 E.C. – Present"; Dark on one device → dark on a second device, and `html.dark` before React on its next load; a failed save (mocked 500) reverts. Full run: all pass except the two local-only PWA checks (D-254).
- **Copy:** "Preferences" and "Language, calendar and theme" approved by the founder on 2026-11-07 (D-192); the calendar field reads "Calendar" (changed from "Calendar for dates", D-265).

---

### PP1.3-S13 — Profile editing with entries and photo

> **Split (D-269, 2026-11-08):** about 1,100 lines with strings, so built as **S13** (`/profile/edit`: Basics, About, Visibility; the Edit profile button), **S14** (entry editors with add, edit, delete and reorder) and **S15** (photo upload, crop dialog, Use as is, Remove photo). **A-11:** real upload progress with XHR, giving the same errors as `apiFetch`. The sections below describe all three.

**1. Identity**
- **Feature:** `/profile/edit` lets owners maintain everything: basics (name, headline, bio with counter, status line, country, city), tags, languages, skills, links, and visibility (with the same plain-language explanations as onboarding); experience, education/training and publication editors with add, edit, delete and reorder (drag and drop with up/down buttons as the keyboard alternative); and an avatar uploader with a square crop/zoom dialog that works by keyboard and touch, a "Use as is" option, preview and upload progress, and photo removal.
- **Value:** PRF-01, PRF-02, PRF-06 (change visibility any time), PRF-07 (upload UX), ACC-07 ("edited later").

**2. Traceability**
- **SRS:** PRF-01, PRF-02, PRF-06, PRF-07, ACC-07, UI-05, ACC-A-01.
- **Plan tasks:** T8 (edit page, entry editors with keyboard reorder, avatar uploader with preview and progress, visibility select with explanation). Files `features/profile/pages/EditProfilePage.tsx`, `components/{EntryList (edit mode), EntryForm, AvatarUploader, VisibilitySelect}.tsx`.
- **Inherited acceptance:** plan tests "[PRF-02] create, edit, reorder, delete" (UI side); DoD "a user can go from verification to a complete profile".

**3. Scope**
- **Included:**
  - `EditProfilePage` (`/profile/edit`, `RequireAuth`): sections Basics, About (tags, languages, skills, links), Visibility, Photo, Experience, Education and training, Research and publications; each section saves independently (React Hook Form + shared Zod schemas; `applyServerErrors`; limit messages from server keys; values kept on error).
  - `VisibilitySelect`: Public / Members only with one plain-language line each (shared copy with the onboarding step); change saves immediately with confirmation toast.
  - `EntryForm` (one generic form configured per type) and `EntryList` edit mode: add, edit (dialog/sheet on mobile), delete (confirm), reorder by drag (pointer) and Up/Down buttons (keyboard, announced via `aria-live`); reorder sends `PUT …/order`.
  - `AvatarUploader` + `CropDialog`: file input (accept JPEG/PNG/WebP, client checks 5 MB as a hint only), square crop with zoom slider; keyboard: arrow keys move, +/− zoom; touch: drag and pinch; "Use as is" sends the original (server center-crops); the cropped image is produced with a canvas and uploaded as JPEG/WebP via `apiFetch` multipart with a progress indicator (XHR upload progress, A-11); errors 413/415/422 mapped to messages; "Remove photo".
  - Strings in `profile.json`.
- **Excluded:** handles; highlights (R2).
- **Behavior after:** everything collected in onboarding and all profile sections can be edited.
- **Edge cases:** cap reached (e.g. 50 experiences) → Add disabled with the message; a server-side limit error maps to the right field; very large images are downscaled on the canvas before upload to keep the request small; crop dialog closes with Escape and returns focus.

**4. File-level plan**

| Path | New/existing | Responsibility | Why it belongs |
|---|---|---|---|
| `apps/web/src/features/profile/pages/EditProfilePage.tsx` | New | Edit page | Plan file table |
| `apps/web/src/features/profile/components/{EntryForm, VisibilitySelect, AvatarUploader, CropDialog}.tsx` | New | Editors | Plan file table + your decisions |
| `apps/web/src/features/profile/components/EntryList.tsx` | Existing (S11) | Edit mode + reorder | PRF-02, ACC-A-01 |
| `apps/web/src/features/profile/api.ts`, `hooks.ts` | Existing | Mutations | Wiring |
| `apps/web/src/app/router.tsx` | Existing | `/profile/edit` | Wiring |
| `packages/shared/locales/en/profile.json` | Existing | Strings | C-7 |

**5. LOC budget (estimate)**

| File | Change type | Estimated production LOC |
|---|---|---|
| `EditProfilePage.tsx` | New | 130 |
| `EntryForm.tsx` | New | 80 |
| `EntryList.tsx` (edit mode, reorder) | Modified | 50 |
| `VisibilitySelect.tsx` | New | 25 |
| `AvatarUploader.tsx`, `CropDialog.tsx` | New | 110 |
| `api.ts`, `hooks.ts` | Modified | 35 |
| `router.tsx` | Modified | 4 |
| `profile.json` | Modified | 36 |
| **Total** | | **~470** |

**6. Implementation steps:** write `e2e/profile-edit.spec.ts` and component tests (reorder by keyboard, crop keyboard controls, limit messages) → implement the page, editors, uploader and crop dialog → strings → E2E with axe and `en-XA`.

**7. Testing plan**
- **E2E (full stack):** edit every basics field and see it on the profile; add three experiences, reorder with Up/Down (keyboard) and by drag, delete one; add an education and a publication; upload a large JPEG → crop → saved avatar shown (URL ends `.webp`); "Use as is" with a wide image → square avatar; GIF → error message; switch visibility to Public → signed-out view shows the profile; 31st skill → limit message.
- **Unit:** `EntryForm` validation per type; `CropDialog` keyboard and "Use as is"; `VisibilitySelect` copy.
- **Accessibility:** reorder buttons labelled with entry titles; crop dialog focus trap; axe passes.

**8. Acceptance criteria**
- Owners can edit every PRF-01 field, manage PRF-02 entries (incl. keyboard reordering), change visibility, and upload or remove a cropped photo (PRF-07) — all within the server-enforced limits.
- A user can go from verification to a complete profile (plan DoD) via S09–S10 + S12.

**9. Dependencies and integration**
- **Prerequisites:** S03–S04, S05, S06–S07, S08; S11 (`EntryList` read mode).
- **Contracts provided:** `EntryForm`/`EntryList` patterns, `AvatarUploader`/`CropDialog` (reusable for organization logos in P2.8).
- **Downstream:** P2.8 (logo upload), P1.14 (USE-01 test).
- **Parallel:** no; last slice.
- **Unresolved:** A-11.

**10. Definition of done:** global DoD plus the acceptance criteria. Actual LOC: _to record_.

**S13 notes (2026-11-08):**
- **Built:** `/profile/edit` (signed in) with three sections, each saving on its own: **Basics** (name, headline, bio with an "x of 2000 characters" counter, status line, country, city; React Hook Form with the shared `profilePatchSchema`, empty text saved as null, server field errors at the field), **About** (the onboarding pickers for roles, languages, skills, interests, sectors, goals, plus a links editor with up to 10 rows; checked with the shared schema before sending; link errors at the field, others above the button) and **Visibility** (the onboarding choice and explanations; saves at once, toast, the previous choice comes back on an error). Owners get **Edit profile** on their profile (D-269). Saving refreshes the profile page. Error codes `REQUIRED`, `TOO_LONG`, `URL_INVALID`, `VOCAB_INVALID` and `limit:<list>:<max>` are shown in words.
- **Tests:** `EditProfilePage.test.tsx` (9), the profile page owner test; `e2e/profile-edit.spec.ts` (full stack, new seeded account `editProfile`, a visitor sees the public profile afterwards); `profile-view.spec.ts` now expects the Edit link.
- **Approved (D-270):** the slice and its 22 strings, as written.

**S14 answers (D-271, 2026-11-08):** reorder with Up/Down buttons only (no drag and drop); dates are picked in the chosen calendar and stored as the Gregorian month holding the picked Ethiopian month’s 15th; Pagume is left out of the month list.

**S14 notes (2026-11-08):**
- **Built:** the edit page lists Experience, Education and training, Research and publications. Each has Add (disabled at the cap, with the limit message), and each entry has Edit, Delete (after a confirmation naming it), Move up and Move down (announced through a live region; the order is saved at once with `PUT …/order`). Add and Edit open one generic form in a dialog, configured per type (`entry-fields.ts`), checked with the shared `ENTRY_TYPES` schemas and then by the server, with errors at their field. `MonthInput` picks a month and year in the chosen calendar; `storedMonth`/`monthParts` convert (the Ethiopian month by its 15th; Pagume not offered). The shared dialog close button is now 44 px; on phones entry titles have their own row.
- **Tests:** `EntryEditor.test.tsx` (4), calendar round trip 1893–2092 in `format.test.ts`; `e2e/profile-edit.spec.ts` adds three experiences, moves one by keyboard, deletes one, adds an education and a publication, and checks the profile.
- **Approved (D-272):** the slice and its 46 strings; committed as one slice.
- **Actual LOC:** about 660 production lines (528 in the new files without comments or blank lines, 134 in changed files and strings), over 500; see D-272.

**S15 notes (2026-11-08):**
- **Built:** a Photo section at the top of the edit page: Choose photo / Change photo, Remove photo, and a type check (JPEG, PNG, WebP) before uploading. `CropDialog`: a 256 px square; move by dragging (mouse or one finger) or the arrow keys; zoom by the slider, two fingers or + and -; the photo always covers the square; Save photo draws the crop on a canvas (at most 1024 px, JPEG) and Use as is sends the original. `uploadFile` in the API client uses XMLHttpRequest for real progress (A-11) with the same errors as `apiFetch`; the client error handling was factored so both share it. `ProfilePhoto` is shared with the profile header.
- **Tests:** `PhotoSection.test.tsx` (4: wrong type, Use as is with progress, a server error, keyboard crop and Escape); `e2e/profile-edit.spec.ts` adds a photo test (GIF refused, crop and save, `.webp` shown, remove) that runs only with `E2E_STORAGE=1` (D-273); it passed locally against RustFS.
- **Approved (D-273):** the slice and its 15 strings.
- **Actual LOC:** about 380 production lines (275 in the new files without comments or blank lines, 107 in changed files and strings).
- **Actual LOC:** about 467 production lines (412 in the new files without comments or blank lines, 55 in changed files and strings).

---

## 5. Slice dependency graph

```
P1.1 + M0.x baseline
   └──▶ S01 (vocab, limits) ──▶ S02 (tables, policy, module)
           ├──▶ S03 (read API) ──▶ S04 (write API + settings) ──┬──▶ S06 (photo) ──▶ S07 (share previews)
           │                                                   └──▶ S08 (pickers)
           └──▶ S05 (entries API)
   S04 + S08 ──▶ S09 (wizard part 1) ──▶ S10 (wizard part 2)
   S04 + S07 ──▶ S11 (profile page + preferences)
   S04 + S05 + S06 + S08 + S11 ──▶ S12 (profile editing)
```

- S01–S02: P1.1, M0.2
- S03–S04: S01–S02 (PP1.1-S03, S04)
- S05: S01–S02 (S03–S04 for the event type)
- S06–S07: S01–S02, S03–S04 (M0.2 S09, PM0.3-S07)
- S08: S01–S02, S03–S04
- S09–S10: S03–S04, S08 (PP1.1-S11, S13)
- S11: S03–S04, S06–S07, S08
- S12: S03–S04, S05, S06–S07, S08, S11

No cycles. **Recommended order:** S01–S02 → S03–S04 → S05 → S06–S07 → S08 → S09–S10 → S11 → S12.

---

## 6. Parallelizable slices and required execution order

| Window | Slices in parallel | Condition |
|---|---|---|
| After S01–S02 | S03–S04, S05 | — |
| After S03–S04 | S06–S07, S08 | — |
| After S06–S07 + S08 | S09–S10, S11 | S09–S10 needs only S08 + S03–S04 |
| After S05 + S11 | S12 | — |

**Critical path:** S01–S02 → S03–S04 → S06–S07 → S11 → S12.

---

## 7. Requirement-to-slice traceability matrix

**SRS IDs:**

| Requirement | Part | Slice(s) |
|---|---|---|
| ACC-07 | Wizard asks for roles, location, languages, skills, interests, sectors, looking for / can help with | S09–S10 (UI), S03–S04 (save), S01–S02 (vocab) |
| ACC-07 | Every field skippable | S09–S10 |
| ACC-07 | Edited later | S12 |
| PRF-01 | Photo | S06–S07 (pipeline), S12 (uploader), S11 (display) |
| PRF-01 | Name, headline, bio ≤ 2,000, status line, location, links | S01–S02 (schema, limits), S03–S04 (API), S11, S12 |
| PRF-01 | Languages, skills, interests, can help with, looking for | S01–S02, S03–S04, S08, S09–S10, S12 |
| PRF-02 | Add, edit, reorder, delete three entry types | S05 (API), S12 (UI), S11 (display) |
| PRF-03 | Projects on profile | S11 placeholder; P1.7 |
| PRF-05 | Activity tab | S11 placeholder; P1.8 |
| PRF-06 | Members-only hidden from visitors | S01–S02 (policy), S03–S04 (404, no fields), S11 (sign-in prompt) |
| PRF-06 | Hidden from search engines | S03–S04 (`X-Robots-Tag` on API), S06–S07 (edge `X-Robots-Tag` on HTML, OG only for public), S11 (meta robots); sitemap P1.14; public search P1.9 |
| PRF-07 | JPEG/PNG/WebP ≤ 5 MB | S06–S07 (server validation), S12 (client hint) |
| PRF-07 | Compressed copy ≤ 300 KB | S06–S07 |
| L10N-01 | Language switch, Ethiopian calendar where chosen | S11 (Preferences), S03–S04 (settings API) |
| LEG-01 | Visibility choice recorded as consent | S03–S04, S09–S10 |
| PRIV-01 | No EXIF/GPS kept | S06–S07 |
| SEC-04 / SEC-05 | Upload checks; upload rate limit | S06–S07 |
| UI-05 / ACC-A-01 | Forms, keyboard reorder, keyboard/touch crop | S08, S09–S10, S12 |
| USE-01 | Fast first profile | S09–S10 (short skippable wizard); test in P1.14 |

**Plan tasks:**

| Plan task | Slice(s) |
|---|---|
| T1: vocab + labels + test | S01–S02 (languages/countries via `Intl.DisplayNames`, your decision) |
| T2: migration | S01–S02 (`profile_languages` added; `language` tag kind removed) |
| T3: limits, policy | S01–S02 |
| T4: `ProfileService` | S03–S04 |
| T5: entries service | S05 |
| T6: avatar pipeline | S06–S07 |
| T7: routes, mapper, `X-Robots-Tag` | S03–S04 (profiles, me), S05 (entries), S06–S07 (avatar, meta) |
| T8: web wizard, profile view/edit, entries, avatar, visibility, preferences | S08, S09–S10, S11, S12 |
| T9: onboarding redirect | S09–S10 (redirect until done, your decision) |

**Plan tests and DoD:**

| Plan item | Verified in |
|---|---|
| Unit: policy matrix, skill normalization incl. Ethiopic, limits | S01–S02 |
| [PRF-01] bio 2,001 → 422; invalid code → 422; tags replaced per kind | S03–S04 |
| [PRF-02] CRUD, foreign id reorder → 422, second user → 404 | S05 (API), S12 (UI) |
| [PRF-06] visitor 404 no fields; member 200; `X-Robots-Tag` | S03–S04, S06–S07 |
| [PRF-07] 413, 415, magic bytes, ≤ 300 KB WebP, EXIF stripped | S06–S07 |
| [ACC-07] complete with all skipped; editable later | S03–S04, S09–S10, S12 |
| Unverified cannot complete onboarding → 403 | S03–S04 |
| E2E skip all / fill all / members-only logged out | S09–S10, S11 |
| DoD: verification → complete profile | S09–S10 + S12 |
| DoD: avatar constraints proven | S06–S07 |
| DoD: visibility enforced for visitors | S03–S04, S06–S07, S11 |

---

## 8. Shared contracts and integration boundaries

| Contract | Defined in | Consumed by |
|---|---|---|
| Vocabularies, `isValidCode`, `languageName`/`countryName`, `COMMON_LANGUAGES` | S01–S02 | Web pickers; P1.6, P1.9, P1.10, P2.9, P3.11 |
| `limits.profile` caps (shared by API and web) | S01–S02 | S02–S12 |
| Profile tables, `profile_languages`, `canViewProfile`, `BlockQuery` port (stub) | S01–S02 | P1.5 implements `BlockQuery`; P1.9, P1.12 |
| Profile API, `ProfileDTO`, owner vs public projection | S03–S04 | Web; P1.7 adds `projects`; P1.5 adds counts |
| `ProfileUpdated`, `ProfileVisibilityChanged` events | S03–S04 | S06–S07 (cache invalidation), P1.9 (search indexing) |
| Consent kind `profile_visibility` (history via `withdrawnAt`) | S03–S04 | P1.12 (export, consent records) |
| `SessionUser.theme`, `SessionUser.onboardingCompleted` | S03–S04, S09–S10 | Web session; P1.14 |
| `PATCH /me/settings` | S03–S04 | S11 |
| Entry endpoints | S05 | S12 |
| `upload()` middleware, `ImageProcessor` | S06–S07 | P1.6 project media, P2.4 attachments, P2.8 logos |
| `Cache` port + Redis adapter | S06–S07 | Later phases (M0.2 D-k fulfilled) |
| `GET /profiles/:id/meta` + edge meta injection pattern | S06–S07 | P2.6 (projects); P1.11 must publish a status-change event that invalidates `profile-meta:<id>` |
| Pickers (`TagPicker`, `SkillAutocomplete`, `CountrySelect`, `LanguagePicker`) | S08 | S09–S10, S12; P1.6, P1.9, P1.10 |
| `RequireOnboarding` guard | S09–S10 | Authed layout |
| `/u/:param` resolver (IDs now, handles later) | S11 | P2.6 sharing; future handles phase |
| Theme sync rules | S11 | — |
| `EntryForm`/`EntryList`, `AvatarUploader`/`CropDialog` | S11, S12 | P2.8 logos |

**Boundary with P1.5:** implements `BlockQuery.isBlockedEither(a, b)` and injects it in the composition root; `canViewProfile` then returns 404 for blocked pairs.
**Boundary with P1.11:** suspending/banning changes `users.status`, which hides profiles via the policy; P1.11 must publish an event (e.g. `UserStatusChanged`) so S06–S07's handler invalidates the meta cache.
**Boundary with P1.12:** account deletion sets `profiles.deleted_at` (hidden at once, PRF-08), deletes the avatar object, and removes profile rows within 30 days; the consent history is retained per legal rules.

---

## 9. LOC budget summary and exceptions

| Slice | Estimate | In 300–500 range? | Note |
|---|---|---|---|
| S01–S02 | ~460 | Split (D-256) | Actual 251 + 179 |
| S03–S04 | ~480 | Split (D-257) | Actual 287 + 290 |
| S05 | ~260 | Below | Entries API is one generic feature; merging with S03–S04 exceeds 500 (~740), with S06–S07 mixes unrelated features. Actual ~264 |
| S06–S07 | ~330 | Split (D-258) | Actual 225 + 221 |
| S08 | ~260 | Yes (actual 448) | Shared foundation reused by S09–S10, S12 and three later phases |
| S09–S10 | ~470 | Split (D-261) | Actual: to record |
| S11 | ~430 | Yes | Profile page and preferences merged per the sizing rule |
| S12 | ~470 | Yes | |
| **Total** | **~3,160** | Twelve slices | No slice exceeds 500 |

---

## 10. Risks, unresolved questions and assumptions

**Decisions you made for this document (2026-10-17):**
- D-a: target phase P1.3; same conventions; 300–500 LOC sizing.
- D-b: visibility chosen in onboarding (preselected Members only, non-blocking, recorded as consent, changeable later; other creation paths default to Members only; project visibility separate).
- D-c: interests use the sector codes.
- D-d: languages as BCP 47 codes, curated common section plus searchable full list, `Intl.DisplayNames` names with override map, optional proficiency, separate from the UI language.
- D-e: onboarding redirect until done.
- D-f: avatar: client crop (keyboard/touch, "Use as is"), server orientation + center-crop + EXIF strip + 512×512 WebP ≤ 300 KB, server validation, only the processed file stored.
- D-g: `/u/:userId` with `/profile` redirect; handle-ready resolver; visitor sign-in prompt for members-only; OG only for public; copy-link button; handles logged as an open question.
- D-h: theme synced from the server with the stated rules.
- D-i: count caps (publications ≤ 100) enforced server-side with translated messages and one-over tests.
- D-j: OG and robots via Edge Middleware with the stated safeguards (generic response for non-public, escaping, 1 s timeout, 5-minute cache with invalidation, `noindex` for non-public/unknown, reusable for projects).

**Assumptions (please confirm or correct):**
- **A-1:** the curated common-languages list and the 639-3 additions (e.g. `gru` for Gurage, `hdy` Hadiyya, `gmo` Gamo, `sid` Sidama, `wal` Wolaytta) are finalized with PM0.4-S12; BCP 47 language subtags are stored in lowercase.
- **A-2:** the visibility consent is recorded only when the user actively continues on the visibility step or changes visibility later (skipping the step records nothing and keeps the Members-only default); each change adds a `consents` row (`kind: profile_visibility`, `documentVersion: public|members`) and closes the previous one with `withdrawnAt`.
- **A-3:** the API's `GET /profiles/:id` accepts only UUIDs; the web resolver sends UUIDs and shows NotFound for anything else until handles exist.
- **A-4:** the plan's `language` value in `ProfileTagKind` is replaced by the `profile_languages` table (needed for proficiency).
- **A-5:** if an image cannot reach ≤ 300 KB at quality 40 (extremely unlikely at 512×512), the upload fails with 422 `IMAGE_TOO_COMPLEX` rather than storing a larger file.
- **A-6:** `GET /profiles/:id/meta` is exempt from per-IP rate limiting because the Edge Middleware calls it server-to-server from shared Vercel IPs; it is cheap (cached) and returns only public data.
- **A-7:** the OG image uses the 512×512 WebP avatar; if a platform does not show WebP previews, a JPEG variant can be added later (R-2).
- **A-8:** `RequireOnboarding` redirects once per session load, so a user who lands on `/onboarding` can still navigate elsewhere in that session; the redirect repeats at the next sign-in until completion.
- **A-9:** `SessionUser` gains `onboardingCompleted` (boolean) for the guard, in addition to `theme`.
- **A-10:** experience and education dates are stored as `YYYY-MM` (Gregorian) and displayed as month + year in the user's chosen calendar.
- **A-11:** upload progress uses an XHR-based request for the multipart avatar upload (fetch has no upload progress), wrapped to keep `apiFetch`'s error mapping.

**Risks:**
- **R-1:** the Edge Middleware HTML rewrite adds latency to `/u/:id` page loads (one API call, ≤ 1 s, usually a cache hit). Mitigation: Redis cache, timeout, generic fallback.
- **R-2:** some link-preview scrapers handle WebP poorly. Mitigation: A-7 fallback option.
- **R-3:** `Intl.DisplayNames` coverage differs between browsers (older Android WebViews). Mitigation: English fallback and the override map; tests run against Node's ICU.
- **R-4:** sharp native binaries on Render and CI (as with argon2). Mitigation: pinned prebuilt version.
- **R-5:** profile pages for public users become indexable and shareable; users must understand that (copy in onboarding and the visibility select, matching the consent text).

**Gaps:**
- **G-1:** usernames/handles (`/u/:handle`) — **open question for a later phase** (your request): field, uniqueness, change policy, reserved words; the resolver is ready.
- **G-2:** projects on profile (P1.7) and activity (P1.8) are placeholders.
- **G-3:** connection/follow counts and the block check (P1.5).
- **G-4:** sitemap and public-search exclusion of members-only profiles (P1.14, P1.9).

**Unresolved questions:** none block S01–S12. A-1 to A-11 are open for your confirmation.

**Answers (D-256, 2026-11-05):** vocabularies from `docs/decisions/vocabularies-r1.md` (D-220). A-1: common languages `am, om, ti, so, aa, sid, wal, en, ar, fr, sw`; full list ISO 639-1 + `sid`, `wal`; Gurage, Hadiyya and Gamo codes later, once confirmed. A-4 and A-10 confirmed. **Split:** S01 = shared vocabularies, labels, names and limits; S02 = migration, policy and module; the slices below keep their headings but are built one number later (S02 → S03 … S08 → S09). A-2, A-3, A-5 to A-9 and A-11 are asked when their slices start.

---

## 11. Final completeness audit

| Check | Result |
|---|---|
| Every Phase P1.3 requirement mapped | Yes: ACC-07, PRF-01, PRF-02, PRF-06, PRF-07, L10N-01 (R1), FD-5c, plus LEG-01 consent and placeholders for PRF-03/PRF-05 (§7) |
| Every plan task T1–T9 mapped | Yes (§7), with your changes (languages table, visibility step, redirect until done) |
| Every plan test and DoD item verified | Yes (§7) |
| Your decisions D-b to D-j reflected | Yes: S01–S02 (languages, caps), S03–S04 (consent, theme), S06–S07 (avatar rules, meta + edge), S09–S10 (visibility step, redirect), S11 (URLs, copy link, sign-in prompt, theme sync), S12 (crop dialog) |
| Each slice implements one cohesive feature | Yes (merges noted in §9) |
| Slices sized 300–500 LOC or justified | Yes (§9) |
| Clear scope boundaries | Yes |
| LOC excludes tests, fixtures, generated SQL, docs | Yes (§2) |
| File paths new or created by earlier slices | Yes |
| Valid dependency order, no cycles | Yes (§5) |
| No reliance on unimplemented functionality | Yes; `BlockQuery` stub until P1.5 is explicit |
| Observable acceptance criteria | Yes |
| No scope leakage | Yes; connections, projects, activity, highlights, badges, handles, deletion excluded |
