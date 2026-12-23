# Uptime and backup monitor (R3, D-617)

A Cloudflare Worker (free plan) that checks every 5 minutes that the API's health and the site at
`https://ayoungvest.youngvest.net` answer, and that a good backup arrived in the last 24 hours.
Alerts go to a Telegram group with Robera and Sabona. It runs outside Yegara on purpose, so it sees
the server down (D-616, D-617); it is the only thing outside Yegara besides Sentry (Y11, D-684).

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
   - **Variables and Secrets → Add**, type Text: `BACKUP_DOWNLOAD_URL` =
     `https://zombie.hostns.io:2083` (cPanel, where the backups are downloaded).
5. **Send Claude** the heartbeat URL,
   `https://ayoungvest-monitor.<your workers subdomain>.workers.dev/heartbeat/backup?key=<HEARTBEAT_KEY>`
   (through Bitwarden, not in a chat others read). Claude puts it in the server's `.env` as
   `BACKUP_HEARTBEAT_URL` and runs one backup by hand; the group then stays quiet, and on Monday
   gets the weekly copy reminder.
6. **Test an alert:** add a variable (type Text) `CHECK_URLS` =
   `test=https://ayoungvest.youngvest.net/api/v1/nope`. Within 10 minutes the group gets
   `DOWN: test …`. Change it to `test=https://ayoungvest.youngvest.net/api/v1/health`: `UP again`.
   Then delete `CHECK_URLS` (the defaults are the API's health and the site).
7. Delete the old Worker `ayoungvest-keepalive` if it still exists.

**Send back:** "monitor running", the time of the test messages, and that the old Worker is gone.
