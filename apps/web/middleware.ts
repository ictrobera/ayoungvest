import { rewrite } from '@vercel/functions/middleware';

// Vercel Routing Middleware (PM0.3-S07, Edge runtime): the browser calls `/api/*` on the web origin
// and this forwards it to the API, so session cookies stay first-party (plan §1.6). PR previews go
// to that PR's Render preview API, everything else to production. The origins are server-side
// project env vars (never `VITE_*`). Not deployed until the hosting decision (D-156, D-200).

// Profile pages (PP1.3-S07, PRF-06): `/u/:id` documents get link-preview tags for public profiles
// and `X-Robots-Tag: noindex` for everything else. Project pages (PP1.6-S08, SI-03) the same for
// published Public summary projects; `/projects/new` and the edit pages are not matched.
export const config = {
  matcher: ['/api/:path*', '/u/:path*', '/projects/:id([0-9a-fA-F-]{36})'],
};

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

type ProjectMeta =
  | {
      indexable: true;
      title: string;
      summary: string;
      primarySector: string;
      stage: string;
      imageUrl: string;
    }
  | { indexable: false };

type ProfileMeta =
  | { indexable: true; name: string; headline: string | null; avatarUrl: string | null }
  | { indexable: false };

const META_TIMEOUT_MS = 1_000;
const BLOCK = /<!--av:meta:start-->[\s\S]*?<!--av:meta:end-->/;

/** HTML-escapes text for an attribute or element (every injected value goes through this). */
export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** The preview data, or null when the API is slow, down or not configured. */
async function fetchMeta<T>(
  kind: 'profiles' | 'projects',
  id: string,
  env: MiddlewareEnv,
  fetchImpl: typeof fetch,
): Promise<T | null> {
  const origin = upstreamOrigin(env);
  if (!origin || !/^[0-9a-fA-F-]{36}$/.test(id)) return null;
  try {
    const res = await fetchImpl(`${origin}/api/v1/${kind}/${id}/meta`, {
      signal: AbortSignal.timeout(META_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return ((await res.json()) as { data: T }).data;
  } catch {
    return null;
  }
}

/**
 * The tags for a public profile. Without a headline, the page's default description is used as it
 * stands in index.html (already escaped there).
 */
function profileTags(meta: ProfileMeta & { indexable: true }, pageUrl: string, fallback: string) {
  const title = escapeHtml(`${meta.name} — AyoungVest`);
  const description = meta.headline === null ? fallback : escapeHtml(meta.headline);
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta property="og:type" content="profile" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${escapeHtml(pageUrl)}" />`,
    ...(meta.avatarUrl
      ? [`<meta property="og:image" content="${escapeHtml(meta.avatarUrl)}" />`]
      : []),
    `<meta name="twitter:card" content="summary" />`,
  ].join('\n    ');
}

/**
 * `/u/:id` (PP1.3-S07, D-j): the app's index.html with the profile's tags when it is public.
 * Members-only, hidden, unknown, a slow API (1 s) or any error: the generic tags and `noindex`
 * (the page still opens; indexing fails closed).
 */
export function profilePage(
  request: Request,
  env: MiddlewareEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  return taggedPage<ProfileMeta>(request, env, fetchImpl, 'profiles', (meta, pageUrl, fallback) =>
    meta.indexable ? profileTags(meta, pageUrl, fallback) : null,
  );
}

/**
 * The tags for a published Public summary project (PP1.6-S08, D-305 A-9, A-10): its title, the
 * summary with the main sector and stage, and the API's stable preview image link.
 */
function projectTags(meta: ProjectMeta & { indexable: true }, pageUrl: string) {
  const title = escapeHtml(`${meta.title} — AyoungVest`);
  const description = escapeHtml(`${meta.summary} (${meta.primarySector}, ${meta.stage})`);
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${escapeHtml(pageUrl)}" />`,
    `<meta property="og:image" content="${escapeHtml(meta.imageUrl)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join('\n    ');
}

/** `/projects/:id` (PP1.6-S08): the same flow as profiles. */
export function projectPage(
  request: Request,
  env: MiddlewareEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  return taggedPage<ProjectMeta>(request, env, fetchImpl, 'projects', (meta, pageUrl) =>
    meta.indexable ? projectTags(meta, pageUrl) : null,
  );
}

/** index.html with the page's tags, or the generic ones and `noindex` (indexing fails closed). */
async function taggedPage<T>(
  request: Request,
  env: MiddlewareEnv,
  fetchImpl: typeof fetch,
  kind: 'profiles' | 'projects',
  tags: (meta: T, pageUrl: string, fallback: string) => string | null,
): Promise<Response> {
  const url = new URL(request.url);
  const id = url.pathname.split('/')[2] ?? '';
  const [page, meta] = await Promise.all([
    fetchImpl(new URL('/index.html', url)),
    fetchMeta<T>(kind, id, env, fetchImpl),
  ]);
  let html = await page.text();
  const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8' });
  const fallback = /<meta\s+name="description"\s+content="([^"]*)"/.exec(html)?.[1] ?? '';
  const block = meta ? tags(meta, `${url.origin}${url.pathname}`, fallback) : null;
  if (block) html = html.replace(BLOCK, block);
  else headers.set('X-Robots-Tag', 'noindex');
  return new Response(html, { status: page.ok ? 200 : page.status, headers });
}

export default function middleware(request: Request): Response | Promise<Response> {
  const env = process.env as MiddlewareEnv;
  const { pathname } = new URL(request.url);
  if (pathname.startsWith('/u/')) return profilePage(request, env);
  if (pathname.startsWith('/projects/')) return projectPage(request, env);
  return proxyToApi(request, env);
}
