# Account deletion's finished modules on MySQL (PP1.14-S06, PORT-01, D-597, D-658)

`AccountDeletion.purgedModules` is a PostgreSQL text array (`String[]`, PP1.12-S03c): the modules
whose purge has finished, so a failed purge resumes where it stopped. MySQL has no array columns,
so there it is a JSON column holding the same list of module names:

```prisma
purgedModules Json @default(dbgenerated("(json_array())")) @map("purged_modules")
```

`PrismaDeletionRepository.markModuleDone` reads the list, appends the module and writes it back
(on both databases, PP1.14-Y3), and reads hand the same `string[]` to `AccountPurgeService`.
Nothing else reads the column; it is never shown to anyone.
