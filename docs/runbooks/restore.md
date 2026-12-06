# Restore the database (R3, D-615)

**Targets (AVL-02):** RPO < 24 hours (at most a day of data lost), RTO < 8 hours (from "the
database is lost" to green health on the restored one).

**What a backup holds:** the `public` schema of the Supabase database, taken twice a day by
`db-backup.yml` (encrypted, kept 30 days as GitHub artifacts) and checked by a restore every time.
Files in R2 aren't in it and don't need restoring (D-615 Q-5). Jobs, counters and the cache are
database rows, restored with it (PP1.14-H1, H2).

**Interim (D-616):** this runbook is for the free stand-ins (Supabase, PostgreSQL). After the move to
Yegara shared hosting with MySQL it is rewritten for Yegara's backups; the targets stay.

**Who:** Robera (Supabase, Render, the backup passphrase in Bitwarden) with Sabona. Commands run
in PowerShell from `apps/api`. Note the clock time at the start and after each step.

## 1. Recover

0. If data may be lost or seen by someone it shouldn't be, also follow
   `docs/runbooks/breach-response.md`.
1. **The newest backup.** GitHub → Actions → **db-backup** → the newest green run → Artifacts →
   download, then unzip it. You get `ayoungvest-<date>T<time>Z.dump.gpg`. (Or the newest file in
   `Documents/ayoungvest-backups/supabase` if Actions was down, D-519.)
2. **A new Supabase project:** Frankfurt, a generated password saved in Bitwarden, then
   `supabase-move.md` §1–3 (Data API off, SSL enforced). Note its **ref** (the 20 characters in
   the dashboard address). If **Connect → Session pooler** shows a host other than
   `aws-1-eu-central-1.pooler.supabase.com`, add `--host <that host>` to the next commands.
3. **Restore:** `npm.cmd run db:remote -- restore <the .dump.gpg file> --ref <ref>`. It asks for
   the new project's password and the backup passphrase, refuses a project that already has
   tables, and prints the tables, the migrations, its time and how old the backup was.
4. **The app's login:** `npm.cmd run db:remote -- roles --ref <ref>`. It creates `app_user`,
   checks it, then hands Render's `DATABASE_URL` and `MIGRATION_DATABASE_URL` over the clipboard,
   one at a time.
5. **Deploy:** Render → `ayoungvest-api` → Manual Deploy → Deploy latest commit. Then
   `https://ayoungvest-api.onrender.com/api/v1/health` shows `db: ok`, and
   `npm.cmd run db:remote -- signin` signs in. **This is the RTO's end.**
6. **Afterwards:** Claude's PR puts the new ref in `scripts/db-url.mjs`;
   `npm.cmd run db:remote -- secrets --ref <ref>` saves the backup secrets for the new project; run db-backup
   by hand (both jobs green). Delete the old project only once everything works. Write what
   happened and the times in `docs/launch/availability.md`.

## 2. The drill (each quarter; the reminder opens an issue)

Steps 1 to 4 against a **scratch** project, with `roles --ref <ref> --drill` (it stops after
checking `app_user`; nothing goes to Render). Step 5 isn't run: production stays as it is, and
Render's last deploy time (Events) stands in for it. Then:

- Record in `docs/launch/availability.md`: the backup's age (RPO) and the time of each step, and
  their total plus the deploy time (RTO).
- Delete the scratch project and the downloaded `.dump.gpg` file.
