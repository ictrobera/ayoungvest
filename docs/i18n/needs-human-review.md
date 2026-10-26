# Non-English strings: needs human review

Every non-English string that ships in the web app is listed here until a native speaker has reviewed it (PM0.3-S03, D-194). No machine translation is used for anything shipped. A unit test (`apps/web/src/shared/i18n/review-list.test.ts`) fails if a locale file contains non-English text that is not listed here.

| Key | Text | Language | Where used | Status | Reviewer | Date |
|---|---|---|---|---|---|---|
| `vocab:language.am` | አማርኛ | Amharic (endonym) | Language switcher (`lang="am"`) | needs human review | — | — |
| `vocab:language.om` | Afaan Oromoo | Afaan Oromoo (endonym) | Language switcher (`lang="om"`) | needs human review | — | — |

## Planned (not shipped yet)

| Key | Text | Language | Where used | Status | Reviewer | Date |
|---|---|---|---|---|---|---|
| `common:dates.ethiopianMonth.1`–`.13` (am) | The 13 month names in Ge'ez script, supplied by the reviewed translation | Amharic | Ethiopian dates in the Amharic UI | only with the reviewed Amharic translation (P2.11, D-204); never machine translated | — | — |
