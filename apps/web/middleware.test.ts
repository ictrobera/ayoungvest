// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  config,
  escapeHtml,
  profilePage,
  projectPage,
  proxyToApi,
  upstreamOrigin,
} from './middleware';

// Vercel Routing Middleware (PM0.3-S07): origin selection, rewrite target and the 502 fallback.

const PROD = { VERCEL_ENV: 'production', API_ORIGIN: 'https://ayoungvest-api.onrender.com' };
const rewriteTarget = (response: Response) => response.headers.get('x-middleware-rewrite');

describe('upstreamOrigin', () => {
  it('production uses API_ORIGIN', () => {
    expect(upstreamOrigin(PROD)).toBe('https://ayoungvest-api.onrender.com');
  });

  it('a PR preview uses its Render PR API (template or default)', () => {
    expect(upstreamOrigin({ VERCEL_ENV: 'preview', VERCEL_GIT_PULL_REQUEST_ID: '44' })).toBe(
      'https://ayoungvest-api-pr-44.onrender.com',
    );
    expect(
      upstreamOrigin({
        VERCEL_ENV: 'preview',
        VERCEL_GIT_PULL_REQUEST_ID: '7',
        API_PREVIEW_ORIGIN_TEMPLATE: 'https://api-pr-{pr}.example.com',
      }),
    ).toBe('https://api-pr-7.example.com');
  });

  it('a preview without a PR (branch deployment) falls back to API_ORIGIN', () => {
    expect(upstreamOrigin({ ...PROD, VERCEL_ENV: 'preview' })).toBe(PROD.API_ORIGIN);
  });

  it('rejects a non-numeric PR id, a missing origin and a non-http origin', () => {
    expect(
      upstreamOrigin({ VERCEL_ENV: 'preview', VERCEL_GIT_PULL_REQUEST_ID: '1.evil.com' }),
    ).toBeNull();
    expect(upstreamOrigin({ VERCEL_ENV: 'production' })).toBeNull();
    expect(upstreamOrigin({ API_ORIGIN: 'javascript:alert(1)' })).toBeNull();
    expect(upstreamOrigin({ API_ORIGIN: 'not a url' })).toBeNull();
  });
});

describe('proxyToApi', () => {
  it('rewrites to the upstream with the path and query preserved', () => {
    const response = proxyToApi(new Request('https://web.example/api/v1/projects?limit=5'), PROD);
    expect(rewriteTarget(response)).toBe(
      'https://ayoungvest-api.onrender.com/api/v1/projects?limit=5',
    );
  });

  it('answers 502 with the error envelope when no origin is configured', async () => {
    const response = proxyToApi(new Request('https://web.example/api/v1/health'), {});
    expect(response.status).toBe(502);
    const body = (await response.json()) as { error: { code: string; requestId: string } };
    expect(body.error.code).toBe('UPSTREAM_UNAVAILABLE');
    expect(body.error.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });
});

// Profile pages (PP1.3-S07, PRF-06, D-j).
describe('profilePage', () => {
  const ID = '01234567-89ab-7def-8123-456789abcdef';
  const INDEX =
    '<html><head><!--av:meta:start--><title>AyoungVest</title>' +
    '<meta name="description" content="Default description." />' +
    '<meta property="og:title" content="AyoungVest" /><!--av:meta:end--></head><body></body></html>';
  const request = (id = ID) => new Request(`https://app.example.com/u/${id}`);
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

  /** Serves index.html and answers the meta call with `meta` (or runs `onMeta`). */
  function fakeFetch(onMeta: (url: string, init?: RequestInit) => Promise<Response> | Response) {
    const calls: string[] = [];
    const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith('/index.html')) return new Response(INDEX);
      return onMeta(url, init);
    }) as typeof fetch;
    return { impl, calls };
  }

  it('a public profile gets its escaped tags and no noindex', async () => {
    const { impl, calls } = fakeFetch(() =>
      json({
        data: {
          indexable: true,
          name: 'Tigist "<script>alert(1)</script>"',
          headline: 'Soil & sensors',
          avatarUrl: 'https://cdn.example.com/avatars/a.webp',
        },
      }),
    );
    const res = await profilePage(request(), PROD, impl);
    const html = await res.text();
    expect(calls).toContain(`${PROD.API_ORIGIN}/api/v1/profiles/${ID}/meta`);
    expect(res.headers.get('x-robots-tag')).toBeNull();
    expect(html).toContain(
      '<title>Tigist &quot;&lt;script&gt;alert(1)&lt;/script&gt;&quot; — AyoungVest</title>',
    );
    expect(html).not.toContain('<script>');
    expect(html).toContain('<meta property="og:description" content="Soil &amp; sensors" />');
    expect(html).toContain(`<meta property="og:url" content="https://app.example.com/u/${ID}" />`);
    expect(html).toContain(
      '<meta property="og:image" content="https://cdn.example.com/avatars/a.webp" />',
    );
    expect(html).toContain('<meta property="og:type" content="profile" />');
    expect(html).not.toContain('content="AyoungVest"'); // the generic block is replaced
  });

  it('without a headline, the default description is kept', async () => {
    const { impl } = fakeFetch(() =>
      json({ data: { indexable: true, name: 'Tigist', headline: null, avatarUrl: null } }),
    );
    const html = await (await profilePage(request(), PROD, impl)).text();
    expect(html).toContain('<meta property="og:description" content="Default description." />');
    expect(html).not.toContain('og:image');
  });

  it.each([
    ['not indexable', () => json({ data: { indexable: false } })],
    ['an API error', () => new Response('nope', { status: 500 })],
    ['a network failure', () => Promise.reject(new TypeError('fetch failed'))],
  ])('%s: the generic tags and noindex', async (_case, onMeta) => {
    const { impl } = fakeFetch(onMeta);
    const res = await profilePage(request(), PROD, impl);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(await res.text()).toBe(INDEX);
  });

  it('gives up on the API after 1 second (generic tags, noindex)', async () => {
    const { impl } = fakeFetch(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const started = Date.now();
    const res = await profilePage(request(), PROD, impl);
    expect(Date.now() - started).toBeLessThan(2_500);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
  });

  it('does not call the API for a malformed id or without an API origin', async () => {
    for (const [req, env] of [
      [request('<script>'), PROD],
      [request(), {}],
    ] as const) {
      const { impl, calls } = fakeFetch(() => json({ data: { indexable: true } }));
      const res = await profilePage(req, env, impl);
      expect(calls.filter((c) => c.includes('/meta'))).toEqual([]);
      expect(res.headers.get('x-robots-tag')).toBe('noindex');
    }
  });

  it('the matcher covers /u/ and project pages as well as /api', () => {
    expect(config.matcher).toEqual(['/api/:path*', '/u/:path*', '/projects/:id([0-9a-fA-F-]{36})']);
  });
});

describe('projectPage (PP1.6-S08)', () => {
  const ID = '01234567-89ab-7def-8123-456789abcdef';
  const INDEX =
    '<html><head><!--av:meta:start--><title>AyoungVest</title>' +
    '<meta name="description" content="Default description." /><!--av:meta:end--></head></html>';
  const request = () => new Request(`https://app.example.com/projects/${ID}`);
  function fakeFetch(meta: () => Response | Promise<Response>) {
    const calls: string[] = [];
    const impl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      return url.endsWith('/index.html') ? new Response(INDEX) : meta();
    }) as typeof fetch;
    return { impl, calls };
  }
  const json = (body: unknown) => new Response(JSON.stringify({ data: body }));

  it('a previewable project gets its escaped tags and the stable image link', async () => {
    const image = `https://api.example.com/api/v1/projects/${ID}/og-image`;
    const { impl, calls } = fakeFetch(() =>
      json({
        indexable: true,
        title: 'Soil <sensors>',
        summary: 'Cheap & simple',
        primarySector: 'Agriculture and food',
        stage: 'Idea',
        imageUrl: image,
      }),
    );
    const res = await projectPage(request(), PROD, impl);
    const html = await res.text();
    expect(calls).toContain(`${PROD.API_ORIGIN}/api/v1/projects/${ID}/meta`);
    expect(res.headers.get('x-robots-tag')).toBeNull();
    expect(html).toContain('<title>Soil &lt;sensors&gt; — AyoungVest</title>');
    expect(html).toContain(
      '<meta property="og:description" content="Cheap &amp; simple (Agriculture and food, Idea)" />',
    );
    expect(html).toContain(`<meta property="og:image" content="${image}" />`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
  });

  it.each([
    ['not previewable', () => json({ indexable: false })],
    ['an API error', () => new Response('nope', { status: 500 })],
  ])('%s: the generic tags and noindex', async (_case, meta) => {
    const res = await projectPage(request(), PROD, fakeFetch(meta).impl);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect(await res.text()).toBe(INDEX);
  });
});

describe('escapeHtml', () => {
  it('escapes the five HTML-special characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});
