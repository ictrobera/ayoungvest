# Evidence: quality CI (P1.14-S06)

Decision: D-597. Requirements: PORT-01, L10N-01 (R1), UI-06, SRS 2.3 (browsers), PRIV-01.

## MySQL portability (PORT-01)

PostgreSQL now, MySQL possible later. Two checks keep that true:

- **Raw SQL** only in `infrastructure/*.pg.ts` and `*.mysql.ts`; each `*.pg.ts` has its `*.mysql.ts`
  form (or a `*.mysql.md` note) (`tools/ci/check-raw-sql.mjs`, run with `npm run depcruise`, since
  PM0.1; MySQL forms since Y3).
- **The schema** (`tools/ci/check-mysql-schema.mjs`, CI build job, every PR, a few seconds, no
  database). It copies `schema.prisma` with `provider = "mysql"`, runs `prisma validate`, and fails
  on any error that `apps/api/prisma/mysql-allow.json` doesn't list. Each listed item names its
  model and line, gives a reason, and points to the `*.mysql.ts` or `*.mysql.md` file with the MySQL
  alternative. An item that no longer fails must be removed, so the list stays exact.

Allowed on 2026-12-03 (5):

| Model | What | MySQL alternative |
|---|---|---|
| `SearchDocument` | 2 GIN indexes on `tsvector` columns | FULLTEXT ngram indexes (`search-documents.mysql.ts`) |
| `SearchDocument` | 2 GIN `pg_trgm` indexes | binary word and trigram matching (`keyword.mysql.ts`, D-656) |
| `AccountDeletion` | `purgedModules String[]` | a JSON column (`prisma-deletion.mysql.md`) |

Checked: a field with `@db.Uuid` planted in `AccountDeletion` fails the check (its test).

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

## Data inventory (PRIV-01)

`tools/ci/data-inventory.mjs` writes `docs/privacy/data-inventory.md` from the schema: every model
and column (73 tables, 586 columns; relation fields aren't columns), its type, its `///` comment and
a first guess at personal data by the field's name (88 columns "likely"). S07 confirms each guess
and writes the purposes in the Purpose column. Regenerating keeps them. CI's build job runs it with
`--check` and fails when the file is out of date, so a new field can't be missed.
