// Keep-alive for the API on Render's free plan (D-421). A Cloudflare Worker (free plan) with a
// Cron Trigger "*/10 * * * *" calls the API's liveness check every 10 minutes, so the instance
// never reaches Render's 15-minute idle spin-down. No dependencies and no secrets: the founder
// pastes this file into the Cloudflare dashboard (ops/keepalive/README.md).
// /health/live touches neither the database nor Redis and is never rate-limited (D-179, D-187).
// Remove the Worker once the API is on a paid plan that doesn't sleep.

const DEFAULT_URL = 'https://ayoungvest-api.onrender.com/api/v1/health/live';

export default {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(ping(env.KEEPALIVE_URL || DEFAULT_URL));
  },
};

async function ping(url) {
  const started = Date.now();
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ayoungvest-keepalive/1' },
      signal: AbortSignal.timeout(90_000), // a cold start takes up to about a minute
    });
    await res.body?.cancel();
    // Shown in the Worker's logs: the status, and Render's or Cloudflare's reason when they
    // answered instead of the API (D-421).
    console.log(
      JSON.stringify({
        status: res.status,
        ms: Date.now() - started,
        renderRouting: res.headers.get('x-render-routing'),
        cfMitigated: res.headers.get('cf-mitigated'),
      }),
    );
  } catch (error) {
    console.log(
      JSON.stringify({ status: 'failed', ms: Date.now() - started, error: String(error) }),
    );
  }
}
