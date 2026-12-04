# Account deletion's finished modules on MySQL (PP1.14-S06, PORT-01, D-597)

`AccountDeletion.purgedModules` is a PostgreSQL text array (`String[]`, PP1.12-S03c): the modules
whose purge has finished, so a failed purge resumes where it stopped. MySQL has no array columns.

On MySQL it becomes a JSON column holding the same list of module names:

```prisma
purgedModules Json @default("[]") @map("purged_modules")
```

`PrismaDeletionRepository` changes in two places:

- `markModuleDone` can't use Prisma's `{ push: module }`. It runs inside the purge's transaction
  already, so it reads the row, appends the module if it isn't there, and writes the list back.
  Alternatively, raw SQL in a `*.mysql.ts` file:
  `UPDATE account_deletions SET purged_modules = JSON_ARRAY_APPEND(purged_modules, '$', ?) WHERE id = ?`.
- Reads parse the JSON into `string[]` (an array of strings, checked) before it reaches
  `AccountPurgeService`, which keeps its `purgedModules: string[]`.

Nothing else reads the column; it is never shown to anyone.
