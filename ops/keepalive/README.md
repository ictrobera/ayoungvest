# API keep-alive (D-421)

The API runs on Render's free plan, which spins down after 15 minutes without requests; the next
visitor then waits up to about a minute. This Cloudflare Worker calls `/api/v1/health/live` every
10 minutes so the instance stays awake. One service awake all month is about 744 hours, inside
Render's 750 free instance hours per workspace only if nothing else uses them, which is why PR
previews are off in `render.yaml` (D-421).

Cost: none. Workers Free includes Cron Triggers, and 144 calls a day is far below its limits.

## Set-up (the founder, in the Cloudflare dashboard)

1. Workers & Pages → Create → Workers → Start with Hello World. Name: `ayoungvest-keepalive`.
   Deploy.
2. Edit code: replace everything with the contents of `ops/keepalive/worker.js`. Deploy.
3. The Worker → Settings → Trigger events → Add → Cron Triggers → "*/10 \* \* \* \*" (every
   10 minutes). Add.
4. Settings → Observability: turn on Workers Logs, so each call's result is kept.
5. After 10–20 minutes: the Worker → Logs. Each call logs one line, for example
   `{"status":200,"ms":180,"renderRouting":null,"cfMitigated":null}`.

## Reading the log

- `status: 200`: the API answered; it stays awake.
- `status: 429` with `renderRouting: "hibernate-rate-limited"`: Render isn't waking the instance
  (the block of 2026-11-20). The Worker can't fix that; see the support ticket draft (D-421).
- `cfMitigated: "challenge"`: Render's Cloudflare layer is challenging the Worker. Then set a
  variable `KEEPALIVE_URL` = `https://ayoungvest.pages.dev/api/v1/health/live` (Settings →
  Variables), so the call goes through our relay like a visitor's.

## Removing it

When the API moves to a plan that doesn't sleep (Starter, D-421): delete the Worker.
