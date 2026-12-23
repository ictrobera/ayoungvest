# Uptime and backup monitor (R3, D-617)

A Cloudflare Worker (free plan) that checks every 5 minutes that the API's health, the web and the
relay answer, and that a good backup arrived in the last 24 hours. Alerts go to a Telegram group
with Robera and Sabona. It replaces the keep-alive (D-421): its health calls keep Render's free
instance awake too. It checks addresses only, so after the move to Yegara (D-616) only
`CHECK_URLS` changes.

Messages: `DOWN: <check> (<address>): <reason>.` after two failed checks in a row, `UP again: …`
when it answers, `BACKUP: no good backup for <n> hours …`, `BACKUP OK again …`, and on Mondays
at 06:00 UTC `Monitor running …`. Each is also in the Worker's logs.

## Set-up (Robera)

1. **Telegram:** talk to **@BotFather** → `/newbot` → name `AyoungVest monitor`. Save the token
   in Bitwarden. Create a group **AyoungVest alerts** with Robera and Sabona and add the bot. Send
   "hello" in the group, then open `https://api.telegram.org/bot<token>/getUpdates` in your
   browser: the group's `"chat":{"id":…}` (a negative number) is the chat ID.
2. **Cloudflare → Storage & Databases → KV → Create:** `ayoungvest-monitor`.
3. **Workers & Pages → Create → Worker → Hello World**, name `ayoungvest-monitor`, Deploy. **Edit
   code:** replace everything with `ops/monitor/worker.js`. Deploy.
4. The Worker → **Settings**:
   - **Bindings → Add → KV namespace:** variable name `STATE`, the namespace from step 2.
   - **Variables and Secrets → Add**, each as type **Secret**: `TELEGRAM_BOT_TOKEN` (step 1),
     `TELEGRAM_CHAT_ID` (step 1), `HEARTBEAT_KEY` (generate 32 random characters in Bitwarden
     and save them there).
   - **Trigger events → Cron Triggers:** `*/5 * * * *`.
   - **Observability:** Workers Logs on.
5. **GitHub → Settings → Secrets and variables → Actions → New secret** `BACKUP_HEARTBEAT_URL` =
   `https://ayoungvest-monitor.<your workers subdomain>.workers.dev/heartbeat/backup?key=<HEARTBEAT_KEY>`.
   Then Actions → **db-backup** → Run workflow: both jobs green.
6. **Test an alert:** add a variable (type Text) `CHECK_URLS` =
   `test=https://ayoungvest-api.onrender.com/api/v1/nope`. Within 10 minutes the group gets
   `DOWN: test …`. Change it to `test=https://ayoungvest-api.onrender.com/api/v1/health`: `UP again`.
   Then delete `CHECK_URLS`.
7. Delete the old Worker `ayoungvest-keepalive`.

**Send back:** "monitor running", the time of the test messages, and that the old Worker is gone.

## On Yegara (what Robera does, PP1.14-Y10, D-683)

The site has run on Yegara since 2026-12-17, and nothing there needs GitHub, so:

1. Steps 1 to 4 above as written (Telegram bot and group, the KV namespace, the Worker with
   **today's** `ops/monitor/worker.js`, its bindings, secrets, the 5-minute cron trigger, logs on).
2. **Skip step 5** (GitHub's `db-backup` is the Render stand-in's backup; Yegara's own backup
   sends the heartbeat itself).
3. In the Worker → **Settings → Variables and Secrets**, type Text:
   `CHECK_URLS` = `api=https://ayoungvest.youngvest.net/api/v1/health,web=https://ayoungvest.youngvest.net/`
   and `BACKUP_DOWNLOAD_URL` = `https://zombie.hostns.io:2083`.
4. Step 6's alert test with `test=https://ayoungvest.youngvest.net/api/v1/nope`, then
   `…/api/v1/health`, then delete only the `test=` entry (keep `CHECK_URLS`'s two).
5. Step 7.
6. **Send Claude** the heartbeat URL,
   `https://ayoungvest-monitor.<your workers subdomain>.workers.dev/heartbeat/backup?key=<HEARTBEAT_KEY>`
   (through Bitwarden, not in a chat others read). Claude puts it in the server's `.env` as
   `BACKUP_HEARTBEAT_URL` and runs one backup by hand; the group then stays quiet, and on Monday
   gets the weekly copy reminder.

## After the move to Yegara (the original plan)

`production-services.md` §4f step 5: `CHECK_URLS` = `api=https://<domain>/api/v1/health,web=https://<domain>/`
(no relay on Yegara), `BACKUP_DOWNLOAD_URL` = `https://<domain>:2083`, and the new `worker.js`.
The server's backup sends the same heartbeat address (`BACKUP_HEARTBEAT_URL` in its `.env`) with
the backup's name and size, and the Monday message then reminds Robera to download it (D-673).
