# Collecting the seed opportunities (PM0.4-S10, P1.10)

**For:** the founder and the two colleagues collecting the first listings for the Opportunity Hub.
**Goal:** at least 150 open listings at launch, so aim for about 200: some will close before then.
**Needed by:** PP1.10-S05, the import. The import checks every row and lists every problem before anything is saved, so mistakes are cheap.

Two files, one row per item. Open them in Google Sheets or Excel, keep the header row exactly as it is, and export as **CSV (UTF-8)** at the end:

- `apps/api/prisma/seed/opportunity-sources.template.csv`: **sources first.** One row per website or organization you take listings from.
- `apps/api/prisma/seed/opportunities.template.csv`: **listings.** One row per opportunity.

The filled files are later saved as `opportunity-sources.csv` and `opportunities.csv` beside the templates.

## 1. Golden rules

1. **Only sources whose terms allow it** (C-6, LEG-05). Read the site's terms of use before taking anything from it. If they forbid reuse, or you can't tell, record the source as `not_permitted` or `unknown` and don't collect from it yet.
2. **Summaries, not copies.** Write the description in your own words, at most 1,500 characters. Never paste the source's full text, unless the source's terms say full text may be reused (`full_text_permitted`).
3. **Never guess.** If the source doesn't state something, leave the cell **empty**; the app shows "Not stated by source". If the source states it but it's unclear or contradictory, fill it in and list the column in `unconfirmed_fields`; the app shows "Unconfirmed — check the source".
4. **Always the official page.** `source_url` is the organization's own page for this call, not a blog or a news article about it.
5. **Only open listings:** a deadline in the future, or rolling.

## 2. Sources file

| Column | Required | What to write |
|---|---|---|
| `source_name` | yes | The organization or website, e.g. `Example Foundation`. Use exactly this name in the listings file. |
| `domains` | yes | The website's domain(s), without `https://` or `www.`, separated by `\|`: `example.org\|apply.example.org`. A listing's `source_url` must be on one of these. A domain belongs to one source only; for a platform that hosts many organizations' calls, the platform is the source. |
| `terms_url` | yes | Link to the terms of use (or the page where you found the permission). |
| `permitted_use` | yes | One of: `link_and_summary` (we may link and write a short summary, the usual case), `full_text_permitted` (the terms explicitly allow reusing the full text), `unknown` (couldn't tell), `not_permitted` (the terms forbid it). Listings can only go live from `link_and_summary` or `full_text_permitted` sources. |
| `terms_note` | yes | One or two sentences in your words: what the terms say about reuse, e.g. "Terms §4 allow linking and short quotes with attribution; no restriction on summaries." If you have written permission (an email), say so and keep the email. |
| `terms_checked_at` | yes | The date you read the terms: `2026-11-25`. |
| `checked_by` | yes | Your initials. |

## 3. Listings file

Multiple values in one cell are separated by `|` with no spaces: `agritech|fintech`.

| Column | Required | What to write |
|---|---|---|
| `title` | yes | The call's name as the source gives it. |
| `organization_name` | yes | Who offers it. |
| `type` | yes | One of: `grant`, `competition`, `accelerator`, `incubator`, `training`, `tender`, `research_call`, `fellowship`, `event`, `program`. |
| `source_name` | yes | Exactly as in the sources file. |
| `source_url` | yes | The official page for this call (must be on one of the source's domains). |
| `application_url` | no | The application form, if it's a different page. |
| `eligible_geography` | yes | Who may apply, by place: `global`, regions (`africa`, `east_africa`, `west_africa`, `north_africa`, `southern_africa`, `central_africa`, `europe`, `asia`, `americas`, `middle_east`) and/or two-letter country codes in capitals (`ET`, `KE`, `NG`). Example: `ET\|KE` or `east_africa`. |
| `sectors` | yes, at least one | From: `agritech`, `fintech`, `healthtech`, `edtech`, `cleantech_energy`, `climate`, `manufacturing`, `logistics`, `mobility`, `ecommerce_retail`, `creative_media`, `tourism_hospitality`, `water_sanitation`, `govtech`, `social_impact`, `deep_tech`, `ai_data`, `construction_housing`, `other`. Open to every sector: list the ones that fit best, or `other`. |
| `stages` | yes, at least one | From: `exploring_problem`, `idea`, `concept`, `prototype`, `mvp`, `pilot`, `early_users`, `revenue`, `growth`. |
| `deadline` | yes, unless rolling | The date as the source states it: `2026-12-15` (a date only means the end of that day), or with a time: `2026-12-15 17:00`. |
| `deadline_timezone` | with a deadline | The time zone the source uses, as a place name: `Africa/Addis_Ababa`, `Africa/Nairobi`, `Europe/London`, `America/New_York`, `UTC`. If the source names no zone, use the organization's city and add `deadline` to `unconfirmed_fields`. |
| `rolling` | yes | `yes` when there is no deadline (applications always open), otherwise `no`. A rolling listing has an empty `deadline`. |
| `publication_date` | no | When the call was published, if stated: `2026-11-01`. |
| `description` | no | Your own summary, at most 1,500 characters (see rule 2). |
| `eligibility` | no | Who may apply, in your words. |
| `benefits` | no | What applicants get (amount, support), as stated. |
| `requirements` | no | What applicants must submit or do. |
| `unconfirmed_fields` | no | Columns whose value is stated but unclear, e.g. `deadline\|benefits`. |
| `verification_status` | yes | `verified` if you checked every field against the official page (or confirmed with the organization), otherwise `unverified`. |
| `check_method` | with `verified` | One of: `official_source_page`, `contacted_organization`, `partner_submitted`, `other`. |
| `check_note` | with `verified` | One short sentence, e.g. "All fields checked on the official call page." A `verified` row without method and note is imported as unverified (A-6). |
| `last_checked_at` | yes | The date you last checked the listing against the source: `2026-11-25`. |
| `collected_by` | yes | Your initials. |

**An example row, as it would look** (an invented organization, for illustration only; don't import it):

| title | organization_name | type | source_name | source_url | eligible_geography | sectors | stages | deadline | deadline_timezone | rolling | verification_status | check_method | check_note | last_checked_at |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Green Seed Grant 2027 | Example Foundation | grant | Example Foundation | https://example.org/calls/green-seed-2027 | east_africa | agritech\|climate | idea\|prototype | 2027-01-31 | Africa/Nairobi | no | verified | official_source_page | All fields checked on the official call page. | 2026-11-25 |

## 4. Sharing the work between three people

1. **Agree the sources first,** together: one shared sources sheet. Drop any source that isn't `link_and_summary` or `full_text_permitted`.
2. **Split by source,** not by listing, so two people don't enter the same call: each source row gets an owner in `checked_by`.
3. **One shared listings sheet** (or one per person, merged at the end with the same header).
4. **Spot-check 10%:** each person checks a few of the others' rows against the official page (accuracy, no copied text). Fix what's wrong.
5. **Just before the import:** re-check deadlines and update `last_checked_at`; delete listings that closed.
6. **Hand over:** export both sheets as CSV (UTF-8) and give them to me. I run the import as a dry run first and send you the list of problems, row by row.

About 15–20 minutes per listing: 200 listings is roughly 50–65 hours, so about three to five weeks for three people working part-time.

## 5. Running the import (for the operator)

From `apps/api`, with the database the import should go to configured in `.env`:

```
npm run opportunities:import -- --file opportunities.csv --sources opportunity-sources.csv --curator <curator email>
```

This is a **dry run**: it prints every problem as `error listings row 7: …` (row numbers as in the sheet, the header is row 1) and saves nothing. Fix the sheet and run it again until there are no errors. Then add `--commit`: the sources are registered (a source with the same name is reused), and every valid listing is created, published and, when marked verified with a method and note, verified, as that curator. The worker adds them to the search afterwards. Running it twice imports nothing twice: the second run finds every link already used.
