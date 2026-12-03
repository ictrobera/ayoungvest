// The web app's edge code (PM0.3-S07, PP1.3-S07, PP1.6-S08; Cloudflare Pages Functions since
// D-416), platform-neutral so it can be tested on its own:
// - `/api/*` is relayed to the API, so session cookies stay first-party (plan §1.6). The relay
//   adds a shared secret and the visitor's IP, which the API trusts only with that secret (D-196).
// - `/u/:id` and `/projects/:id` documents get link-preview tags for public profiles and published
//   Public summary projects, and `X-Robots-Tag: noindex` for everything else (indexing fails closed).
// - `/robots.txt` and the `/sitemap*.xml` relays (PP1.10-S05b, PP1.14-S04).
// The settings are server-side Pages variables, never `VITE_*`. PR previews come later (D-414).

export type EdgeEnv = {
  API_ORIGIN?: string;
  /** Sent to the API with the visitor's IP; one of the API's WEB_PROXY_SECRETS. */
  WEB_PROXY_SECRET?: string;
};

export const PROXY_SECRET_HEADER = 'x-av-proxy-secret';
export const CLIENT_IP_HEADER = 'x-av-client-ip';

/** The API origin, or null when it isn't configured as an http(s) URL. */
export function upstreamOrigin(env: EdgeEnv): string | null {
  if (!env.API_ORIGIN) return null;
  try {
    const url = new URL(env.API_ORIGIN);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}

const unavailable = () =>
  Response.json(
    {
      error: {
        code: 'UPSTREAM_UNAVAILABLE',
        message: 'API origin is not configured',
        requestId: crypto.randomUUID(),
      },
    },
    { status: 502 },
  );

/**
 * The API can't be reached, or its host answered in its place (D-421): Render's router says
 * "Too Many Requests" in plain text when a free instance can't wake up, and its Cloudflare layer
 * may answer with an HTML challenge page. The app gets a JSON 503 it can explain instead.
 */
export const SERVICE_UNAVAILABLE_RETRY_SEC = 30;
const serviceUnavailable = (upstreamStatus: number | null) =>
  Response.json(
    {
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'The API is starting up or unavailable',
        ...(upstreamStatus === null ? {} : { details: { upstreamStatus } }),
        requestId: crypto.randomUUID(),
      },
    },
    {
      status: 503,
      headers: {
        'Retry-After': String(SERVICE_UNAVAILABLE_RETRY_SEC),
        'Cache-Control': 'no-store',
      },
    },
  );

/** A 429 or 5xx that isn't the API's own JSON error came from the host, not from the API. */
const fromHost = (upstream: Response) =>
  (upstream.status === 429 || upstream.status >= 500) &&
  !(upstream.headers.get('content-type') ?? '').includes('application/json');

// Never forwarded: connection-level headers, the platform's own, and anything a browser could
// send to pretend to be the relay.
const DROPPED = new Set([
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'proxy-connection',
  'te',
  'trailer',
  PROXY_SECRET_HEADER,
  CLIENT_IP_HEADER,
]);

/**
 * Relays `/api/...?query` to the API with the same method, headers (cookies included) and body.
 * `clientIp` is the visitor's address as the platform reports it (CF-Connecting-IP on Cloudflare).
 * Redirects are passed back, not followed; the answer is never cached on the way.
 */
export async function proxyToApi(
  request: Request,
  env: EdgeEnv,
  clientIp: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const origin = upstreamOrigin(env);
  if (!origin) return unavailable();
  const { pathname, search } = new URL(request.url);
  const headers = new Headers();
  request.headers.forEach((value, name) => {
    if (!DROPPED.has(name.toLowerCase()) && !name.toLowerCase().startsWith('cf-')) {
      headers.set(name, value);
    }
  });
  if (env.WEB_PROXY_SECRET && clientIp) {
    headers.set(PROXY_SECRET_HEADER, env.WEB_PROXY_SECRET);
    headers.set(CLIENT_IP_HEADER, clientIp);
  }
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  let upstream: Response;
  try {
    upstream = await fetchImpl(new URL(`${pathname}${search}`, origin), {
      method: request.method,
      headers,
      redirect: 'manual',
      ...(hasBody ? { body: request.body } : {}),
    });
  } catch {
    return serviceUnavailable(null);
  }
  if (fromHost(upstream)) {
    await upstream.body?.cancel();
    return serviceUnavailable(upstream.status);
  }
  const response = new Response(upstream.body, upstream);
  if (!response.headers.has('Cache-Control')) response.headers.set('Cache-Control', 'no-store');
  return response;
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

type OpportunityMeta =
  | {
      preview: 'indexable' | 'preview_only';
      title: string;
      organizationName: string;
      type: string;
      deadline: string;
      verification: string;
      description: string | null;
      imageUrl: string;
    }
  | { preview: 'none' };

type MetaKind = 'profiles' | 'projects' | 'opportunities';
/** The tags to inject; `index: false` keeps the preview but adds `noindex` (PP1.10-S05b). */
type Tags = string | { block: string; index: boolean } | null;

const META_TIMEOUT_MS = 1_000;
const BLOCK = /<!--av:meta:start-->[\s\S]*?<!--av:meta:end-->/;
export const isUuid = (id: string) => /^[0-9a-fA-F-]{36}$/.test(id);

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
  kind: MetaKind,
  id: string,
  env: EdgeEnv,
  fetchImpl: typeof fetch,
): Promise<T | null> {
  const origin = upstreamOrigin(env);
  if (!origin || !isUuid(id)) return null;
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

/**
 * The tags for a listing (PP1.10-S05b, D-422): title, organization, type, deadline and the
 * verification label, then the start of the description; the canonical URL is the listing page.
 */
function opportunityTags(
  meta: OpportunityMeta & { preview: 'indexable' | 'preview_only' },
  pageUrl: string,
) {
  const title = escapeHtml(`${meta.title} — AyoungVest`);
  const facts = [meta.organizationName, meta.type, meta.deadline, meta.verification];
  const description = escapeHtml([facts.join(' · '), meta.description].filter(Boolean).join(' '));
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${escapeHtml(pageUrl)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${escapeHtml(pageUrl)}" />`,
    `<meta property="og:image" content="${escapeHtml(meta.imageUrl)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join('\n    ');
}

/** Loads the app's index.html (on Cloudflare: the ASSETS binding). */
export type LoadIndex = () => Promise<Response>;

/**
 * `/u/:id` (PP1.3-S07, D-j): the app's index.html with the profile's tags when it is public.
 * Members-only, hidden, unknown, a slow API (1 s) or any error: the generic tags and `noindex`
 * (the page still opens; indexing fails closed).
 */
export function profilePage(
  request: Request,
  env: EdgeEnv,
  loadIndex: LoadIndex,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  return taggedPage<ProfileMeta>(
    request,
    env,
    loadIndex,
    fetchImpl,
    'profiles',
    (meta, pageUrl, fallback) => (meta.indexable ? profileTags(meta, pageUrl, fallback) : null),
  );
}

/** `/projects/:id` (PP1.6-S08): the same flow as profiles. */
export function projectPage(
  request: Request,
  env: EdgeEnv,
  loadIndex: LoadIndex,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  return taggedPage<ProjectMeta>(request, env, loadIndex, fetchImpl, 'projects', (meta, pageUrl) =>
    meta.indexable ? projectTags(meta, pageUrl) : null,
  );
}

/**
 * `/opportunities/:id` (PP1.10-S05b, D-422): open verified listings get tags and may be indexed;
 * open unverified ones get tags ("Not yet verified") but `noindex`; everything else the generic
 * tags and `noindex`.
 */
export function opportunityPage(
  request: Request,
  env: EdgeEnv,
  loadIndex: LoadIndex,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  return taggedPage<OpportunityMeta>(
    request,
    env,
    loadIndex,
    fetchImpl,
    'opportunities',
    (meta, pageUrl) =>
      meta.preview === 'none'
        ? null
        : { block: opportunityTags(meta, pageUrl), index: meta.preview === 'indexable' },
  );
}

/** `/sitemap-opportunities.xml` (A-7, D-430): the API's sitemap, until it moves to R2. */
export function opportunitiesSitemap(
  request: Request,
  env: EdgeEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  return apiSitemap('opportunities', request, env, fetchImpl);
}

/** The sitemaps the API builds (PP1.14-S04, D-593): `/sitemap.xml` is the API's index. */
export type ApiSitemap = 'index' | 'profiles' | 'projects' | 'opportunities';

/** Relays one of the API's sitemaps, served at the web's `/sitemap*.xml` addresses. */
export function apiSitemap(
  name: ApiSitemap,
  request: Request,
  env: EdgeEnv,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const url = new URL(request.url);
  url.pathname = `/api/v1/sitemaps/${name}.xml`;
  url.search = '';
  return proxyToApi(new Request(url, { method: 'GET' }), env, null, fetchImpl);
}

// Paths crawlers are asked to skip (PP1.14-S04, D-593): the admin console, settings, the API, and
// signed-in or link-only pages. Guidance only: the API protects them either way.
const ROBOTS_DISALLOW = [
  '/admin',
  '/settings',
  '/api/',
  '/onboarding',
  '/notifications',
  '/invitations',
  '/profile/edit',
  '/projects/new',
  '/projects/mine',
  '/projects/*/edit',
  '/projects/*/team',
  '/opportunities/saved',
  '/account/',
  '/reset-password',
  '/verify-email',
  '/appeal',
];

/** `robots.txt`, with the sitemap on the address the request came to (pages.dev or the domain). */
export function robotsTxt(request: Request): Response {
  const { origin } = new URL(request.url);
  const body = [
    'User-agent: *',
    ...ROBOTS_DISALLOW.map((path) => `Disallow: ${path}`),
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}

/** index.html with the page's tags, or the generic ones and `noindex` (indexing fails closed). */
async function taggedPage<T>(
  request: Request,
  env: EdgeEnv,
  loadIndex: LoadIndex,
  fetchImpl: typeof fetch,
  kind: MetaKind,
  tags: (meta: T, pageUrl: string, fallback: string) => Tags,
): Promise<Response> {
  const url = new URL(request.url);
  const id = url.pathname.split('/')[2] ?? '';
  const [page, meta] = await Promise.all([loadIndex(), fetchMeta<T>(kind, id, env, fetchImpl)]);
  let html = await page.text();
  const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8' });
  const fallback = /<meta\s+name="description"\s+content="([^"]*)"/.exec(html)?.[1] ?? '';
  const result = meta ? tags(meta, `${url.origin}${url.pathname}`, fallback) : null;
  const tagged = typeof result === 'string' ? { block: result, index: true } : result;
  if (tagged) html = html.replace(BLOCK, tagged.block);
  if (!tagged?.index) headers.set('X-Robots-Tag', 'noindex');
  return new Response(html, { status: page.ok ? 200 : page.status, headers });
}
