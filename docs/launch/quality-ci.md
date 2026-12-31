# Evidence: quality CI (P1.14-S06)

Decision: D-597. Requirements: PORT-01, L10N-01 (R1), UI-06, SRS 2.3 (browsers), PRIV-01.

## MySQL portability (PORT-01)

PostgreSQL now (production too, D-678), MySQL possible later. Y2 and Y3 built and tested a full
MySQL form; Y11 (D-684) removed it, since Yegara runs PostgreSQL and its MariaDB can't run that
form anyway (Sabona chose, 2026-12-23). What keeps a later move possible:

- **Raw SQL** only in `infrastructure/*.pg.ts`; each has a `*.mysql.md` note on its MySQL form,
  which points to the removed code in git (`git show 72e35f3:<path>.mysql.ts`)
  (`tools/ci/check-raw-sql.mjs`, run with `npm run depcruise`, since PM0.1).
- **Database access behind ports** (depcruise, R1 to R4); the business logic uses no
  PostgreSQL-only feature.
- **The schema notes:** `prisma-deletion.mysql.md` (`purgedModules String[]` → a JSON column) and
  `migrations/0002_p1_2_audit/migration.mysql.md` (the audit triggers). The CI schema check
  (`check-mysql-schema.mjs`) went with the MySQL schema; the last MySQL schema is at `72e35f3`.

## en-XA on every page (L10N-01, UI-06)

`apps/web/e2e/l10n.spec.ts` (desktop, in the normal browser-test job) opens 45 pages in the en-XA
pseudo-locale (11 visitor, 19 member, 15 admin). Each page fails on:

- **horizontal overflow** (the page wider than the window with the longer pseudo text);
- **untranslated text:** a visible heading, button, label or legend with Latin letters but no
  pseudo-locale marker.

Not counted as interface text: the brand, the interface-language names, seeded content (`E2E …`),
and language and country names. Those come from the browser's `Intl.DisplayNames` in the interface
language (D-256), which has no en-XA data. Pages that need an ID (a profile, a project, a listing)
are covered by their own specs.

**Ethiopian calendar:** a seeded account set to the Ethiopian calendar (`e2e-l10n`) sees the seeded
listings' deadline (31 January next year) as "Tir 23, … E.C." on the Hub and on the listing page.
The profile's experience months were already checked (`preferences.spec.ts`). Project pages show no
absolute dates for fresh data (only "2 days ago" and the like).

Checked on 2026-12-03 with planted changes, not committed. A 3,000 px element after `main` failed
19 member pages ("1976px wider than the window"). A hard-coded "Calendar system" legend failed
`/settings/preferences` ("untranslated legend").

## Firefox and WebKit (SRS 2.3)

`.github/workflows/browsers.yml`, weekly (Mondays 08:00 UTC) and by hand, runs the critical specs
on desktop Firefox and WebKit, full stack as in CI's browser job. The specs are sign-up, sign-in,
onboarding (UC-01), projects and publishing (UC-04), opportunity save and the feed: 47 tests. The
two Playwright projects exist only with `OTHER_BROWSERS=1`, so pull requests stay on Chromium. A
failure opens or comments on one issue labelled `browsers`.

The test site runs on `https://localhost:4173` there, with a throwaway self-signed certificate the
job makes (D-698): WebKit keeps no `Secure` cookie on `http://localhost`, and the session cookie is
always `Secure`. `E2E_APP_ORIGIN` sets the origin for Playwright and the API, and `E2E_TLS_KEY` and
`E2E_TLS_CERT` give `vite preview` the certificate; everywhere else the tests stay on http. Firefox
runs with `HOME=/root`: in the container, GitHub's `HOME` belongs to another user, and Firefox won't
start then. To run it locally, make a certificate with
`openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=localhost -addext subjectAltName=DNS:localhost -keyout /tmp/e2e-key.pem -out /tmp/e2e-cert.pem`,
then in `apps/web`:
`OTHER_BROWSERS=1 E2E_APP_ORIGIN=https://localhost:4173 E2E_TLS_KEY=/tmp/e2e-key.pem E2E_TLS_CERT=/tmp/e2e-cert.pem npx playwright test --project=firefox`, then the same with
`--project=webkit`. Run them one after the other, as the job does: each run reseeds the database, and
the specs use up accounts (a locked one, two that finish onboarding).
Playwright's Firefox and WebKit need Ubuntu or Debian, or its image.

## Data inventory (PRIV-01)

`tools/ci/data-inventory.mjs` writes `docs/privacy/data-inventory.md` from the schema: every model
and column (73 tables, 586 columns; relation fields aren't columns), its type, its `///` comment and
a first guess at personal data by the field's name (88 columns "likely"). S07 confirms each guess
and writes the purposes in the Purpose column. Regenerating keeps them. CI's build job runs it with
`--check` and fails when the file is out of date, so a new field can't be missed.
