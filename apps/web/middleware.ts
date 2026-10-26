import { rewrite } from '@vercel/functions/middleware';

// Vercel Routing Middleware (PM0.3-S07, Edge runtime): the browser calls `/api/*` on the web origin
// and this forwards it to the API, so session cookies stay first-party (plan §1.6). PR previews go
// to that PR's Render preview API, everything else to production. The origins are server-side
// project env vars (never `VITE_*`). Not deployed until the hosting decision (D-156, D-200).

export const config = { matcher: ['/api/:path*'] };

export type MiddlewareEnv = {
  VERCEL_ENV?: string;
  VERCEL_GIT_PULL_REQUEST_ID?: string;
  API_ORIGIN?: string;
  API_PREVIEW_ORIGIN_TEMPLATE?: string;
};

const DEFAULT_PREVIEW_TEMPLATE = 'https://ayoungvest-api-pr-{pr}.onrender.com';

/** The upstream API origin for this deployment, or null when none is configured. */
export function upstreamOrigin(env: MiddlewareEnv): string | null {
  const pr = env.VERCEL_GIT_PULL_REQUEST_ID;
  const origin =
    env.VERCEL_ENV === 'preview' && pr
      ? /^\d+$/.test(pr)
        ? (env.API_PREVIEW_ORIGIN_TEMPLATE || DEFAULT_PREVIEW_TEMPLATE).replace('{pr}', pr)
        : null
      : env.API_ORIGIN || null;
  if (!origin) return null;
  try {
    const url = new URL(origin);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}

/** Rewrites `/api/...?query` to the upstream origin, or answers 502 in the API's error envelope. */
export function proxyToApi(request: Request, env: MiddlewareEnv): Response {
  const origin = upstreamOrigin(env);
  if (!origin) {
    return Response.json(
      {
        error: {
          code: 'UPSTREAM_UNAVAILABLE',
          message: 'API origin is not configured',
          requestId: crypto.randomUUID(),
        },
      },
      { status: 502 },
    );
  }
  const { pathname, search } = new URL(request.url);
  return rewrite(new URL(`${pathname}${search}`, origin));
}

export default function middleware(request: Request): Response {
  return proxyToApi(request, process.env as MiddlewareEnv);
}
