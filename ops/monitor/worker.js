// Uptime and backup monitor (R3, D-615, D-617; AVL-01, AVL-02). A Cloudflare Worker (free plan)
// with a Cron Trigger every 5 minutes, set up from ops/monitor/README.md. It replaces the
// keep-alive (D-421): calling the API's health every 5 minutes also keeps Render's free instance
// awake. It checks addresses only, so it keeps working when the hosting moves to Yegara (D-616):
// only CHECK_URLS changes.
//
// - Each address must answer 200 (the API's health answers 503 when the database is down). Two
//   failures in a row send one alert to the Telegram group; the first success after that sends a
//   recovery message.
// - The backup calls GET /heartbeat/backup?key=… after a good restore check (db-backup.yml's
//   BACKUP_HEARTBEAT_URL), or after a good night on Yegara (scripts/backup.mjs, with the backup's
//   `name` and `bytes`, PP1.14-Y6b, D-673). No call for 24 hours sends an alert.
// - Mondays at 06:00 UTC: a short "monitor running" message, so a silent monitor is noticed; with
//   BACKUP_DOWNLOAD_URL it also reminds Robera to download the newest backup (Q-4, D-647).
//
// Bindings: KV namespace STATE. Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, HEARTBEAT_KEY.
// Optional variables: CHECK_URLS "name=url,name=url" (replaces the defaults); BACKUP_DOWNLOAD_URL
// (cPanel's address, where the backups are downloaded).

export const DEFAULT_CHECKS = Object.freeze({
  api: 'https://ayoungvest-api.onrender.com/api/v1/health',
  web: 'https://ayoungvest.pages.dev/',
  relay: 'https://ayoungvest.pages.dev/api/v1/health',
});
const FAILS_TO_ALERT = 2;
const BACKUP_MAX_MS = 24 * 3_600_000;
const TIMEOUT_MS = 60_000; // a cold start on Render's free plan takes up to about a minute

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(runChecks(env, controller.scheduledTime));
  },
  async fetch(request, env) {
    return heartbeat(request, env);
  },
};

/** The addresses to check: CHECK_URLS when set, else the defaults. */
export function checksFrom(env) {
  if (!env.CHECK_URLS) return DEFAULT_CHECKS;
  return Object.fromEntries(
    env.CHECK_URLS.split(',')
      .map((pair) => {
        const at = pair.indexOf('=');
        return [pair.slice(0, at).trim(), pair.slice(at + 1).trim()];
      })
      .filter(([name, url]) => name && url.startsWith('https://')),
  );
}

/** null when the address answers 200, else a short reason. */
async function probe(url) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ayoungvest-monitor/1' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await res.body?.cancel();
    return res.status === 200 ? null : `HTTP ${res.status}`;
  } catch (error) {
    return error?.name === 'TimeoutError' ? `no answer in ${TIMEOUT_MS / 1000} s` : 'unreachable';
  }
}

/** Sends one message to the Telegram group; true when Telegram accepted it. */
async function notify(env, text) {
  let sent = false;
  if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: env.TELEGRAM_CHAT_ID,
          text,
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      sent = res.ok;
    } catch {
      sent = false;
    }
  }
  console.log(JSON.stringify({ alert: text, sent })); // the Worker's logs
  return sent;
}

const hoursSince = (from, now) => Math.floor((now - from) / 3_600_000);

/**
 * One round: every address, then the backup's age. The state (KV "state") changes only when an
 * alert was delivered, so a message Telegram refused is sent again next round. The heartbeat
 * writes its own key ("backupAt"), so the two never overwrite each other.
 */
export async function runChecks(env, now = Date.now()) {
  const state = (await env.STATE.get('state', 'json')) ?? { checks: {}, since: now };
  const before = JSON.stringify(state);
  const targets = Object.entries(checksFrom(env));
  const results = await Promise.all(
    targets.map(async ([name, url]) => [name, url, await probe(url)]),
  );
  for (const [name, url, problem] of results) {
    const check = state.checks[name] ?? { fails: 0, down: false };
    if (problem) {
      check.fails += 1;
      if (!check.down && check.fails >= FAILS_TO_ALERT) {
        check.down = await notify(env, `DOWN: ${name} (${url}): ${problem}.`);
      }
    } else {
      if (check.down) check.down = !(await notify(env, `UP again: ${name} (${url}).`));
      check.fails = 0;
    }
    state.checks[name] = check;
  }
  const backupAt = Number(await env.STATE.get('backupAt')) || state.since;
  const late = now - backupAt > BACKUP_MAX_MS;
  if (late && !state.backupLate) {
    state.backupLate = await notify(
      env,
      `BACKUP: no good backup for ${hoursSince(backupAt, now)} hours (limit 24). ` +
        'Check the backup log (Yegara: ~/logs/ayoungvest-backup.log; else GitHub → Actions → db-backup).',
    );
  } else if (!late && state.backupLate) {
    state.backupLate = !(await notify(env, 'BACKUP OK again: a good backup arrived.'));
  }
  const day = new Date(now);
  if (day.getUTCDay() === 1 && day.getUTCHours() === 6 && day.getUTCMinutes() < 5) {
    const down = results.filter(([, , problem]) => problem).map(([name]) => name);
    const info = (await env.STATE.get('backupInfo', 'json')) ?? null;
    await notify(
      env,
      `Monitor running. Last good backup ${hoursSince(backupAt, now)} hours ago. ` +
        (down.length ? `Failing now: ${down.join(', ')}.` : 'All addresses answer.') +
        (env.BACKUP_DOWNLOAD_URL && info
          ? `\nWeekly copy (Robera): download both files of ${info.name} ` +
            `(${(info.bytes / 1e6).toFixed(1)} MB) from ayoungvest-backups: ${env.BACKUP_DOWNLOAD_URL}`
          : ''),
    );
  }
  if (JSON.stringify(state) !== before) await env.STATE.put('state', JSON.stringify(state));
}

/** Same length and same characters, in time that doesn't depend on where they differ. */
function sameKey(given, expected) {
  if (typeof given !== 'string' || !expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i += 1) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

/**
 * GET or POST /heartbeat/backup?key=…[&name=…&bytes=…]: records a good backup, and the newest
 * backup's name and size when given (only a backup name and a whole number are kept).
 */
export async function heartbeat(request, env, now = Date.now()) {
  const url = new URL(request.url);
  if (url.pathname !== '/heartbeat/backup') return new Response('Not found', { status: 404 });
  if (!sameKey(url.searchParams.get('key'), env.HEARTBEAT_KEY)) {
    return new Response('Forbidden', { status: 403 });
  }
  const name = url.searchParams.get('name') ?? '';
  const bytes = Number(url.searchParams.get('bytes'));
  if (/^ayoungvest-[0-9TZ-]{1,40}$/.test(name) && Number.isSafeInteger(bytes) && bytes >= 0) {
    await env.STATE.put('backupInfo', JSON.stringify({ name, bytes }));
  }
  await env.STATE.put('backupAt', String(now));
  return new Response(null, { status: 204 });
}
